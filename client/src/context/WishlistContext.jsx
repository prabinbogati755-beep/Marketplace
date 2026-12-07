import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { useToast } from "./ToastContext";

const API = "http://localhost:5000/api/wishlist";

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { token } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);

  const refresh = useCallback(async () => {
    if (!token) {
      setItems([]);
      return;
    }
    try {
      const res = await fetch(API, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setItems(await res.json());
    } catch {
      /* keep the old list if the request fails */
    }
  }, [token]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const has = (productId) => items.some((i) => i.id === productId);

  async function remove(productId) {
    // Remove from the screen straight away
    const previous = items;
    setItems((list) => list.filter((i) => i.id !== productId));
    try {
      const res = await fetch(`${API}/${productId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error();
      toast("Removed from your wishlist", "info");
    } catch {
      setItems(previous);
      toast("Could not remove it. Try again.", "error");
    }
  }

  async function toggle(productId) {
    if (has(productId)) {
      await remove(productId);
      return;
    }
    try {
      const res = await fetch(`${API}/${productId}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Could not save it.");
      await refresh();
      toast("Added to your wishlist", "success");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  return (
    <WishlistContext.Provider value={{ items, has, toggle, remove, refresh }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  return useContext(WishlistContext);
}