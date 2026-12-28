import { useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";

import { useAuth } from "../../hooks/useAuth";
import { useLanguage } from "../../hooks/useLanguage";

const API = "/api/addresses";

// value = what is saved in the database, key = dictionary key shown on screen
const LABELS = [
  { value: "Home", key: "home" },
  { value: "Office", key: "office" },
  { value: "Other", key: "other" },
];

export default function DeliveryConfirmModal({
  location,
  onClose,
  onChangeLocation,
  onDone,
}) {
  const { token, user } = useAuth();
  const { t } = useLanguage();

  const [label, setLabel] = useState("Home");
  const [customLabel, setCustomLabel] = useState("");
  const [receiverName, setReceiverName] = useState(user?.name || "");
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // Pre-fill name and phone from the customer's default saved address
  useEffect(() => {
    let active = true;
    async function loadSavedContact() {
      try {
        const response = await fetch(API, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => []);
        if (!response.ok) {
          throw new Error(data.message || "Could not load your saved addresses.");
        }
        const rows = Array.isArray(data) ? data : [];
        if (!active || rows.length === 0) return;
        const saved = rows.find((address) => address.is_default) || rows[0];
        setReceiverName(saved.receiver_name);
        setPhone(saved.phone);
      } catch (err) {
        if (active) setError(err.message || "Could not load your saved addresses.");
      }
    }
    loadSavedContact();
    return () => {
      active = false;
    };
  }, [token]);

  // Close with Escape
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);

    try {
      const headers = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      };

      const finalLabel =
        label === "Other" ? customLabel.trim() || "Other" : label;

      const cleanPhone = phone.trim().replace(/[\s-]/g, "");
      const body = {
        label: finalLabel,
        receiver_name: receiverName.trim(),
        phone: cleanPhone,
        address: location.address,
        landmark: location.landmark,
        city: location.city,
        state: location.state,
        postal_code: location.postal_code,
        latitude: location.lat,
        longitude: location.lng,
      };

      // If this exact address is already saved, reuse it (no duplicates)
      const listRes = await fetch(API, { headers });
      const savedAddresses = await listRes.json().catch(() => []);
      if (!listRes.ok) {
        throw new Error(
          savedAddresses.message || "Could not load your saved addresses."
        );
      }
      const rows = Array.isArray(savedAddresses) ? savedAddresses : [];
      const existing = rows.find(
        (a) =>
          a.address === body.address &&
          a.receiver_name === body.receiver_name &&
          a.phone === body.phone &&
          Math.abs(a.latitude - body.latitude) < 1e-6 &&
          Math.abs(a.longitude - body.longitude) < 1e-6
      );

      if (existing) {
        const response = await fetch(`${API}/${existing.id}/default`, {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` },
        });
        const selected = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(selected.message || "Could not select this delivery address.");
        }
        await onDone(selected);
        return;
      }

      const res = await fetch(API, {
        method: "POST",
        headers,
        body: JSON.stringify({ ...body, is_default: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || t("couldNotSaveAddress"));

      await onDone(data);
    } catch (err) {
      setError(t(err.message));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-black/55 p-4"
      role="presentation"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="pdp-modal delivery-confirm-modal relative w-full max-w-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-confirm-title"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="absolute right-5 top-5 grid h-9 w-9 place-items-center rounded-full border border-line text-muted hover:text-ink"
        >
          <X size={20} />
        </button>

        <div>
          <h2 id="delivery-confirm-title" className="t-h3">{t("checkDelivery")}</h2>
          <p className="t-small mt-2">{t("checkDeliverySub")}</p>
        </div>

        {/* The location being delivered to */}
        <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface px-4 py-4">
          <MapPin size={20} className="mt-0.5 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <p className="t-product break-words">
              {location.address}
            </p>
            {location.landmark && (
              <p className="t-small mt-1 break-words">
                {t("landmark")}: {location.landmark}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onChangeLocation}
            className="t-small shrink-0 underline"
          >
            {t("change")}
          </button>
        </div>

        <label className="t-small block">
          {t("receiverName")}
          <input
            type="text"
            value={receiverName}
            onChange={(e) => setReceiverName(e.target.value)}
            required
            className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink"
          />
        </label>

        <label className="t-small block">
          {t("phoneNumber")}
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="98XXXXXXXX"
            required
            className="mt-1 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink"
          />
        </label>

        <div>
          <p className="t-small">{t("saveAs")}</p>
          <div className="mt-1 flex gap-2">
            {LABELS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setLabel(item.value)}
                aria-pressed={label === item.value}
                className={`chip btn-sm ${
                  label === item.value
                    ? "is-active"
                    : ""
                }`}
              >
                {t(item.key)}
              </button>
            ))}
          </div>

          {label === "Other" && (
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              maxLength={30}
              placeholder={t("customLabelPlaceholder")}
              aria-label={t("customLabelAria")}
              className="mt-2 w-full border-0 border-b border-line bg-transparent px-1 py-3 text-ink outline-none focus:border-ink"
            />
          )}
        </div>

        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
            {t(error)}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row">
          <button
            type="button"
            onClick={onChangeLocation}
            className="btn-outline w-full sm:flex-1"
          >
            {t("changeLocation")}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="btn w-full sm:flex-1"
          >
            {saving ? t("saving") : t("proceedToCart")}
          </button>
        </div>
      </form>
    </div>
  );
}