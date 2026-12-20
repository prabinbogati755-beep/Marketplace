import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ArrowUpRight, Image as ImageIcon } from "lucide-react";

const productImages = import.meta.glob(
  "../../assets/products/**/*.{jpg,jpeg,png,webp}",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

const MAX_ITEMS = 2;

function getProductGroup(product) {
  const name = String(product.name || "").toLowerCase();

  if (/\b(iphone|galaxy|pixel)\b/.test(name)) {
    return "smartphones";
  }

  if (/\b(mouse|mice)\b/.test(name)) {
    return "gaming-mice";
  }

  if (/\b(controller|dualsense)\b/.test(name)) {
    return "controllers";
  }

  if (/\b(air jordan|air force|sneaker|shoes?)\b/.test(name)) {
    return "footwear";
  }

  return `category:${String(
    product.category || product.category_id || ""
  ).toLowerCase()}`;
}

function getProductImage(product) {
  if (!product.image || !product.image_folder || !product.category) {
    return null;
  }

  const path =
    `../../assets/products/${String(product.category).toLowerCase()}/` +
    `${product.image_folder}/${product.image}`;

  return productImages[path] || null;
}

function SimilarProductCard({ product }) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = getProductImage(product);

  const price = Number(product.price);
  const formattedPrice =
    Number.isFinite(price) && price > 0
      ? `Rs. ${price.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
      : null;

  return (
    <Link
      to={`/product/${product.id}`}
      className="group flex h-full min-w-0 items-center gap-2.5 rounded-lg border border-[#e2e8f0] bg-[#ffffff] p-2 transition-colors hover:border-[#ffa41c]"
    >
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#f1f3f5] p-1">
        {image && !imageFailed ? (
          <img
            src={image}
            alt={product.name}
            loading="lazy"
            onError={() => setImageFailed(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <ImageIcon
            aria-hidden="true"
            className="h-5 w-5 text-[#94a3b8]"
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="line-clamp-2 text-xs font-medium leading-4 text-[#0f172a] transition-colors group-hover:text-[#ffa41c] sm:text-sm sm:leading-5">
          {product.name}
        </h3>
        {formattedPrice && (
          <p className="mt-0.5 text-xs font-semibold text-slate-900">
            {formattedPrice}
          </p>
        )}
      </div>

      <ArrowUpRight
        size={14}
        aria-hidden="true"
        className="shrink-0 text-[#94a3b8] transition-colors group-hover:text-[#f89912]"
      />
    </Link>
  );
}

function SimilarProducts({ product }) {
  const [products, setProducts] = useState([]);

  useEffect(() => {
    let active = true;

    axios
      .get("/api/products")
      .then((response) => {
        if (active && Array.isArray(response.data)) {
          setProducts(response.data);
        }
      })
      .catch((error) => {
        console.error("Failed to load similar products:", error);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!product) return null;

  const currentId = String(product.id);
  const currentGroup = getProductGroup(product);

  const availableProducts = products.filter(
    (item) => String(item.id) !== currentId
  );

  const sameGroup = availableProducts.filter(
    (item) => getProductGroup(item) === currentGroup
  );

  const sameCategory = availableProducts.filter(
    (item) =>
      String(item.category || item.category_id || "").toLowerCase() ===
      String(product.category || product.category_id || "").toLowerCase()
  );

  // Prioritize the same product type, then fill from its category.
  const recommendations = [
    ...sameGroup,
    ...sameCategory.filter(
      (item) =>
        !sameGroup.some(
          (groupItem) => String(groupItem.id) === String(item.id)
        )
    ),
  ].slice(0, MAX_ITEMS);

  if (recommendations.length === 0) return null;

  return (
    <section className="rounded-xl border border-[#e2e8f0] bg-[#ffffff] shadow-sm px-5 py-5">
      <h2 className="mb-2 text-sm font-semibold text-[#0f172a]">
        You may also like
      </h2>

      <div className="grid grid-cols-1 gap-2.5 min-[520px]:grid-cols-2">
        {recommendations.map((item) => (
          <SimilarProductCard key={item.id} product={item} />
        ))}
      </div>
    </section>
  );
}

export default SimilarProducts;