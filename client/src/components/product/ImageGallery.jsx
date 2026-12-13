
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import ModelViewer from "../3D/ModelViewer";

// Register product images with Vite so they are included
// in the production build.
const productImageFiles = import.meta.glob(
  "../../assets/products/**/*.{png,jpg,jpeg,webp,avif}",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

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

  // Find the correct image included in the production build.
  const getImageUrl = (image) => {
    const imagePath =
      `../../assets/products/${categoryFolder}/${imageFolder}/${image.image_url}`;

    return productImageFiles[imagePath] || "";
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
  }, [images?.length]);

  useEffect(() => {
    setCurrent(0);
  }, [productId]);

  if (!images || images.length === 0) {
    return null;
  }

  return (
    <>
      <div className="bg-white rounded-xl shadow-lg p-4">

        {/* Main Image */}
        <div className="relative bg-white border rounded-xl h-[450px] flex items-center justify-center overflow-hidden">

          <img
            src={getImageUrl(images[current])}
            alt="Product"
            className="w-full h-full object-contain scale-[1.65] transition-transform duration-300"
          />

          <button
            onClick={prev}
            className="absolute left-3 top-1/2 -translate-y-1/2 bg-yellow-400 hover:bg-yellow-500 rounded-full p-3 shadow-lg transition"
          >
            <ChevronLeft size={24} />
          </button>

          <button
            onClick={next}
            className="absolute right-3 top-1/2 -translate-y-1/2 bg-yellow-400 hover:bg-yellow-500 rounded-full p-3 shadow-lg transition"
          >
            <ChevronRight size={24} />
          </button>
        </div>

        {/* Dots */}
        <div className="flex justify-center gap-2 mt-4">
          {images.map((_, index) => (
            <button
              key={index}
              onClick={() => setCurrent(index)}
              className={`w-3 h-3 rounded-full transition ${
                current === index
                  ? "bg-yellow-400"
                  : "bg-gray-300"
              }`}
            />
          ))}
        </div>

        {/* Thumbnails */}
        <div className="flex justify-center gap-2 mt-4 flex-wrap">
          {images.map((image, index) => (
            <img
              key={index}
              src={getImageUrl(image)}
              alt="Product thumbnail"
              onClick={() => setCurrent(index)}
              className={`w-12 h-12 object-cover rounded-md border-2 cursor-pointer p-1 bg-white hover:scale-110 transition ${
                current === index
                  ? "border-yellow-400"
                  : "border-gray-200"
              }`}
            />
          ))}
        </div>

        {/* View in 3D */}
        <button
          onClick={() => setShow3D(true)}
          className="mt-5 w-full bg-yellow-400 hover:bg-yellow-500 py-3 rounded-lg font-semibold transition"
        >
          View in 3D
        </button>
      </div>

      {/* 3D Popup */}
      {show3D && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">

          <div className="bg-white rounded-2xl w-[700px] h-[520px] shadow-2xl relative">

            <button
              onClick={() => setShow3D(false)}
              className="absolute top-2 right-4 text-3xl font-bold hover:text-red-500 z-20"
            >
              ×
            </button>

            <div className="relative w-full h-full rounded-2xl overflow-hidden">
              <ModelViewer
                productId={productId}
                model3d={model3d}
              />
            </div>

          </div>
        </div>
      )}
    </>
  );
}

export default ImageGallery;
