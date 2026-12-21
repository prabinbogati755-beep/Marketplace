import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from "react-router-dom";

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

function getRoleLandingPath(user) {
  if (!user) return "/home";
  if (user.role === "admin") return "/admin/dashboard";
  if (user.role === "seller") return "/seller/products";
  return "/home";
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

function App() {
  const { profileOpen } = useAuth();

  return (
    <BrowserRouter>
      <>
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
