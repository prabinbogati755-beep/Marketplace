import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { CartContext } from "./CartContextInstance";

const API = "/api/cart";

const EMPTY_CART = {
  items: [],
  total_items: 0,
  subtotal: 0,
  delivery_charge: 0,
  free_delivery_threshold: 0,
  total: 0,
  availability_ok: true,
};

function numberOrZero(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

function normalizeCart(cart) {
  return {
    items: Array.isArray(cart?.items) ? cart.items : [],
    total_items: numberOrZero(cart?.total_items),
    subtotal: numberOrZero(cart?.subtotal),
    delivery_charge: numberOrZero(cart?.delivery_charge),
    free_delivery_threshold: numberOrZero(cart?.free_delivery_threshold),
    total: numberOrZero(cart?.total),
    availability_ok: cart?.availability_ok !== false,
  };
}

export function CartProvider({ children }) {
  const { token, logout, user } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [error, setError] = useState("");

  const handleUnauthorized = useCallback(
    (status, message) => {
      if (
        status === 401 ||
        (status === 403 && message === "Your account is suspended. Contact support.")
      ) {
        logout();
        setCart(EMPTY_CART);
      }
    },
    [logout]
  );

  const request = useCallback(
    async (path = "", options = {}) => {
      if (!token) throw new Error("Please log in to use the cart.");

      const response = await fetch(`${API}${path}`, {
        ...options,
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          Authorization: `Bearer ${token}`,
          ...(options.headers || {}),
        },
      });
      const data = await response.json().catch(() => ({}));

      if (response.status === 401 || response.status === 403) {
        handleUnauthorized(response.status, data.message);
        throw new Error(data.message || "Your login has expired.");
      }
      if (!response.ok) {
        throw new Error(data.message || "Could not update the cart.");
      }
      return data;
    },
    [handleUnauthorized, token]
  );

  const refresh = useCallback(async () => {
    if (!token || user?.role !== "customer") {
      setCart(EMPTY_CART);
      setError("");
      return;
    }

    setCart(EMPTY_CART);
    setLoading(true);
    setError("");
    try {
      setCart(normalizeCart(await request()));
    } catch (err) {
      setError(err.message || "Could not load the cart.");
    } finally {
      setLoading(false);
    }
  }, [request, token, user?.role]);

  useEffect(() => {
    let cancelled = false;
    async function loadCart() {
      await Promise.resolve();
      if (!cancelled) await refresh();
    }
    loadCart();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  const refreshOrders = useCallback(async () => {
    if (!token || user?.role !== "customer") {
      setOrders([]);
      setOrdersLoading(false);
      return;
    }
    setOrdersLoading(true);
    try {
      const response = await fetch("/api/orders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => []);
      if (response.status === 401 || response.status === 403) {
        handleUnauthorized(response.status, data.message);
        setOrders([]);
      } else if (response.ok) {
        setOrders(Array.isArray(data) ? data : []);
      }
    } finally {
      setOrdersLoading(false);
    }
  }, [handleUnauthorized, token, user?.role]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) refreshOrders();
    });
    return () => {
      cancelled = true;
    };
  }, [refreshOrders]);

  async function addItem(productId, quantity = 1) {
    setError("");
    const data = await request("", {
      method: "POST",
      body: JSON.stringify({ product_id: productId, quantity }),
    });
    setCart(normalizeCart(data));
    return normalizeCart(data);
  }

  async function updateItem(productId, quantity) {
    setError("");
    const data = await request(`/${encodeURIComponent(productId)}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity }),
    });
    setCart(normalizeCart(data));
    return normalizeCart(data);
  }

  async function removeItem(productId) {
    setError("");
    const data = await request(`/${encodeURIComponent(productId)}`, {
      method: "DELETE",
    });
    setCart(normalizeCart(data));
    return normalizeCart(data);
  }

  async function clearCart() {
    setError("");
    const data = await request("", { method: "DELETE" });
    setCart(normalizeCart(data));
    return normalizeCart(data);
  }

  return (
    <CartContext.Provider
      value={{
        cart,
        orders,
        items: cart.items,
        loading,
        ordersLoading,
        error,
        refresh,
        refreshOrders,
        addItem,
        updateItem,
        removeItem,
        clearCart,
        pendingCount: cart.total_items,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
