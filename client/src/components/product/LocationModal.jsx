import { useEffect, useRef, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  MapContainer,
  Marker,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import markerIcon from "leaflet/dist/images/marker-icon.png";
import markerIcon2x from "leaflet/dist/images/marker-icon-2x.png";
import markerShadow from "leaflet/dist/images/marker-shadow.png";

import { useLanguage } from "../../hooks/useLanguage";
import { DEFAULT_COORDS, saveLocation } from "../../lib/location";

const pinIcon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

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
    parts && address.postcode ? `${parts} ${address.postcode}` : parts;
  return (
    withPostcode ||
    result?.display_name?.split(",").slice(0, 3).join(",") ||
    ""
  );
}

function getAddressParts(result) {
  const address = result?.address || {};
  return {
    city:
      address.city ||
      address.town ||
      address.municipality ||
      address.village ||
      address.county ||
      "",
    state: address.state || address.region || address.province || "",
    postal_code: address.postcode || "",
  };
}

function MapController({ position, onPick }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 60);
    return () => clearTimeout(timer);
  }, [map]);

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

export default function LocationModal({ open, initialLocation, onCancel, onConfirm }) {
  const { t } = useLanguage();
  const [draft, setDraft] = useState(initialLocation || DEFAULT_COORDS);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [layer, setLayer] = useState("map");
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  async function pickPoint(lat, lng) {
    setSearchError("");
    setDraft({
      lat,
      lng,
      address: "",
      landmark: "",
      city: "",
      state: "",
      postal_code: "",
    });
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&lat=${lat}&lon=${lng}`
      );
      if (!response.ok) return;
      const data = await response.json();
      const address = formatAddress(data);
      if (address) {
        setDraft({
          lat,
          lng,
          address,
          landmark: data.name || "",
          ...getAddressParts(data),
        });
      }
    } catch {
      // keep coordinates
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
      if (!response.ok) throw new Error("Location search failed.");
      const data = await response.json();
      if (!data.length) {
        setSearchError("addressNotFound");
        return;
      }
      const result = data[0];
      setDraft({
        address: formatAddress(result) || text,
        landmark: result.name || "",
        lat: Number(result.lat),
        lng: Number(result.lon),
        ...getAddressParts(result),
      });
    } catch {
      setSearchError("searchFailed");
    } finally {
      setSearching(false);
    }
  }

  function handleConfirm() {
    const finalLoc = {
      lat: draft.lat,
      lng: draft.lng,
      address: draft.address || `${draft.lat.toFixed(4)}, ${draft.lng.toFixed(4)}`,
      landmark: draft.landmark || "",
      city: draft.city || "",
      state: draft.state || "",
      postal_code: draft.postal_code || "",
      confirmed: true,
    };
    saveLocation(finalLoc);
    onConfirm(finalLoc);
  }

  const position = [draft.lat, draft.lng];
  const activeLayer = MAP_LAYERS[layer];

  return (
    <div
      className="pdp-modal-bg"
      role="presentation"
      onClick={onCancel}
    >
      <div
        className="pdp-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("setYourLocation")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="t-label">{t("setYourLocation")}</h2>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="auth-eye"
            style={{ position: "static", transform: "none" }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-line pb-2">
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSearch();
              }
            }}
            placeholder={t("searchYourLocation")}
            aria-label={t("searchYourLocation")}
            className="t-body w-full bg-transparent outline-none"
          />
          <button
            type="button"
            onClick={handleSearch}
            disabled={searching}
            aria-label={t("search")}
            className="chip"
          >
            <Search size={15} />
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.entries(MAP_LAYERS).map(([key, item]) => (
            <button
              key={key}
              type="button"
              onClick={() => setLayer(key)}
              aria-pressed={layer === key}
              className={`chip ${layer === key ? "is-active" : ""}`}
            >
              {t(item.labelKey)}
            </button>
          ))}
        </div>

        <div className="pdp-map">
          <MapContainer
            center={position}
            zoom={15}
            zoomControl={false}
            scrollWheelZoom={false}
            style={{ height: "100%", width: "100%" }}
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
          <p className="auth-error" role="alert">
            {t(searchError)}
          </p>
        )}

        <div className="flex items-start gap-2">
          <MapPin size={16} className="mt-0.5 shrink-0 text-muted" />
          <p className="t-small">
            {draft.address || "Tap the map or search to select a delivery address."}
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button type="button" onClick={onCancel} className="btn-outline">
            Cancel
          </button>
          <button type="button" onClick={handleConfirm} className="btn">
            {t("confirmLocation")}
          </button>
        </div>
      </div>
    </div>
  );
}
