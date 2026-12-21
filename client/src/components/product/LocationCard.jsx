import { useEffect, useRef, useState } from "react";
import { MapPin, Search } from "lucide-react";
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
import { useAuth } from "../../hooks/useAuth";
import { useCustomerActionBlocker } from "../../hooks/useCustomerActionBlocker";
import { saveLocation } from "../../lib/location";

const pinIcon = L.icon({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
});

const DEFAULT_CENTER = [27.7172, 85.324];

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

function MapController({ position, onPick }) {
  const map = useMap();

  useEffect(() => {
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 0);
    const onResize = () => map.invalidateSize();
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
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

export default function LocationCard({ location, onConfirm }) {
  const { t } = useLanguage();
  const { user } = useAuth();
  const blockCustomerAction = useCustomerActionBlocker();
  const [draft, setDraft] = useState(
    location || { lat: DEFAULT_CENTER[0], lng: DEFAULT_CENTER[1], address: "", landmark: "" }
  );
  const [confirmed, setConfirmed] = useState(Boolean(location?.confirmed));
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [mode, setMode] = useState("map");
  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!location) return;
    Promise.resolve().then(() => {
      setDraft(location);
      setConfirmed(Boolean(location.confirmed));
    });
  }, [location]);

  async function pickPoint(lat, lng) {
    setSearchError("");
    setConfirmed(false);
    setDraft((prev) => ({ ...prev, lat, lng, confirmed: false }));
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
          confirmed: false,
        });
      }
    } catch {
      // keep coordinates
    }
  }

  async function handleSearch(event) {
    if (event) event.preventDefault();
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
      setConfirmed(false);
      setDraft({
        address: formatAddress(result) || text,
        landmark: result.name || "",
        lat: Number(result.lat),
        lng: Number(result.lon),
        confirmed: false,
      });
    } catch {
      setSearchError("searchFailed");
    } finally {
      setSearching(false);
    }
  }

  function handleConfirm() {
    if (confirmed) return;
    const finalLoc = {
      lat: draft.lat,
      lng: draft.lng,
      address: draft.address || `${draft.lat.toFixed(4)}, ${draft.lng.toFixed(4)}`,
      landmark: draft.landmark || "",
      confirmed: true,
    };
    saveLocation(finalLoc);
    setDraft(finalLoc);
    setConfirmed(true);
    if (onConfirm) onConfirm(finalLoc);
  }

  const position = [
    typeof draft?.lat === "number" ? draft.lat : DEFAULT_CENTER[0],
    typeof draft?.lng === "number" ? draft.lng : DEFAULT_CENTER[1],
  ];
  const activeLayer = MAP_LAYERS[mode];

  if (user && user.role !== "customer") {
    return (
      <section
        id="bw-location"
        className="flex flex-col gap-3 rounded-[20px] border border-line bg-page p-5"
      >
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-full border border-line bg-panel">
            <MapPin size={17} />
          </span>
          <div>
            <h3 className="t-label">{t("setYourLocation")}</h3>
            <p className="t-small mt-1">
              Delivery location is only available to customer accounts.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="btn-outline btn-sm w-fit"
          onClick={() =>
            blockCustomerAction(
              "Delivery location is only available to customer accounts."
            )
          }
        >
          Change location
        </button>
      </section>
    );
  }

  return (
    <div id="bw-location" className="flex flex-col gap-4">
      <h3 className="t-label">{t("setYourLocation")}</h3>

      <div className="pdp-map">
        <form className="pdp-map-search" onSubmit={handleSearch}>
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchYourLocation")}
            aria-label={t("searchYourLocation")}
          />
          <button type="submit" disabled={searching} aria-label="Search">
            <Search size={16} />
          </button>
        </form>

        <MapContainer
          center={position}
          zoom={15}
          zoomControl={false}
          scrollWheelZoom={false}
          style={{ height: "100%", width: "100%" }}
        >
          <ZoomControl position="bottomright" />
          <TileLayer
            key={mode}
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

      <div className="pdp-seg" role="group" aria-label="Map view">
        <button
          type="button"
          aria-pressed={mode === "map"}
          onClick={() => setMode("map")}
        >
          Map
        </button>
        <button
          type="button"
          aria-pressed={mode === "satellite"}
          onClick={() => setMode("satellite")}
        >
          Satellite
        </button>
      </div>

      <div className="pdp-addr">
        <MapPin />
        <div>
          <p className="t-product">
            {draft.address || "Tap the map or search to select a delivery address."}
          </p>
          {draft.landmark && (
            <p className="t-small">Landmark: {draft.landmark}</p>
          )}
        </div>
      </div>

      <button
        type="button"
        disabled={confirmed}
        onClick={handleConfirm}
        className="btn-outline"
      >
        {confirmed ? "✓ Location confirmed" : t("confirmLocation")}
      </button>
    </div>
  );
}
