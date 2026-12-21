import { useCallback, useState } from "react";
import { AlertTriangle, CheckCircle2, XCircle, Info, X } from "lucide-react";
import { ToastContext } from "./ToastContextInstance";

const STYLES = {
  success: {
    box: "from-emerald-500 to-green-600",
    Icon: CheckCircle2,
  },
  error: {
    box: "from-rose-500 to-red-600",
    Icon: XCircle,
  },
  info: {
    box: "from-sky-500 to-blue-600",
    Icon: Info,
  },
  warning: {
    Icon: AlertTriangle,
  },
};

const CSS = `
@keyframes bw-toast-in {
  from { opacity: 0; transform: translateX(40px) scale(0.96); }
  to   { opacity: 1; transform: translateX(0) scale(1); }
}
.bw-toast { animation: bw-toast-in 0.25s ease-out; }
`;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
  }, []);

  // toast("Saved!", "success", { actionLabel: "View", onAction: () => {} })
  const toast = useCallback(
    (message, type = "success", options = {}) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list.slice(-3), { id, message, type, ...options }]);
      setTimeout(() => remove(id), 5000);
    },
    [remove]
  );

  return (
    <ToastContext.Provider value={toast}>
      {children}

      <style>{CSS}</style>
      <div
        className="pointer-events-none fixed bottom-5 right-5 z-[20000] flex w-[calc(100%-2.5rem)] max-w-sm flex-col gap-3"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const { box, Icon } = STYLES[t.type] || STYLES.info;
          const isWarning = t.type === "warning";
          return (
            <div
              key={t.id}
              role={isWarning ? "status" : undefined}
              className={`bw-toast pointer-events-auto flex ${
                isWarning
                  ? "items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-2 text-rose-950 shadow-lg"
                  : `items-start gap-3 rounded-xl bg-gradient-to-r ${box} px-4 py-3 text-white shadow-xl ring-1 ring-black/10`
              }`}
            >
              {isWarning ? (
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-rose-200 bg-white text-rose-600">
                  <Icon size={15} />
                </span>
              ) : (
                <Icon size={22} className="mt-0.5 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p
                  className={
                    isWarning
                      ? "text-sm font-medium leading-snug"
                      : "text-sm font-semibold leading-snug"
                  }
                >
                  {t.message}
                </p>
                {t.actionLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      remove(t.id);
                      t.onAction?.();
                    }}
                    className="mt-1 text-xs font-bold underline underline-offset-2 hover:no-underline"
                  >
                    {t.actionLabel}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => remove(t.id)}
                aria-label="Dismiss"
                className={`shrink-0 ${
                  isWarning
                    ? "grid h-7 w-7 place-items-center rounded-full text-rose-600 hover:bg-rose-100"
                    : "opacity-80 hover:opacity-100"
                }`}
              >
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
