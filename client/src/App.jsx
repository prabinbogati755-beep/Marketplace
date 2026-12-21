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
import AccountPage from "./pages/AccountPage";
import SellerPortal from "./pages/SellerPortal";
import AdminPortal from "./pages/AdminPortal";
import AuthModal from "./components/AuthModal";

function getRoleLandingPath(user, seller) {
  if (!user) return "/home";
  if (user.role === "admin") return "/admin/dashboard";
  if (user.role === "seller" || seller?.status === "approved") return "/seller/products";
  return "/home";
}

function AuthRoute() {
  const navigate = useNavigate();
  const { user, seller, loading } = useAuth();

  if (!loading && user) {
    return <Navigate to={getRoleLandingPath(user, seller)} replace />;
  }

  return (
    <AuthPage
      onSuccess={(loggedUser) => {
        navigate(getRoleLandingPath(loggedUser, null), { replace: true });
      }}
    />
  );
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user, seller, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-slate-500">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (allowedRoles && allowedRoles.length > 0) {
    const hasSellerAccess = allowedRoles.includes("seller") && (user.role === "seller" || seller?.status === "approved");
    const hasRole = allowedRoles.includes(user.role) || hasSellerAccess;
    if (!hasRole) {
      return <Navigate to={getRoleLandingPath(user, seller)} replace />;
    }
  }

  return children;
}

function App() {
  return (
    <BrowserRouter>
      <>
        <Routes>
        {/* Landing Page */}
        <Route path="/" element={<Landing />} />

        {/* Login / Signup */}
        <Route path="/auth" element={<AuthRoute />} />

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
              <CartPage />
            </MainLayout>
          }
        />

        <Route
          path="/checkout"
          element={
            <MainLayout>
              <PaymentPage />
            </MainLayout>
          }
        />

        <Route
          path="/orders/:id"
          element={
            <MainLayout>
              <OrderDetailPage />
            </MainLayout>
          }
        />

        <Route
          path="/account"
          element={
            <ProtectedRoute>
              <MainLayout>
                <AccountPage />
              </MainLayout>
            </ProtectedRoute>
          }
        />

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
              <PaymentPage />
            </MainLayout>
          }
        />
        </Routes>
        <AuthModal />
      </>
    </BrowserRouter>
  );
}

export default App;
