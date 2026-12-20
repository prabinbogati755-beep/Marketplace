import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Link, useParams } from "react-router-dom";

import ImageGallery from "../components/product/ImageGallery";
import ProductInfo from "../components/product/ProductInfo";
import SimilarProducts from "../components/product/SimilarProducts";
import Description from "../components/product/Description";
import Specifications from "../components/product/Specifications";
import Reviews from "../components/product/Reviews";

function ProductDetails() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProduct = useCallback(() => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setProduct(null);
      setError("Invalid product ID.");
      setLoading(false);
      return () => {};
    }

    let active = true;
    setLoading(true);
    setError("");
    setProduct(null);

    axios
      .get(`/api/products/${numericId}`)
      .then((res) => {
        if (active) {
          if (!res.data || !res.data.id) {
            setError("Product not found.");
          } else {
            setProduct(res.data);
          }
        }
      })
      .catch((err) => {
        console.error("Failed to load product:", err);
        if (active) {
          setError(
            err.response?.data?.message || "Unable to load this product."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    let cleanup = () => {};
    Promise.resolve().then(() => {
      cleanup = loadProduct();
    });
    return () => cleanup();
  }, [loadProduct]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page">
        <p className="t-small">Loading product...</p>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-base font-semibold text-red-600">
            {error || "Unable to load this product."}
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={loadProduct}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Retry
            </button>
            <Link
              to="/home"
              className="rounded-lg bg-[#0f172a] px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-page py-5 sm:py-7">
      <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-5 lg:px-8">
        {/* Gallery on the left (~46%), product info + map on the right (~54%) */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,0.46fr)_minmax(0,0.54fr)] lg:gap-6">
          <div className="min-w-0">
            <ImageGallery
              images={product.images}
              productId={product.id}
              model3d={product.model_3d}
              imageFolder={product.image_folder}
              categoryId={product.category_id}
            />
          </div>

          <div className="min-w-0">
            <ProductInfo product={product} />

            {/* Separate card in the free space under the product info */}
            <div className="mt-5">
              <SimilarProducts product={product} />
            </div>
          </div>
        </div>

        {/* Full-width sections below the product area */}
        <div className="mt-7 space-y-6 sm:mt-9">
          <Description product={product} />
          <Specifications product={product} />
          <Reviews product={product} />
        </div>
      </div>
    </main>
  );
}

export default ProductDetails;
