import { useContext } from "react";
import { CartContext } from "../context/CartContextInstance";

export function useCart() {
  return useContext(CartContext);
}
