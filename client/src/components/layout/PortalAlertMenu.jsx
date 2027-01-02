import { useEffect, useRef, useState } from "react";
import { Bell, ChevronRight, FileText, Package, ReceiptText, ShoppingCart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";

function requestJson(path, token) {
  return fetch(path, {
    headers: { Authorization: `Bearer ${token}` },
  }).then(async (response) => {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Could not load alerts.");
    return data;
  });
}

function count(items, predicate) {
  return Array.isArray(items) ? items.filter(predicate).length : 0;
}

export default function PortalAlertMenu() {
  const navigate = useNavigate();
  const { token, user } = useAuth();
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState("");
  const menuRef = useRef(null);

  const isAdmin = user?.role === "admin";
  const isSeller = user?.role === "seller";
  const isCustomer = user?.role === "customer";

  useEffect(() => {
    if (!token || (!isAdmin && !isSeller)) return undefined;
    let active = true;

    const loadAlerts = async () => {
      setError("");
      try {
        if (isAdmin) {
          const [applications, products, requests3d, orders, reports, receipts] =
            await Promise.all([
              requestJson("/api/admin/sellers?status=pending", token),
              requestJson("/api/admin/products?include_deleted=1", token),
              requestJson("/api/admin/3d-requests", token),
              requestJson("/api/admin/orders", token),
              requestJson("/api/admin/reports", token),
              requestJson("/api/admin/receipts", token),
            ]);
          const pendingProducts = count(products, (item) =>
            ["correction_requested", "rejected"].includes(item.status) ||
            item.request_3d_status === "declined"
          );
          const pending3d = count(requests3d, (item) =>
            ["requested", "in_review", "in_progress"].includes(item.status)
          );
          const nextAlerts = [
            { id: "seller-applications", label: "Seller applications", count: Array.isArray(applications) ? applications.length : 0, section: "reports", icon: FileText },
            { id: "products", label: "Products need review", count: pendingProducts + pending3d, section: "products", icon: Package },
            { id: "orders", label: "Orders need attention", count: count(orders, (item) => ["pending", "placed"].includes(item.status)), section: "orders", icon: ShoppingCart },
            { id: "reports", label: "Open reports", count: count(reports, (item) => ["open", "investigating"].includes(item.status)), section: "reports", icon: FileText },
            { id: "receipts", label: "COD receipts pending", count: count(receipts, (item) => item.payment_method === "cash_on_delivery" && item.item_status === "delivered" && item.payment_status === "pending"), section: "receipts", icon: ReceiptText },
          ];
          if (active) setAlerts(nextAlerts.filter((item) => item.count > 0));
        } else {
          const [orders, products, reports, receipts] = await Promise.all([
            requestJson("/api/seller/orders", token),
            requestJson("/api/seller/products", token),
            requestJson("/api/seller/reports", token),
            requestJson("/api/seller/receipts", token),
          ]);
          const nextAlerts = [
            { id: "orders", label: "Orders need attention", count: count(orders, (item) => ["pending", "placed", "confirmed", "processing"].includes(item.status)), section: "orders", icon: ShoppingCart },
            { id: "products", label: "Product changes needed", count: count(products, (item) => ["correction_requested", "rejected"].includes(item.status) || item.request_3d_status === "declined"), section: "products", icon: Package },
            { id: "reports", label: "Unread reports", count: count(reports, (item) => !item.is_read), section: "reports", icon: FileText },
            { id: "receipts", label: "COD receipts pending", count: count(receipts, (item) => item.payment_method === "cash_on_delivery" && item.item_status === "delivered" && item.payment_status === "pending"), section: "receipts", icon: ReceiptText },
          ];
          if (active) setAlerts(nextAlerts.filter((item) => item.count > 0));
        }
      } catch (loadError) {
        if (active) {
          setAlerts([]);
          setError(loadError.message || "Could not load alerts.");
        }
      }
    };
    loadAlerts();
    return () => { active = false; };
  }, [open, token, isAdmin, isSeller]);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    const escape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  if (!isAdmin && !isSeller && !isCustomer) return null;

  if (isCustomer) {
    return (
      <button
        type="button"
        onClick={() => {}}
        aria-label="Alerts"
        className="relative inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-slate-100 transition hover:bg-white/10"
      >
        <Bell size={20} />
        <span className="hidden text-sm sm:inline">Alerts</span>
      </button>
    );
  }

  function selectAlert(section) {
    setOpen(false);
    const route = isAdmin ? "/admin/dashboard" : "/seller/products";
    navigate(route);
    window.dispatchEvent(new CustomEvent("buywise-portal-section", { detail: { section } }));
  }

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-label={`${alerts.length} portal alerts`}
        aria-expanded={open}
        className="relative inline-flex h-9 items-center gap-2 rounded-md px-2.5 text-slate-100 transition hover:bg-white/10"
      >
        <Bell size={20} />
        <span className="hidden text-sm sm:inline">Alerts</span>
        {alerts.length > 0 && (
          <span className="absolute right-0 top-0 inline-flex min-w-5 items-center justify-center rounded-full bg-orange-400 px-1 text-[10px] font-bold leading-5 text-[#131921]">
            {alerts.reduce((sum, item) => sum + item.count, 0)}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-[9500] mt-3 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-xl bg-white text-slate-900 shadow-2xl ring-1 ring-black/10">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <strong>Alerts &amp; actions</strong>
            <span className="text-xs text-slate-500">{alerts.length} categories</span>
          </div>
          {error ? (
            <p role="alert" className="px-4 py-6 text-sm text-red-700">{error}</p>
          ) : alerts.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">All caught up.</p>
          ) : (
            <div className="max-h-80 overflow-y-auto">
              {alerts.map(({ id, label, count: alertCount, section, icon: Icon }) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => selectAlert(section)}
                  className="flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-0 hover:bg-orange-50"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600">
                    <Icon size={17} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <strong className="block text-sm">{label}</strong>
                    <span className="text-xs text-slate-500">{alertCount} need attention</span>
                  </span>
                  <ChevronRight size={16} className="text-slate-400" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
