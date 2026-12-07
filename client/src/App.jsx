import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";

import MainLayout from "./components/layout/MainLayout";

import Home from "./pages/Home";
import Products from "./pages/Products";
import ProductDetails from "./pages/ProductDetails";
import Landing from "./pages/Landing";
import SearchResults from "./pages/SearchResults";
import AuthPage from "./pages/AuthPage";
import CartPage from "./pages/CartPage";
import PaymentPage from "./pages/PaymentPage";

// After login/signup succeeds, send the user to the main website
function AuthRoute() {
  const navigate = useNavigate();
  return <AuthPage onSuccess={() => navigate("/home")} />;
}

function App() {
  return (
    <BrowserRouter>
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
    </BrowserRouter>
  );
}

export default App;