import { useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";

export default function InfoPopup({ info, onClose, position, containerRef }) {
  const popupRef = useRef(null);
  const [popupPosition, setPopupPosition] = useState(null);

  useLayoutEffect(() => {
    if (!info) return undefined;

    function positionPopup() {
      const container = containerRef?.current?.getBoundingClientRect();
      const popup = popupRef.current?.getBoundingClientRect();
      if (!container || !popup) return;

      const gap = 12;
      const anchorX = position?.x ?? container.width - popup.width - gap;
      const anchorY = position?.y ?? gap;
      let left = position ? anchorX + gap : anchorX;
      if (left + popup.width > container.width - gap) {
        left = anchorX - popup.width - gap;
      }

      left = Math.max(gap, Math.min(left, container.width - popup.width - gap));
      const top = Math.max(
        gap,
        Math.min(anchorY - 24, container.height - popup.height - gap)
      );
      setPopupPosition({ left, top });
    }

    positionPopup();
    window.addEventListener("resize", positionPopup);
    return () => window.removeEventListener("resize", positionPopup);
  }, [containerRef, info, position]);

  if (!info) return null;

  let features = [];
  if (Array.isArray(info.features)) {
    features = info.features;
  } else if (typeof info.features === "string") {
    try {
      features = JSON.parse(info.features);
    } catch {
      features = info.features.split("|");
    }
  }

  return (
    <section
      ref={popupRef}
      aria-label={`${info.title || "3D product"} details`}
      className="modal-scroll absolute z-20 max-h-[calc(100%-1.5rem)] w-[min(420px,calc(100%-1.5rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white/95 p-6 text-slate-900 shadow-xl backdrop-blur-xl"
      style={{
        left: popupPosition?.left ?? 12,
        top: popupPosition?.top ?? 12,
        visibility: popupPosition ? "visible" : "hidden",
      }}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close 3D details"
        className="absolute right-3 top-3 rounded-full p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
      >
        <X size={18} />
      </button>

      <h2 className="pr-8 text-xl font-medium">{info.title}</h2>
      {info.subtitle && (
        <p className="mt-1 text-base text-slate-500">{info.subtitle}</p>
      )}

      {features.length > 0 && (
        <ul className="mt-4 space-y-2 border-b border-slate-200 pb-4 text-base text-slate-700">
          {features.map((feature, index) => (
            <li key={`${feature}-${index}`} className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-900" />
              <span>{feature}</span>
            </li>
          ))}
        </ul>
      )}

      {info.description && (
        <p className="mt-4 text-base leading-7 text-slate-600">{info.description}</p>
      )}

      {info.learn_more_url && (
        <a
          href={info.learn_more_url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex w-full items-center justify-center gap-3 rounded-full border border-slate-300 bg-slate-100 px-5 py-3 text-sm font-semibold text-slate-900 transition hover:bg-slate-200"
        >
          Learn More <span aria-hidden="true">→</span>
        </a>
      )}
    </section>
  );
}
