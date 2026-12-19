import { useContext } from "react";
import { WishlistContext } from "../context/WishlistContextInstance";

export function useWishlist() {
  return useContext(WishlistContext);
}
