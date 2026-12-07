import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, XCircle, Info, X } from "lucide-react";

const ToastContext = createContext(null);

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
          return (
            <div
              key={t.id}
              className={`bw-toast pointer-events-auto flex items-start gap-3 rounded-xl bg-gradient-to-r ${box} px-4 py-3 text-white shadow-xl ring-1 ring-black/10`}
            >
              <Icon size={22} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold leading-snug">{t.message}</p>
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
                className="shrink-0 opacity-80 hover:opacity-100"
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

export function useToast() {
  return useContext(ToastContext);
}