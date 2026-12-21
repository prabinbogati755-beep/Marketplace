import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { WishlistContext } from "./WishlistContextInstance";

const API = "/api/wishlist";

export function WishlistProvider({ children }) {
  const { token, user } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);

  const refresh = useCallback(async () => {
    if (!token || user?.role !== "customer") {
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
  }, [token, user?.role]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) refresh();
    });
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const has = (productId) => items.some((i) => i.id === productId);

  async function remove(productId) {
    if (user && user.role !== "customer") {
      toast("Wishlists are only available to customer accounts.", "warning");
      return;
    }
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
    if (user && user.role !== "customer") {
      toast("Wishlists are only available to customer accounts.", "warning");
      return;
    }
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
