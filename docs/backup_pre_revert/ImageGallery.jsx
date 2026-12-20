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
    <section className="rounded-xl border border-[#e2e8f0] bg-[#ffffff] shadow-sm">
      <div className="p-4">

        {/* Main Image */}
        <div className="relative flex h-[430px] items-center justify-center overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#ffffff] p-4">

          {getImageUrl(images[current]) ? (
            <img
              src={getImageUrl(images[current])}
              alt="Product"
              className="w-full h-full object-contain"
            />
          ) : (
            <div className="text-sm text-[#94a3b8]">Image unavailable</div>
          )}

          <button
            onClick={prev}
            className="absolute left-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-[#ffffff] border border-[#e2e8f0] shadow-sm text-[#0f172a] hover:bg-[#f1f3f5] transition-colors"
          >
            <ChevronLeft size={20} />
          </button>

          <button
            onClick={next}
            className="absolute right-3 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-[#ffffff] border border-[#e2e8f0] shadow-sm text-[#0f172a] hover:bg-[#f1f3f5] transition-colors"
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Dots */}
        <div className="flex justify-center gap-2 mt-4">
          {images.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrent(index)}
              className={`w-2.5 h-2.5 rounded-full transition ${
                current === index
                  ? "bg-[#ffa41c]"
                  : "bg-[#e2e8f0]"
              }`}
            />
          ))}
        </div>

        {/* Thumbnails */}
        <div className="flex justify-center gap-2 mt-4 flex-wrap">
          {images.map((image, index) => {
            const url = getImageUrl(image);
            return url ? (
              <img
                key={index}
                src={url}
                alt="Product thumbnail"
                onClick={() => setCurrent(index)}
                className={`h-12 w-12 cursor-pointer rounded-md border-2 bg-white object-contain p-1 transition ${
                  current === index
                    ? "border-[#ffa41c]"
                    : "border-[#e2e8f0]"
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
