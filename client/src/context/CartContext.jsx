import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";

const API = "http://localhost:5000/api/orders";

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { token } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!token) {
      setOrders([]);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(API, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setOrders(await res.json());
    } catch {
      /* keep the old list if the request fails */
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // action is "checkout" or "cancel"
  async function updateOrder(id, action) {
    const res = await fetch(`${API}/${id}/${action}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Something went wrong.");
    await refresh();
    return data;
  }

  const pendingCount = orders.filter((o) => o.status === "pending").length;

  return (
    <CartContext.Provider
      value={{ orders, loading, pendingCount, refresh, updateOrder }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  return useContext(CartContext);
}