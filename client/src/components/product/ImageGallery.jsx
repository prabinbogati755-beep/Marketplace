import { Component, useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
  imageFolder,
  categoryId,
}) {
  const [current, setCurrent] = useState(0);
  const [show3D, setShow3D] = useState(false);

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
    const imagePath =
      `../../assets/products/${categoryFolder}/${imageFolder}/${raw}`;

    return productImageFiles[imagePath] || raw;
  };

  const next = () => {
    setCurrent((prev) => (prev + 1) % images.length);
  };

  const prev = () => {
    setCurrent((prev) =>
      prev === 0 ? images.length - 1 : prev - 1
    );
  };

  useEffect(() => {
    if (!images || images.length === 0) return;

    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % images.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [images]);

  const [galleryProductId, setGalleryProductId] = useState(productId);
  if (galleryProductId !== productId) {
    setGalleryProductId(productId);
    setCurrent(0);
  }

  if (!images || images.length === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl bg-white p-4 shadow-md sm:p-5">
      <div>
        {/* Main Image */}
        <div className="relative flex aspect-[1.17/1] w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-800/70 bg-white">
          {getImageUrl(images[current]) ? (
            <img
              src={getImageUrl(images[current])}
              alt="Product"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="text-sm text-slate-400">Image unavailable</div>
          )}

          <button
            type="button"
            onClick={prev}
            aria-label="Previous image"
            className="absolute left-5 top-1/2 flex h-[56px] w-[56px] -translate-y-1/2 items-center justify-center rounded-full bg-[#FDC700] text-slate-900 shadow-lg transition hover:bg-[#f0bc00] sm:h-[68px] sm:w-[68px]"
          >
            <ChevronLeft size={28} strokeWidth={2.2} />
          </button>

          <button
            type="button"
            onClick={next}
            aria-label="Next image"
            className="absolute right-5 top-1/2 flex h-[56px] w-[56px] -translate-y-1/2 items-center justify-center rounded-full bg-[#FDC700] text-slate-900 shadow-lg transition hover:bg-[#f0bc00] sm:h-[68px] sm:w-[68px]"
          >
            <ChevronRight size={28} strokeWidth={2.2} />
          </button>
        </div>

        {/* Dots */}
        <div className="mt-4 flex justify-center gap-2">
          {images.map((_, index) => (
            <button
              key={index}
              type="button"
              onClick={() => setCurrent(index)}
              aria-label={`View image ${index + 1}`}
              className={`h-2.5 w-2.5 rounded-full transition ${
                current === index ? "bg-[#FFA41C]" : "bg-slate-200"
              }`}
            />
          ))}
        </div>

        {/* Thumbnails */}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {images.map((image, index) => {
            const url = getImageUrl(image);
            return url ? (
              <img
                key={index}
                src={url}
                alt="Product thumbnail"
                onClick={() => setCurrent(index)}
                className={`h-12 w-12 cursor-pointer rounded-md border-2 bg-white object-cover p-0.5 transition hover:scale-105 ${
                  current === index ? "border-[#FFA41C]" : "border-slate-200"
                }`}
              />
            ) : null;
          })}
        </div>

        {/* View in 3D */}
        {model3d ? (
          <button
            onClick={() => setShow3D(true)}
            className="mt-5 w-full rounded-xl bg-[#ffa41c] py-3 font-semibold text-[#0f172a] shadow-sm hover:bg-[#f89912] transition-colors"
          >
            View in 3D
          </button>
        ) : null}
      </div>

      {/* 3D Popup */}
      {show3D && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">

          <div className="bg-[#ffffff] rounded-2xl w-[calc(100%-1rem)] h-[70vh] md:w-[700px] md:h-[520px] shadow-2xl relative max-w-full">

            <button
              onClick={() => setShow3D(false)}
              className="absolute top-3 right-4 text-3xl font-bold text-[#0f172a] hover:text-[#ffa41c] z-20"
            >
              ×
            </button>

            <div className="relative w-full h-full rounded-2xl overflow-hidden">
              <ModelErrorBoundary fallback={
                <div className="flex h-full items-center justify-center bg-white p-4">
                  <img
                    src={getImageUrl(images[current])}
                    alt="Product photo fallback"
                    className="h-full w-full object-contain"
                  />
                </div>
              }>
                <ModelViewer
                  productId={productId}
                  model3d={model3d}
                />
              </ModelErrorBoundary>
            </div>

          </div>
        </div>
      )}
    </section>
  );
}

export default ImageGallery;
