import { useEffect, useState } from "react";
import axios from "axios";
import { ProductCard } from "../common/ProductCard";

const MAX_ITEMS = 4;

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
    <section>
      <h2 className="t-h2 mb-6">You might also like</h2>
      <div className="pdp-related">
        {recommendations.map((item) => (
          <ProductCard key={item.id} product={item} />
        ))}
      </div>
    </section>
  );
}

export default SimilarProducts;
