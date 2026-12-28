import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";

import MainLayout from "./components/layout/MainLayout";
import { useAuth } from "./hooks/useAuth";

import Home from "./pages/Home";
import Products from "./pages/Products";
import ProductDetails from "./pages/ProductDetails";
import Landing from "./pages/Landing";
import SearchResults from "./pages/SearchResults";
import AuthPage from "./pages/AuthPage";
import CartPage from "./pages/CartPage";
import PaymentPage from "./pages/PaymentPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import SellerPortal from "./pages/SellerPortal";
import AdminPortal from "./pages/AdminPortal";
import AuthModal from "./components/AuthModal";
import ProfileModal from "./components/ProfileModal";
import SetPasswordPage from "./pages/SetPasswordPage";
import { useCustomerActionBlocker } from "./hooks/useCustomerActionBlocker";
import { useToast } from "./hooks/useToast";

function getRoleLandingPath(user) {
  if (!user) return "/home";
  if (user.role === "admin") return "/admin/dashboard";
  if (user.role === "seller") return "/seller/products";
  return "/home";
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

function AuthRoute() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();

  if (!loading && user) {
    return <Navigate to={getRoleLandingPath(user)} replace />;
  }

  return (
    <AuthPage
      onSuccess={(loggedUser) => {
        navigate(getRoleLandingPath(loggedUser), { replace: true });
      }}
    />
  );
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const hasSellerAccess = allowedRoles.includes("seller") && user.role === "seller";
    const hasRole = allowedRoles.includes(user.role) || hasSellerAccess;
    if (!hasRole) {
      return <Navigate to={getRoleLandingPath(user)} replace />;
    }
  }

  return children;
}

function CustomerOnlyRoute({ children }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const blockCustomerAction = useCustomerActionBlocker();
  const isNonCustomer = Boolean(user && user.role !== "customer");

  useEffect(() => {
    if (!loading && isNonCustomer) {
      blockCustomerAction(
        "Orders and checkout are only available to customer accounts."
      );
      navigate("/home", { replace: true });
    }
  }, [blockCustomerAction, isNonCustomer, loading, navigate]);

  if (loading || isNonCustomer) return null;
  return children;
}

function AccountRedirect() {
  const { user, loading, openProfile } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (user) openProfile();
    navigate("/", { replace: true });
  }, [loading, user, openProfile, navigate]);

  return null;
}

function AccountStatusWarning() {
  const { user, logout } = useAuth();
  const showToast = useToast();
  const [dismissedKey, setDismissedKey] = useState("");
  const statusKey = `${user?.id || ""}:${user?.status_reason || ""}`;

  if (user?.status !== "suspended" || dismissedKey === statusKey) return null;

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-3 sm:p-6">
      <section
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="account-status-title"
        className="seller-add-modal relative max-h-[92vh] w-full max-w-[620px] overflow-y-auto rounded-[36px] bg-[#f7f5ee] px-5 py-7 shadow-2xl sm:px-10 sm:py-9"
      >
        <div className="relative text-center">
          <h2 id="account-status-title" className="text-[clamp(1.75rem,4vw,2.25rem)] font-light tracking-tight text-slate-900">
            Account suspended
          </h2>
          <button
            type="button"
            onClick={() => setDismissedKey(statusKey)}
            aria-label="Close account warning"
            className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5"
          >
            <X size={18} />
          </button>
        </div>
        <p className="mt-5 text-sm leading-6 text-slate-700">
          This account has been suspended and marketplace actions are unavailable.
        </p>
        {user.status_reason && (
          <div className="mt-4 border-t border-slate-300 pt-3 text-sm text-slate-700">
            <span className="font-semibold">Reason: </span>{user.status_reason}
          </div>
        )}
        <p className="mt-4 text-sm text-slate-600">
          Contact <a className="font-medium text-[#232F3E] underline" href="mailto:admins@gmail.com">admins@gmail.com</a> for help.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
          <button
            type="button"
            onClick={() => setDismissedKey(statusKey)}
            className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 sm:flex-1"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              logout();
              showToast("You have been logged out.", "success");
            }}
            className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 sm:flex-1"
          >
            Log out
          </button>
        </div>
      </section>
    </div>
  );
}

function NotificationWatcher() {
  const { token } = useAuth();
  const showToast = useToast();
  const seenIds = useRef(new Set());

  useEffect(() => {
    seenIds.current.clear();
    if (!token) return undefined;
    let active = true;
    let initialized = false;

    async function checkNotifications() {
      try {
        const response = await fetch("/api/notifications", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json().catch(() => []);
        if (!response.ok) throw new Error(data.message || "Could not load notifications.");
        if (!active || !Array.isArray(data)) return;
        if (!initialized) {
          data.forEach((item) => seenIds.current.add(item.id));
          initialized = true;
          return;
        }
        data.forEach((item) => {
          if (seenIds.current.has(item.id)) return;
          seenIds.current.add(item.id);
          if (!item.is_read) showToast(item.title || item.message, "info");
        });
      } catch (error) {
        if (active) console.error("Notification refresh failed:", error);
      }
    }

    checkNotifications();
    const interval = window.setInterval(checkNotifications, 15_000);
    window.addEventListener("focus", checkNotifications);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", checkNotifications);
    };
  }, [showToast, token]);

  return null;
}

function App() {
  const { profileOpen } = useAuth();

  return (
    <BrowserRouter>
      <>
        <ScrollToTop />
        <NotificationWatcher />
        <AccountStatusWarning />
        <Routes>
        {/* Landing Page */}
        <Route path="/" element={<Landing />} />

        {/* Login / Signup */}
        <Route path="/auth" element={<AuthRoute />} />
        <Route path="/set-password" element={<SetPasswordPage />} />

        {/* Main Website */}
        <Route
          path="/home"
          element={
            <MainLayout>
              <Home />
            </MainLayout>
          }
        />

        <Route
          path="/products/:category"
          element={
            <MainLayout>
              <Products />
            </MainLayout>
          }
        />

        <Route
          path="/product/:id"
          element={
            <MainLayout>
              <ProductDetails />
            </MainLayout>
          }
        />

        {/* Search Results */}
        <Route
          path="/search"
          element={
            <MainLayout>
              <SearchResults />
            </MainLayout>
          }
        />

        {/* Cart and My Orders */}
        <Route
          path="/cart"
          element={
            <MainLayout>
              <CustomerOnlyRoute>
                <CartPage />
              </CustomerOnlyRoute>
            </MainLayout>
          }
        />

        <Route
          path="/checkout"
          element={
            <MainLayout>
              <CustomerOnlyRoute>
                <PaymentPage />
              </CustomerOnlyRoute>
            </MainLayout>
          }
        />

        <Route
          path="/orders/:id"
          element={
            <MainLayout>
              <CustomerOnlyRoute>
                <OrderDetailPage />
              </CustomerOnlyRoute>
            </MainLayout>
          }
        />

        <Route path="/account" element={<AccountRedirect />} />

        <Route
          path="/seller"
          element={<Navigate to="/seller/products" replace />}
        />

        <Route
          path="/seller/products"
          element={
            <ProtectedRoute allowedRoles={["seller"]}>
              <MainLayout>
                <SellerPortal />
              </MainLayout>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin"
          element={<Navigate to="/admin/dashboard" replace />}
        />

        <Route
          path="/admin/dashboard"
          element={
            <ProtectedRoute allowedRoles={["admin"]}>
              <MainLayout>
                <AdminPortal />
              </MainLayout>
            </ProtectedRoute>
          }
        />

        {/* Payment: choose cash on delivery or pay online */}
        <Route
          path="/pay/:orderId"
          element={
            <MainLayout>
              <CustomerOnlyRoute>
                <PaymentPage />
              </CustomerOnlyRoute>
            </MainLayout>
          }
        />
        </Routes>
        <AuthModal />
        {profileOpen && <ProfileModal />}
      </>
    </BrowserRouter>
  );
}

export default App;
