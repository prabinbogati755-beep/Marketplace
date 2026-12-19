import { useEffect, useState } from "react";
import axios from "axios";
import { useParams } from "react-router-dom";

import ImageGallery from "../components/product/ImageGallery";
import ProductInfo from "../components/product/ProductInfo";
import SimilarProducts from "../components/product/SimilarProducts";
import Description from "../components/product/Description";
import Specifications from "../components/product/Specifications";
import Reviews from "../components/product/Reviews";

function ProductDetails() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (active) {
        setProduct(null);
        setError("");
      }
    });

    axios
      .get(`/api/products/${id}`)
      .then((res) => {
        if (active) setProduct(res.data);
      })
      .catch((err) => {
        console.error("Failed to load product:", err);
        if (active) setError("Unable to load this product.");
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EAEDED]">
        <p className="text-sm text-red-600">{error}</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EAEDED]">
        <p className="text-sm text-slate-600">Loading product...</p>
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#EAEDED] py-5 sm:py-7">
      <div className="mx-auto w-full max-w-[1440px] px-3 sm:px-5 lg:px-8">
        {/* Gallery on the left, product information on the right */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)] lg:gap-6">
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