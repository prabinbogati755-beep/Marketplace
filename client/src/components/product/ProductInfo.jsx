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
import ProductReportModal from "./ProductReportModal";
import ProductTrustBadge from "../common/ProductTrustBadge";

const MAX_QUANTITY = 1000;

function ProductInfo({ product, location }) {
  const [quantity, setQuantity] = useState(1);
  const [showDelivery, setShowDelivery] = useState(false);
  const [addingToCart, setAddingToCart] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const { requireAuth, token, user } = useAuth();
  const navigate = useNavigate();
  const { addItem } = useCart();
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

  async function proceedToCart() {
    try {
      await addItem(product.id, quantity);
      setShowDelivery(false);
      toast(`${t("addToCart")}: ${product.name}`, "success");
      navigate("/cart");
    } catch (error) {
      toast(error.message || "Could not add this product to your cart.", "error");
    }
  }

  const brandCat = [product.brand, product.category].filter(Boolean).join(" · ");

  return (
    <div className="pdp-info">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          {brandCat && <p className="t-label text-muted">{brandCat}</p>}
          <ProductTrustBadge product={product} />
        </div>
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
          onDone={proceedToCart}
        />
      )}

      {reportOpen && (
        <ProductReportModal
          product={product}
          token={token}
          email={user?.email}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}

export default ProductInfo;
