import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function HorizontalTableScroll({ children, title, actions }) {
  const viewportRef = useRef(null);
  const [scrollState, setScrollState] = useState({
    overflow: false,
    left: false,
    right: false,
  });

  const updateScrollState = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const maxScroll = viewport.scrollWidth - viewport.clientWidth;
    const nextState = {
      overflow: maxScroll > 1,
      left: viewport.scrollLeft > 1,
      right: maxScroll - viewport.scrollLeft > 1,
    };
    setScrollState((current) =>
      current.overflow === nextState.overflow &&
      current.left === nextState.left &&
      current.right === nextState.right
        ? current
        : nextState
    );
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return undefined;

    updateScrollState();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(updateScrollState);
    observer?.observe(viewport);
    if (viewport.firstElementChild) {
      observer?.observe(viewport.firstElementChild);
    }
    window.addEventListener("resize", updateScrollState);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [updateScrollState]);

  function scroll(direction) {
    const viewport = viewportRef.current;
    if (!viewport) return;
    viewport.scrollBy({
      left: direction * Math.max(viewport.clientWidth * 0.75, 120),
      behavior: "smooth",
    });
  }

  return (
    <div className="table-horizontal-scroll">
      <div className="table-horizontal-scroll__header">
        <h2 className="table-horizontal-scroll__title">{title}</h2>
        <div className="table-horizontal-scroll__actions">
          {actions}
          {scrollState.overflow && (
            <div
              className="table-horizontal-scroll__controls"
              role="group"
              aria-label="Scroll table horizontally"
            >
              <button
                type="button"
                className="table-horizontal-scroll__button"
                aria-label="Scroll table left"
                title="Scroll table left"
                disabled={!scrollState.left}
                onClick={() => scroll(-1)}
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="table-horizontal-scroll__button"
                aria-label="Scroll table right"
                title="Scroll table right"
                disabled={!scrollState.right}
                onClick={() => scroll(1)}
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
      <div
        ref={viewportRef}
        className="table-horizontal-scroll__viewport overflow-x-auto"
        onScroll={updateScrollState}
      >
        {children}
      </div>
    </div>
  );
}
