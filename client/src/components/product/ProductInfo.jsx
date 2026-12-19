import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Heart,
  Zap,
  MapPin,
  Search,
  Minus,
  Plus,
  Check,
} from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapContainer,
  TileLayer,
  Marker,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

import { useAuth } from "../../hooks/useAuth";
import { useCart } from "../../hooks/useCart";
import { useToast } from "../../hooks/useToast";
import { useWishlist } from "../../hooks/useWishlist";
import { useLanguage } from "../../hooks/useLanguage";
import DeliveryConfirmModal from "./DeliveryConfirmModal";

const pinIcon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const STORAGE_KEY = "buywise_delivery_location";
const MAX_QUANTITY = 1000;

const MAP_LAYERS = {
  map: {
    labelKey: "map",
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "&copy; OpenStreetMap",
  },
  satellite: {
    labelKey: "satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri",
  },
};

const DEFAULT_LOCATION = {
  address: "Balkumari, Kathmandu 44600",
  landmark: "Near Times Square",
  lat: 27.671,
  lng: 85.344,
  confirmed: false,
};

function loadSavedLocation() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

    if (
      saved &&
      typeof saved.lat === "number" &&
      typeof saved.lng === "number"
    ) {
      return { confirmed: false, ...saved };
    }
  } catch {
    // Ignore invalid or unavailable local storage.
  }

  return DEFAULT_LOCATION;
}

function formatAddress(result) {
  const address = result?.address || {};

  const area =
    address.neighbourhood ||
    address.suburb ||
    address.quarter ||
    address.road ||
    address.village;

  const city =
    address.city ||
    address.town ||
    address.municipality ||
    address.county;

  const parts = [area, city].filter(Boolean).join(", ");

  const withPostcode =
    parts && address.postcode
      ? `${parts} ${address.postcode}`
      : parts;

  return (
    withPostcode ||
    result?.display_name?.split(",").slice(0, 3).join(",") ||
    ""
  );
}

function MapController({ position, onPick }) {
  const map = useMap();

  useEffect(() => {
    map.setView(position, map.getZoom(), { animate: true });
  }, [map, position]);

  useMapEvents({
    click(event) {
      onPick(event.latlng.lat, event.latlng.lng);
    },
  });

  return null;
}

const LAYOUT_CSS = `
.bw-info-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

@media (min-width: 768px) {
  .bw-info-grid {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  }
}
`;

function ProductInfo({ product, onLocationConfirm }) {
  const [location, setLocation] = useState(loadSavedLocation);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  // holds a dictionary key, translated when shown
  const [searchError, setSearchError] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [layer, setLayer] = useState("map");
  const [showDelivery, setShowDelivery] = useState(false);

  const searchInputRef = useRef(null);

  const { requireAuth, token } = useAuth();
  const navigate = useNavigate();
  const { refresh: refreshCart, addItem } = useCart();
  const toast = useToast();
  const { has: inWishlist, toggle: toggleWishlist } = useWishlist();
  const { t } = useLanguage();
  const [addingToCart, setAddingToCart] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(location));
    } catch {
      // Ignore unavailable local storage.
    }
  }, [location]);

  if (!product) return null;

  const rating = Math.min(
    5,
    Math.max(0, Number(product.rating) || 0)
  );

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

  function changeQuantity(value) {
    const next = Number(value);

    if (Number.isNaN(next)) return;

    setQuantity(
      Math.min(MAX_QUANTITY, Math.max(1, Math.floor(next)))
    );
  }

  function scrollToMap() {
    document
      .getElementById("bw-location")
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function pickPoint(lat, lng) {
    setSearchError("");
    setLocation((previous) => ({
      ...previous,
      lat,
      lng,
      confirmed: false,
    }));

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`
      );

      if (!response.ok) return;

      const data = await response.json();
      const address = formatAddress(data);

      if (address) {
        setLocation({
          address,
          landmark: data.name || "",
          lat,
          lng,
          confirmed: false,
        });
      }
    } catch {
      // Keep the selected pin if reverse geocoding fails.
    }
  }

  async function handleSearch() {
    const text = query.trim();

    if (!text) {
      searchInputRef.current?.focus();
      return;
    }

    setSearching(true);
    setSearchError("");

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=1&countrycodes=np&q=${encodeURIComponent(text)}`
      );

      if (!response.ok) {
        throw new Error("Location search failed.");
      }

      const data = await response.json();

      if (!data.length) {
        setSearchError("addressNotFound");
        return;
      }

      const result = data[0];

      setLocation({
        address: formatAddress(result) || text,
        landmark: result.name || "",
        lat: Number(result.lat),
        lng: Number(result.lon),
        confirmed: false,
      });
    } catch (error) {
      console.error(error);
      setSearchError("searchFailed");
    } finally {
      setSearching(false);
    }
  }

  function handleConfirm() {
    if (location.confirmed) return;

    setSearchError("");

    const confirmedLocation = {
      ...location,
      confirmed: true,
    };

    setLocation(confirmedLocation);
    onLocationConfirm?.(confirmedLocation);
  }

  function handleBuyNow() {
    requireAuth(() => {
      if (!location.confirmed) {
        setSearchError("confirmLocationFirst");
        scrollToMap();
        return;
      }

      setShowDelivery(true);
    }, t("loginToBuy"));
  }

  function handleAddToCart() {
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
          items: [
            {
              product_id: product.id,
              quantity,
            },
          ],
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

  const position = [location.lat, location.lng];
  const activeLayer = MAP_LAYERS[layer];

  return (
    <section className="min-w-0 rounded-lg border border-slate-200 bg-white px-4 py-4 shadow-sm sm:px-5 sm:py-5">
      <style>{LAYOUT_CSS}</style>

      <div className="bw-info-grid">
        {/* Product details, purchase actions, and quantity */}
        <div className="min-w-0">
          <h1 className="text-xl font-medium leading-snug tracking-tight text-slate-900 sm:text-2xl lg:text-[26px]">
            {product.name}
          </h1>

          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <div
              className="flex items-center gap-0.5 text-amber-500"
              aria-label={t("starsLabel", { rating })}
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <span key={star} className="text-lg leading-none">
                  {star <= Math.round(rating) ? "★" : "☆"}
                </span>
              ))}
            </div>

            <span className="font-medium text-slate-700">
              {rating.toFixed(1)}
            </span>

            <span className="text-slate-300">|</span>

            <span className="text-blue-700">
              {reviewCount.toLocaleString()} {t("reviews")}
            </span>
          </div>

          <div className="mt-4 space-y-1.5 text-sm text-slate-700">
            {product.brand && (
              <p>
                <span className="font-semibold text-slate-900">
                  {t("brand")}:
                </span>{" "}
                {product.brand}
              </p>
            )}

            {product.category && (
              <p>
                <span className="font-semibold text-slate-900">
                  {t("category")}:
                </span>{" "}
                {product.category}
              </p>
            )}
          </div>

          <hr className="my-4 border-slate-200" />

          <div>
            <p className="text-xs text-slate-500">{t("price")}</p>

            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Rs. {formattedPrice}
            </h2>

            {!inStock && (
              <p className="mt-1 text-sm font-medium text-red-600">
                {t("currentlyUnavailable")}
              </p>
            )}
          </div>

          <div className="mt-4 max-w-[280px] space-y-2">
            <button
              type="button"
              disabled={!inStock || addingToCart}
              onClick={handleAddToCart}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-full border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 transition-colors hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {addingToCart ? "Adding..." : t("addToCart")}
            </button>

            <button
              type="button"
              disabled={!inStock}
              onClick={handleBuyNow}
              className="flex h-9 w-full items-center justify-center gap-2 rounded-full border border-[#E89100] bg-[#FFA41C] px-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-[#F89912] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Zap size={16} strokeWidth={1.8} />
              {t("buyNow")}
            </button>

            <button
              type="button"
              onClick={() =>
                requireAuth(
                  () => toggleWishlist(product.id),
                  t("loginToWishlist")
                )
              }
              aria-pressed={liked}
              className={`flex h-9 w-full items-center justify-center gap-2 rounded-full border px-3 text-sm font-medium transition-colors ${
                liked
                  ? "border-red-300 bg-red-50 text-red-600 hover:bg-red-100"
                  : "border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Heart
                size={16}
                strokeWidth={1.7}
                fill={liked ? "currentColor" : "none"}
              />
              {liked ? t("inWishlist") : t("addToWishlist")}
            </button>
          </div>

          <div className="mt-4">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {t("quantity")}
            </p>

            <div className="mt-1.5 inline-flex h-9 items-stretch overflow-hidden rounded-lg border border-slate-300 bg-white">
              <button
                type="button"
                aria-label={t("decreaseQuantity")}
                onClick={() => changeQuantity(quantity - 1)}
                disabled={quantity <= 1}
                className="flex w-9 items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Minus size={14} />
              </button>

              <input
                type="number"
                min={1}
                max={MAX_QUANTITY}
                value={quantity}
                onChange={(event) => changeQuantity(event.target.value)}
                aria-label={t("quantity")}
                className="w-14 border-x border-slate-300 text-center text-sm font-medium text-slate-900 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />

              <button
                type="button"
                aria-label={t("increaseQuantity")}
                onClick={() => changeQuantity(quantity + 1)}
                disabled={quantity >= MAX_QUANTITY}
                className="flex w-9 items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Delivery location and map */}
        <div className="min-w-0 space-y-3">
          <h3
            id="bw-location"
            className="text-base font-semibold text-slate-900"
          >
            {t("setYourLocation")}
          </h3>

          <div>
            <div className="relative z-0 overflow-hidden rounded-xl border border-slate-200">
              <div className="absolute left-2 right-2 top-2 z-[1000]">
                <div className="flex items-center rounded-lg border border-slate-200 bg-white shadow-sm">
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        handleSearch();
                      }
                    }}
                    placeholder={t("searchYourLocation")}
                    aria-label={t("searchYourLocation")}
                    className="h-9 w-full min-w-0 flex-1 bg-transparent px-3 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                  />

                  <button
                    type="button"
                    onClick={handleSearch}
                    disabled={searching}
                    aria-label={t("search")}
                    className="flex h-9 w-10 shrink-0 items-center justify-center text-slate-700 hover:text-slate-900 disabled:opacity-50"
                  >
                    <Search size={17} />
                  </button>
                </div>
              </div>

              <MapContainer
                center={position}
                zoom={15}
                zoomControl={false}
                scrollWheelZoom={false}
                style={{ height: 320, width: "100%" }}
              >
                <ZoomControl position="bottomright" />

                <TileLayer
                  key={layer}
                  attribution={activeLayer.attribution}
                  url={activeLayer.url}
                  maxZoom={19}
                />

                <Marker
                  position={position}
                  icon={pinIcon}
                  draggable
                  eventHandlers={{
                    dragend(event) {
                      const { lat, lng } = event.target.getLatLng();
                      pickPoint(lat, lng);
                    },
                  }}
                />

                <MapController position={position} onPick={pickPoint} />
              </MapContainer>
            </div>

            {searchError && (
              <p className="mt-1.5 rounded-md bg-red-50 px-3 py-1.5 text-xs text-red-600">
                {t(searchError)}
              </p>
            )}
          </div>

          <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 bg-white text-xs font-medium">
            {Object.entries(MAP_LAYERS).map(([key, item]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLayer(key)}
                aria-pressed={layer === key}
                className={`px-4 py-1.5 transition-colors ${
                  layer === key
                    ? "bg-slate-900 text-white"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                {t(item.labelKey)}
              </button>
            ))}
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
            <MapPin
              size={22}
              className="mt-0.5 shrink-0 text-slate-500"
            />

            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold leading-snug text-slate-900">
                {location.address}
              </p>

              {location.landmark && (
                <p className="break-words text-xs text-slate-500">
                  {t("landmark")}: {location.landmark}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className={`flex h-9 w-full items-center justify-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors ${
              location.confirmed
                ? "border-green-600 bg-green-50 text-green-700"
                : "border-[#E89100] bg-[#FFA41C] text-slate-900 hover:bg-[#F89912]"
            }`}
          >
            <Check size={15} strokeWidth={2} />
            {location.confirmed
              ? t("locationConfirmed")
              : t("confirmLocation")}
          </button>
        </div>
      </div>

      {showDelivery && (
        <DeliveryConfirmModal
          location={location}
          onClose={() => setShowDelivery(false)}
          onChangeLocation={() => {
            setShowDelivery(false);
            scrollToMap();
          }}
          onDone={placeOrder}
        />
      )}
    </section>
  );
}

export default ProductInfo;