import { useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/LanguageContext";

const API = "http://localhost:5000/api/addresses";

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
    fetch(API, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : []))
      .then((rows) => {
        if (!active || rows.length === 0) return;
        const saved = rows.find((a) => a.is_default) || rows[0];
        setReceiverName(saved.receiver_name);
        setPhone(saved.phone);
      })
      .catch(() => {});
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
        latitude: location.lat,
        longitude: location.lng,
      };

      // If this exact address is already saved, reuse it (no duplicates)
      const listRes = await fetch(API, { headers });
      const rows = listRes.ok ? await listRes.json() : [];
      const existing = rows.find(
        (a) =>
          a.address === body.address &&
          a.receiver_name === body.receiver_name &&
          a.phone === body.phone &&
          Math.abs(a.latitude - body.latitude) < 1e-6 &&
          Math.abs(a.longitude - body.longitude) < 1e-6
      );

      if (existing) {
        onDone(existing);
        return;
      }

      const res = await fetch(API, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || t("couldNotSaveAddress"));

      onDone(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center overflow-y-auto bg-black/55 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md space-y-4 rounded-2xl bg-white p-6 text-slate-900 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label={t("close")}
          className="absolute right-4 top-4 text-slate-500 hover:text-slate-900"
        >
          <X size={20} />
        </button>

        <div>
          <h2 className="text-lg font-semibold">{t("checkDelivery")}</h2>
          <p className="text-sm text-slate-500">{t("checkDeliverySub")}</p>
        </div>

        {/* The location being delivered to */}
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3">
          <MapPin size={22} className="mt-0.5 shrink-0 text-slate-500" />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold">
              {location.address}
            </p>
            {location.landmark && (
              <p className="break-words text-xs text-slate-500">
                {t("landmark")}: {location.landmark}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onChangeLocation}
            className="shrink-0 text-xs font-semibold text-blue-700 hover:underline"
          >
            {t("change")}
          </button>
        </div>

        <label className="block text-sm font-medium">
          {t("receiverName")}
          <input
            type="text"
            value={receiverName}
            onChange={(e) => setReceiverName(e.target.value)}
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
          />
        </label>

        <label className="block text-sm font-medium">
          {t("phoneNumber")}
          <input
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="98XXXXXXXX"
            required
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
          />
        </label>

        <div>
          <p className="text-sm font-medium">{t("saveAs")}</p>
          <div className="mt-1 flex gap-2">
            {LABELS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setLabel(item.value)}
                aria-pressed={label === item.value}
                className={`rounded-full border px-4 py-1 text-xs font-medium ${
                  label === item.value
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-300 text-slate-700 hover:bg-slate-50"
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
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-600"
            />
          )}
        </div>

        {error && (
          <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-600">
            {t(error)}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onChangeLocation}
            className="h-10 flex-1 rounded-full border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("changeLocation")}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-10 flex-1 rounded-full border border-[#E89100] bg-[#FFA41C] text-sm font-semibold text-slate-900 hover:bg-[#F89912] disabled:opacity-60"
          >
            {saving ? t("saving") : t("confirmContinue")}
          </button>
        </div>
      </form>
    </div>
  );
}