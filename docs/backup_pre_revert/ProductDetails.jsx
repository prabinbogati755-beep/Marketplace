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
      <main className="min-h-screen bg-[#f7f8fa] py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="h-[460px] animate-pulse rounded-xl border border-[#e2e8f0] bg-white" />
            <div className="h-[460px] animate-pulse rounded-xl border border-[#e2e8f0] bg-white" />
          </div>
        </div>
      </main>
    );
  }

  if (error || !product) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#f7f8fa] px-4">
        <div className="w-full max-w-md rounded-xl border border-[#e2e8f0] bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-bold text-[#0f172a]">
            {error || "Product not found"}
          </h1>
          <p className="mt-2 text-sm text-[#475569]">
            The product may have been removed or is temporarily unavailable.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={loadProduct}
              className="rounded-lg border border-[#e2e8f0] bg-white px-4 py-2 text-sm font-semibold text-[#0f172a] hover:bg-[#f1f3f5]"
            >
              Retry
            </button>
            <Link
              to="/home"
              className="rounded-lg bg-[#0f172a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e293b]"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f7f8fa] py-6 sm:py-8">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Gallery on the left, product information on the right */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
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

            <div className="mt-5">
              <SimilarProducts product={product} />
            </div>
          </div>
        </div>

        {/* Full-width sections below the product area */}
        <div className="mt-8 space-y-6">
          <Description product={product} />
          <Specifications product={product} />
          <Reviews product={product} />
        </div>
      </div>
    </main>
  );
}

export default ProductDetails;
