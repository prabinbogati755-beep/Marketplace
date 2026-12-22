import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Heart } from "lucide-react";

import { useAuth } from "../../hooks/useAuth";
import { useCart } from "../../hooks/useCart";
import { useToast } from "../../hooks/useToast";
import { useWishlist } from "../../hooks/useWishlist";
import { useLanguage } from "../../hooks/useLanguage";
import { useCustomerActionBlocker } from "../../hooks/useCustomerActionBlocker";
import DeliveryConfirmModal from "./DeliveryConfirmModal";

const MAX_QUANTITY = 1000;

function ProductInfo({ product, location }) {
  const [quantity, setQuantity] = useState(1);
  const [showDelivery, setShowDelivery] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportMessage, setReportMessage] = useState("");
  const [reportSending, setReportSending] = useState(false);
  const [reportSent, setReportSent] = useState(false);

  const { requireAuth, token, user } = useAuth();
  const navigate = useNavigate();
  const { refresh: refreshCart, addItem } = useCart();
  const toast = useToast();
  const { has: inWishlist, toggle: toggleWishlist } = useWishlist();
  const { t } = useLanguage();
  const blockCustomerAction = useCustomerActionBlocker();

  if (!product) return null;

  const rating = Math.min(5, Math.max(0, Number(product.rating) || 0));
  const reviewCount = Array.isArray(product.reviews)
    ? product.reviews.length
    : Math.max(0, Number(product.reviews) || 0);
  const price = Number(product.price) || 0;
  const formattedPrice = price.toLocaleString("en-US", {
    maximumFractionDigits: 2,
  });
  const inStock =
    product.stock === undefined || product.stock === null
      ? true
      : Number(product.stock) > 0;
  const liked = inWishlist(product.id);

  const rawDescription = product.description
    ? Array.isArray(product.description)
      ? product.description.join("\n")
      : String(product.description)
    : "";
  const firstLine = rawDescription
    .split(/\r?\n|•|\|/)
    .map((line) => line.trim())
    .find(Boolean);
  const summary =
    String(product.short_description || "").trim() || firstLine || "";

  function changeQuantity(value) {
    const next = Number(value);
    if (Number.isNaN(next)) return;
    setQuantity(Math.min(MAX_QUANTITY, Math.max(1, Math.floor(next))));
  }

  function handleAddToCart() {
    if (
      blockCustomerAction(
        "Cart and checkout are only available to customer accounts."
      )
    ) {
      return;
    }
    requireAuth(async () => {
      setAddingToCart(true);
      try {
        await addItem(product.id, quantity);
        toast(`${t("addToCart")}: ${product.name}`, "success");
      } catch (error) {
        toast(error.message || "Could not add to cart.", "error");
      } finally {
        setAddingToCart(false);
      }
    }, t("loginToBuy"));
  }

  function handleBuyNow() {
    if (
      blockCustomerAction(
        "Cart and checkout are only available to customer accounts."
      )
    ) {
      return;
    }
    requireAuth(() => {
      if (!location?.address) {
        document
          .getElementById("bw-location")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      setShowDelivery(true);
    }, t("loginToBuy"));
  }

  async function placeOrder(address) {
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          address_id: address.id,
          items: [{ product_id: product.id, quantity }],
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.message || t("couldNotPlaceOrder"));
      }
      setShowDelivery(false);
      await refreshCart();
      toast(t("orderAdded", { id: data.id }), "success", {
        actionLabel: t("viewCart"),
        onAction: () => navigate("/cart"),
      });
    } catch (error) {
      toast(t(error.message), "error");
    }
  }

  const brandCat = [product.brand, product.category].filter(Boolean).join(" · ");

  async function sendProductReport() {
    if (!user || user.role !== "customer") return;
    if (reportSending || reportSent) return;
    if (!reportReason.trim() || !reportMessage.trim()) {
      toast("Please choose a reason and add a message.", "error");
      return;
    }
    setReportSending(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          target_type: "product",
          target_id: product.id,
          reason: reportReason,
          description: reportMessage,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not send report.");
      setReportSent(true);
      setReportOpen(false);
      toast("Report sent.", "success");
    } catch (error) {
      toast(error.message || "Could not send report.", "error");
    } finally {
      setReportSending(false);
    }
  }

  return (
    <div className="pdp-info">
      <div>
        {brandCat && <p className="t-label text-muted">{brandCat}</p>}
        <h1 className="t-display mt-4">{product.name}</h1>
      </div>

      <div className="flex items-baseline gap-4">
        <span className="t-num-lg">Rs. {formattedPrice}</span>
        <span className="t-small">
          {rating.toFixed(1)} · {reviewCount.toLocaleString()} {t("reviews")}
        </span>
      </div>

      {!inStock && <p className="t-small">{t("currentlyUnavailable")}</p>}

      {summary && <p className="t-body max-w-[52ch]">{summary}</p>}

      <div className="pdp-row">
        {(!user || user.role === "customer") && (
          <div className="pdp-qty">
            <button
              type="button"
              aria-label={t("decreaseQuantity")}
              onClick={() => changeQuantity(quantity - 1)}
              disabled={quantity <= 1}
            >
              −
            </button>
            <span aria-label={t("quantity")}>{quantity}</span>
            <button
              type="button"
              aria-label={t("increaseQuantity")}
              onClick={() => changeQuantity(quantity + 1)}
              disabled={quantity >= MAX_QUANTITY}
            >
              +
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={!inStock || addingToCart}
          onClick={handleAddToCart}
          className="btn-outline"
        >
          {addingToCart ? "Adding..." : t("addToCart")}
        </button>

        <button
          type="button"
          disabled={!inStock}
          onClick={handleBuyNow}
          className="btn-outline"
        >
          {t("buyNow")}
        </button>
      </div>

      <button
        type="button"
        onClick={() => {
          if (
            blockCustomerAction(
              "Wishlists are only available to customer accounts."
            )
          ) {
            return;
          }
          requireAuth(
            () => toggleWishlist(product.id),
            t("loginToWishlist")
          );
        }}
        aria-pressed={liked}
        className="t-small flex w-fit items-center gap-2"
        style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }}
      >
        <Heart size={16} fill={liked ? "currentColor" : "none"} />
        <span>{liked ? t("inWishlist") : t("addToWishlist")}</span>
      </button>

      {(!user || user.role === "customer") && (
        <button type="button" onClick={() => requireAuth(() => setReportOpen(true), "Please log in to report this product.")} className="btn-outline mt-3">
          Report product
        </button>
      )}

      <div>
        <p className="t-label">Deliver to</p>
        <button
          type="button"
          className="t-small mt-2 text-left"
          onClick={() => {
            if (
              blockCustomerAction(
                "Delivery location is only available to customer accounts."
              )
            ) {
              return;
            }
            document
              .getElementById("bw-location")
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
        >
          {user && user.role !== "customer"
            ? "Delivery location is for customer accounts."
            : location?.address || t("setYourLocation")}
        </button>
      </div>

      {showDelivery && (
        <DeliveryConfirmModal
          location={location}
          onClose={() => setShowDelivery(false)}
          onChangeLocation={() => {
            setShowDelivery(false);
            document
              .getElementById("bw-location")
              ?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
          onDone={placeOrder}
        />
      )}

      {reportOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" onClick={() => setReportOpen(false)}>
          <div className="w-full max-w-md rounded-[36px] bg-[#f7f5ee] p-8" onClick={(event) => event.stopPropagation()}>
            <h2 className="text-center text-2xl font-light">Report a problem</h2>
            <label className="mt-6 block t-small">Reason
              <select value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="mt-2 w-full border-0 border-b border-slate-400 bg-transparent py-3">
                <option value="">Choose a reason</option>
                <option>Wrong item received</option>
                <option>Damaged item</option>
                <option>Misleading product information</option>
                <option>Counterfeit or prohibited item</option>
              </select>
            </label>
            <label className="mt-5 block t-small">Message
              <textarea value={reportMessage} onChange={(event) => setReportMessage(event.target.value)} rows={4} className="mt-2 w-full border-0 border-b border-slate-400 bg-transparent" />
            </label>
            <div className="mt-6 flex gap-3">
              <button type="button" onClick={() => setReportOpen(false)} className="btn-outline flex-1">Cancel</button>
              <button type="button" disabled={reportSending || reportSent} onClick={sendProductReport} className="btn-outline flex-1">{reportSent ? "Sent" : reportSending ? "Sending..." : "Send report"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProductInfo;
