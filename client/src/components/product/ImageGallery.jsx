import { Component, useEffect, useState } from "react";
import ModelViewer from "../3D/ModelViewer";

const productImageFiles = import.meta.glob(
  "../../assets/products/**/*.{png,jpg,jpeg,webp,avif}",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

class ModelErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function ImageGallery({
  images,
  productId,
  model3d,
  hotspots,
  imageFolder,
  categoryId,
  children,
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [show3D, setShow3D] = useState(false);
  const [broken, setBroken] = useState({});
  const [autoPlay, setAutoPlay] = useState(true);
  const [paused, setPaused] = useState(false);

  const imageCount = Array.isArray(images) ? images.length : 0;

  useEffect(() => {
    Promise.resolve().then(() => {
      setActiveIndex(0);
      setBroken({});
      setAutoPlay(true);
      setPaused(false);
    });
  }, [productId]);

  useEffect(() => {
    if (!autoPlay || paused || imageCount < 2) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const id = setInterval(() => {
      if (document.hidden) return;
      setActiveIndex((prev) => (prev + 1) % imageCount);
    }, 4500);

    return () => clearInterval(id);
  }, [autoPlay, paused, imageCount]);

  const categoryFolder =
    categoryId === 1
      ? "technology"
      : categoryId === 2
        ? "gaming"
        : categoryId === 3
          ? "fashion"
          : "appliances";

  const getImageUrl = (image) => {
    const raw = String(image?.image_url || "").trim();
    if (!raw) return "";
    if (/^(https?:\/\/|\/uploads\/|\/assets\/|data:|blob:)/i.test(raw)) {
      return raw;
    }
    const imagePath = `../../assets/products/${categoryFolder}/${imageFolder}/${raw}`;
    return productImageFiles[imagePath] || raw;
  };

  if (!images || images.length === 0) {
    return (
      <div className="pdp-maincol">
        <div className="pdp-main tile flex items-center justify-center">
          <span className="t-small">Image unavailable</span>
        </div>
      </div>
    );
  }

  const safeIndex = activeIndex < images.length ? activeIndex : 0;
  const activeUrl = getImageUrl(images[safeIndex]);

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="pdp-gallery">
        {images.length > 1 && (
          <div className="pdp-thumbs">
            {images.map((image, index) => {
              const url = getImageUrl(image);
              const isActive = index === safeIndex;
              return (
                <button
                  key={`${productId}-${index}`}
                  type="button"
                  className="pdp-thumb"
                  aria-current={isActive ? "true" : undefined}
                  aria-label={`View image ${index + 1}`}
                  onClick={() => {
                    setActiveIndex(index);
                    setAutoPlay(false);
                  }}
                >
                  {url && !broken[index] ? (
                    <img
                      src={url}
                      alt={`Product thumbnail ${index + 1}`}
                      width={88}
                      height={88}
                      loading={index === 0 ? "eager" : "lazy"}
                      decoding="async"
                      onError={() =>
                        setBroken((prev) => ({ ...prev, [index]: true }))
                      }
                    />
                  ) : (
                    <span className="t-small flex h-full w-full items-center justify-center">
                      —
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <div className="pdp-maincol">
          <div className="pdp-main tile flex items-center justify-center">
            {activeUrl && !broken[safeIndex] ? (
              <img
                src={activeUrl}
                alt="Product"
                width={640}
                height={640}
                loading={safeIndex === 0 ? "eager" : "lazy"}
                decoding="async"
                style={{ objectFit: "cover" }}
                onError={() =>
                  setBroken((prev) => ({ ...prev, [safeIndex]: true }))
                }
              />
            ) : (
              <span className="t-small">Image unavailable</span>
            )}
          </div>

          {model3d ? (
            <div className="pdp-3d">
              <button
                type="button"
                onClick={() => setShow3D(true)}
                className="btn-outline"
              >
                View in 3D
              </button>
            </div>
          ) : (
            <div className="pdp-3d">
              <p className="t-small">No 3D available</p>
            </div>
          )}

          {children}
        </div>
      </div>

      {show3D && (
        <div
          className="pdp-modal-bg"
          role="presentation"
          onClick={() => setShow3D(false)}
        >
          <div
            className="pdp-modal"
            role="dialog"
            aria-modal="true"
            aria-label="3D product preview"
            style={{
              width: "min(760px, 100%)",
              height: "min(560px, 80vh)",
              padding: 0,
              overflow: "hidden",
              position: "relative",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShow3D(false)}
              aria-label="Close 3D viewer"
              className="btn-outline"
              style={{
                position: "absolute",
                top: 12,
                right: 12,
                zIndex: 20,
                background: "var(--panel)",
              }}
            >
              Close
            </button>

            <ModelErrorBoundary
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-surface p-6">
                  {activeUrl ? (
                    <img
                      src={activeUrl}
                      alt="Product photo fallback"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="t-small">Image unavailable</span>
                  )}
                </div>
              }
            >
              <ModelViewer
                productId={productId}
                model3d={model3d}
                hotspots={hotspots}
              />
            </ModelErrorBoundary>
          </div>
        </div>
      )}
    </div>
  );
}

export default ImageGallery;
