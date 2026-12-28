export const LOCATION_STORAGE_KEY = "buywise_location";

export const DEFAULT_COORDS = {
  lat: 27.671,
  lng: 85.344,
  address: "",
};

export function loadSavedLocation() {
  try {
    const raw =
      localStorage.getItem(LOCATION_STORAGE_KEY) ||
      localStorage.getItem("buywise_delivery_location");
    if (!raw) return DEFAULT_COORDS;
    const saved = JSON.parse(raw);
    if (
      saved &&
      typeof saved.lat === "number" &&
      typeof saved.lng === "number"
    ) {
      return {
        lat: saved.lat,
        lng: saved.lng,
        address: saved.address || "",
        landmark: saved.landmark || "",
        city: saved.city || "",
        state: saved.state || "",
        postal_code: saved.postal_code || "",
        confirmed: Boolean(saved.confirmed || saved.address),
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_COORDS;
}

export function saveLocation(loc) {
  try {
    localStorage.setItem(
      LOCATION_STORAGE_KEY,
      JSON.stringify({
        lat: loc.lat,
        lng: loc.lng,
        address: loc.address || "",
        landmark: loc.landmark || "",
        city: loc.city || "",
        state: loc.state || "",
        postal_code: loc.postal_code || "",
        confirmed: true,
      })
    );
  } catch {
    // ignore storage errors
  }
}
