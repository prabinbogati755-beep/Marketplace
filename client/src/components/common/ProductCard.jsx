import { Heart, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useWishlist } from "../../hooks/useWishlist";
import { useCart } from "../../hooks/useCart";
import { useToast } from "../../hooks/useToast";
import { useAuth } from "../../hooks/useAuth";
import { useCustomerActionBlocker } from "../../hooks/useCustomerActionBlocker";
import { resolveProductImage } from "../../lib/productImage";
import ProductTrustBadge from "./ProductTrustBadge";

export function ProductCard({ product, onAddToCart, onClick }) {
  const navigate = useNavigate();
  const { has: inWishlist, toggle: toggleWishlist } = useWishlist();
  const { addItem } = useCart();
  const toast = useToast();
  const { requireAuth } = useAuth();
  const blockCustomerAction = useCustomerActionBlocker();
  const liked = inWishlist(product.id);

  const imageUrl = resolveProductImage(product, product.category);

  const handleCardClick = () => {
    if (onClick) {
      onClick(product);
      return;
    }
    if (product?.id) {
      navigate(`/product/${product.id}`);
    }
  };

  const handleAddToCart = (event) => {
    event.stopPropagation();
    if (
      blockCustomerAction(
        "Cart and checkout are only available to customer accounts."
      )
    ) {
      return;
    }
    requireAuth(() => {
      addItem(product.id, 1);
      toast(`${product.name} added to cart.`, "success");
      if (onAddToCart) onAddToCart(product);
    });
  };

  const handleWishlist = (event) => {
    event.stopPropagation();
    if (
      blockCustomerAction(
        "Wishlists are only available to customer accounts."
      )
    ) {
      return;
    }
    requireAuth(() => toggleWishlist(product.id));
  };

  return (
    <article
      onClick={handleCardClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleCardClick();
        }
      }}
      role="button"
      tabIndex={0}
      className="group relative flex h-full cursor-pointer flex-col overflow-hidden rounded-[24px] border border-line bg-surface transition-all duration-200 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#111111]"
    >
      <div className="relative flex h-60 items-center justify-center overflow-hidden bg-surface p-4">
        <ProductTrustBadge
          product={product}
          className="absolute left-3 top-3 z-10 shadow-sm"
        />
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-contain mix-blend-multiply transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center t-small">
            No image
          </div>
        )}

        <button
          type="button"
          onClick={handleWishlist}
          aria-label={liked ? "Remove from wishlist" : "Add to wishlist"}
          aria-pressed={liked}
          className={`absolute right-3 top-3 flex h-[34px] w-[34px] items-center justify-center rounded-full text-white transition ${
            liked
              ? "bg-[#F46262]"
              : "bg-[rgba(120,120,120,0.55)] hover:bg-[rgba(90,90,90,0.75)]"
          }`}
        >
          <Heart size={16} fill={liked ? "currentColor" : "none"} />
        </button>
      </div>

      <div className="flex flex-1 flex-col bg-page p-4">
        {(product.brand || product.category) && (
          <span className="t-small mb-1 uppercase tracking-wider">
            {product.brand || product.category}
          </span>
        )}

        <h3 className="t-product mb-2 line-clamp-2 group-hover:underline">
          {product.name}
        </h3>

        <div className="mt-auto pt-1">
          <span className="t-num">
            Rs.{" "}
            {Number(product.price || 0).toLocaleString("en-US", {
              maximumFractionDigits: 2,
            })}
          </span>
        </div>
      </div>

      <div className="bg-page px-4 pb-4">
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={product.stock !== undefined && Number(product.stock) <= 0}
          className="btn-outline btn-sm w-full"
        >
          <Plus size={14} className="mr-1" />{" "}
          {product.stock !== undefined && Number(product.stock) <= 0
            ? "Out of stock"
            : "Add to cart"}
        </button>
      </div>
    </article>
  );
}

export default ProductCard;
