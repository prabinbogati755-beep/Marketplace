import { useCallback, useEffect, useState } from "react";
import { Check, LogOut, RefreshCw, X } from "lucide-react";
import { useToast } from "../../hooks/useToast";

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function DeliveryAccessModal({ onClose }) {
  const toast = useToast();
  const [deliveryId, setDeliveryId] = useState("");
  const [password, setPassword] = useState("");
  const [driver, setDriver] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [dismissedTaskIds, setDismissedTaskIds] = useState(() => new Set());
  const [pinInputs, setPinInputs] = useState({});
  const [cashConfirmed, setCashConfirmed] = useState({});
  const [busy, setBusy] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState(null);
  const [error, setError] = useState("");

  const loadTasks = useCallback(async (token) => {
    const response = await fetch("/api/delivery/orders", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.message || "Could not load delivery tasks.");
    setTasks(Array.isArray(data) ? data : []);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [busy, onClose]);

  async function signIn(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/delivery/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ delivery_id: deliveryId, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not sign in to the delivery portal.");
      setDriver({ ...data.user, token: data.token });
      setPassword("");
      await loadTasks(data.token);
    } catch (err) {
      setError(err.message || "Could not sign in to the delivery portal.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmHandoff(event, task) {
    event.preventDefault();
    setActiveTaskId(task.order_item_id);
    setError("");
    try {
      const response = await fetch(`/api/delivery/orders/${task.order_item_id}/confirm`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${driver.token}`,
        },
        body: JSON.stringify({
          code: String(pinInputs[task.order_item_id] || "").trim(),
          cash_collected: Boolean(cashConfirmed[task.order_item_id]),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (Number.isInteger(Number(data.failed_attempts))) {
          setTasks((current) => current.map((item) =>
            item.order_item_id === task.order_item_id
              ? { ...item, failed_attempts: Number(data.failed_attempts) }
              : item
          ));
        }
        throw new Error(data.message || "Could not confirm this handoff.");
      }
      toast(
        data.payment_status === "collected"
          ? `PIN matched. Order #${task.order_id} delivered and COD collection recorded.`
          : `PIN matched. Item in Order #${task.order_id} marked delivered.`,
        "success"
      );
      onClose();
    } catch (err) {
      setError(err.message || "Could not confirm this handoff.");
    } finally {
      setActiveTaskId(null);
    }
  }

  function signOut() {
    setDriver(null);
    setTasks([]);
    setPassword("");
    setPinInputs({});
    setCashConfirmed({});
    setDismissedTaskIds(new Set());
    setError("");
  }

  async function refreshTasks() {
    setError("");
    await loadTasks(driver.token);
    setDismissedTaskIds(new Set());
  }

  const visibleTasks = tasks.filter((task) => !dismissedTaskIds.has(task.order_item_id));

  return (
    <div
      className="seller-apply-overlay z-[10050]"
      onClick={() => !busy && !activeTaskId && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="delivery-access-title"
        className={`seller-add-modal relative max-h-[90vh] w-full overflow-y-auto rounded-2xl bg-[#f7f5ee] p-4 shadow-2xl sm:p-6 ${
          driver ? "max-w-[680px]" : "max-w-[460px]"
        }`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="relative border-b border-slate-200 pb-4 text-center">
          <p className="t-label">BuyWise</p>
          <h2 id="delivery-access-title" className="mt-2 text-xl font-light text-[#131921]">
            {driver ? "Delivery tasks" : "Delivery staff access"}
          </h2>
          <button
            type="button"
            disabled={busy || Boolean(activeTaskId)}
            onClick={onClose}
            aria-label="Close delivery access"
            className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5 disabled:opacity-50"
          >
            <X size={19} />
          </button>
        </div>

        {!driver ? (
          <div>
            <form onSubmit={signIn} className="mt-5 space-y-3">
              <label className="block text-sm font-medium text-slate-700">
                Delivery ID
                <input
                  required
                  minLength={3}
                  maxLength={30}
                  autoCapitalize="none"
                  autoComplete="username"
                  value={deliveryId}
                  onChange={(event) => setDeliveryId(event.target.value.toLowerCase())}
                  placeholder="demodeliv1"
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                />
              </label>
              <label className="block text-sm font-medium text-slate-700">
                Password
                <input
                  required
                  minLength={12}
                  maxLength={128}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                />
              </label>
              {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
              <button type="submit" disabled={busy} className="btn-outline mt-2 w-full">
                {busy ? "Signing in..." : "Sign in"}
              </button>
            </form>
          </div>
        ) : (
          <div className="mt-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
              <div>
                <p className="font-semibold text-slate-900">{driver.name}</p>
                <p className="text-xs text-slate-500">Delivery ID: {driver.delivery_id}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => refreshTasks().catch((err) => setError(err.message))}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw size={14} /> Refresh
                </button>
                <button
                  type="button"
                  onClick={signOut}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <LogOut size={14} /> Sign out
                </button>
              </div>
            </div>
            {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {visibleTasks.length === 0 ? (
              <p className="mt-5 rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                {tasks.length === 0 ? "No COD items are currently out for delivery." : "All tasks are hidden. Refresh to show them again."}
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {visibleTasks.map((task) => (
                  <article key={task.order_item_id} className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[#131921]">Order #{task.order_id} · {task.product_name} × {task.quantity}</p>
                        <p className="mt-1 text-xs text-slate-500">Item #{task.order_item_id} · {formatDateTime(task.order_created_at)}</p>
                      </div>
                      <div className="flex items-start gap-2">
                        <p className="font-semibold text-[#131921]">Rs. {Number(task.line_total || 0).toLocaleString("en-US")}</p>
                        <button
                          type="button"
                          onClick={() => setDismissedTaskIds((current) => new Set([...current, task.order_item_id]))}
                          aria-label={`Dismiss Order #${task.order_id} task`}
                          className="rounded-full p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                      <p className="font-medium">{task.ship_receiver_name} · {task.ship_phone}</p>
                      <p className="mt-1">{[task.ship_address, task.ship_landmark, task.ship_city, task.ship_state, task.ship_postal_code].filter(Boolean).join(", ")}</p>
                    </div>
                    {Number(task.failed_attempts) >= 3 ? (
                      <p className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                        PIN attempts exhausted. Seller and admin have been notified; ask the customer to issue a new PIN.
                      </p>
                    ) : (
                    <form onSubmit={(event) => confirmHandoff(event, task)} className="mt-3 border-t border-slate-100 pt-3">
                      <label className="block text-sm font-medium text-slate-700">
                        Customer’s six-digit delivery PIN
                        <input
                          required
                          inputMode="numeric"
                          autoComplete="off"
                          pattern="[0-9]{6}"
                          maxLength={6}
                          value={pinInputs[task.order_item_id] || ""}
                          onChange={(event) => setPinInputs((current) => ({
                            ...current,
                            [task.order_item_id]: event.target.value.replace(/\D/g, "").slice(0, 6),
                          }))}
                          placeholder="Enter PIN after handoff"
                          className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-center font-mono text-lg tracking-[0.3em] outline-none focus:border-[#FFA41C]"
                        />
                      </label>
                      <label className="mt-3 flex items-start gap-2 text-xs leading-5 text-slate-600">
                        <input
                          type="checkbox"
                          checked={Boolean(cashConfirmed[task.order_item_id])}
                          onChange={(event) => setCashConfirmed((current) => ({
                            ...current,
                            [task.order_item_id]: event.target.checked,
                          }))}
                          className="mt-1 accent-[#c96a00]"
                        />
                        I handed over this item and collected the full COD cash amount.
                      </label>
                      <button
                        type="submit"
                        disabled={activeTaskId === task.order_item_id || String(pinInputs[task.order_item_id] || "").length !== 6 || !cashConfirmed[task.order_item_id]}
                        className="btn-outline mt-4 w-full"
                      >
                        {activeTaskId === task.order_item_id ? "Verifying..." : <><Check size={15} className="mr-2 inline" />Verify PIN and mark delivered</>}
                      </button>
                    </form>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

      </section>
    </div>
  );
}
