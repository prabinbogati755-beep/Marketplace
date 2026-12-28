import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import axios from "axios";
import { Link, useParams } from "react-router-dom";

import ImageGallery from "../components/product/ImageGallery";
import ProductInfo from "../components/product/ProductInfo";
import ProductAccordion from "../components/product/ProductAccordion";
import LocationCard from "../components/product/LocationCard";
import SimilarProducts from "../components/product/SimilarProducts";
import Reviews from "../components/product/Reviews";
import { loadSavedLocation } from "../lib/location";

function ProductDetails() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [location, setLocation] = useState(loadSavedLocation);

  useLayoutEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    const top = () => {
      window.scrollTo(0, 0);
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    };
    top();
    const timer = setTimeout(top, 0);
    return () => clearTimeout(timer);
  }, [id, product?.id]);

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
      <main className="flex min-h-screen items-center justify-center bg-page">
        <p className="t-small">Loading product...</p>
      </main>
    );
  }

  if (error || !product) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-page px-4">
        <div className="pdp-wrap text-center">
          <p className="t-body">{error || "Unable to load this product."}</p>
          <div className="mt-6 flex justify-center gap-3">
            <button type="button" onClick={loadProduct} className="btn-outline">
              Retry
            </button>
            <Link to="/home" className="btn">
              Back to Home
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-page py-8">
      <div className="pdp-wrap">
        <nav aria-label="Breadcrumb" className="t-small mb-6">
          <Link to="/home">Home</Link>
          {product.category && (
            <>
              {" / "}
              <Link
                to={`/products/${encodeURIComponent(
                  String(product.category).toLowerCase()
                )}`}
              >
                {product.category}
              </Link>
            </>
          )}
          {" / "}
          <span>{product.name}</span>
        </nav>

        <div className="pdp-grid">
          <div className="pdp-gal">
            <ImageGallery
              images={product.images}
              productId={product.id}
              model3d={product.model_3d}
              hotspots={product.model_hotspots}
              imageFolder={product.image_folder}
              categoryId={product.category_id}
            />
          </div>

          <div className="pdp-info">
            <ProductInfo product={product} location={location} />
          </div>

          <section className="pdp-acc">
            <ProductAccordion product={product} />
            <div className="mt-10">
              <Reviews product={product} />
            </div>
          </section>

          <section className="pdp-loc">
            <LocationCard location={location} onConfirm={setLocation} />
          </section>
        </div>

        <div className="mt-16">
          <SimilarProducts product={product} />
        </div>
      </div>
    </main>
  );
}

export default ProductDetails;
