import { Link, Navigate, useNavigate } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import AuthCard from "../components/AuthCard";
import "./Landing.css";

function getRoleLandingPath(user, seller) {
  if (!user) return "/home";
  if (user.role === "admin") return "/admin/dashboard";
  if (user.role === "seller" || seller?.status === "approved") {
    return "/seller/products";
  }
  return "/home";
}

export default function Landing() {
  const { user, seller, loading } = useAuth();
  const navigate = useNavigate();

  if (!loading && user) {
    return <Navigate to={getRoleLandingPath(user, seller)} replace />;
  }

  return (
    <main className="landing-page relative isolate min-h-screen overflow-x-hidden">
      {/* BACKGROUND */}
      <picture className="fixed inset-0 z-0 block">
        <source srcSet="/assets/landing/landing-bg.webp" type="image/webp" />
        <img
          src="/assets/landing/landing-bg.jpg"
          alt=""
          aria-hidden="true"
          decoding="async"
          className="h-full w-full object-cover object-[62%_35%]"
        />
      </picture>

      <div className="landing-scrim pointer-events-none fixed inset-0 z-0" />

      {/* MAIN LAYOUT */}
      <div
        className="
          relative z-10 mx-auto grid min-h-screen w-full
          max-w-[1600px] gap-6 p-4 sm:p-6
          xl:grid-cols-[minmax(0,1fr)_400px]
          xl:items-start
          2xl:grid-cols-[minmax(0,1fr)_420px]
        "
      >
        {/* LEFT SIDE */}
        <div
          className="
            order-1 flex min-w-0 flex-col
            min-h-[calc(100dvh-2rem)]
            sm:min-h-[calc(100dvh-3rem)]
            xl:col-start-1 xl:row-start-1
          "
        >
          <section className="on-photo flex flex-1 flex-col pt-2 sm:pt-4">
            <p className="t-label flex items-center gap-3">
              <span className="h-px w-10 bg-white/60" />
              BUYWISE
            </p>

            <h1 className="t-hero-landing mt-5 max-w-[600px]">
              Shop Smarter.
              <br />
              <span className="opacity-70">Live Better.</span>
            </h1>

            <p className="hero-copy t-body mt-5 max-w-[34ch]">
              Discover premium products, unbeatable prices and a seamless
              shopping experience.
            </p>

            <div className="hero-cta mt-auto flex flex-wrap gap-3 pb-2">
              <Link to="/home" className="btn-outline btn-outline-light">
                Shop Now
              </Link>
              <Link
                to="/products/phones"
                className="btn-outline btn-outline-light"
              >
                Explore Deals
              </Link>
            </div>
          </section>
        </div>

        {/* RIGHT SIDE - LOGIN CARD */}
        <aside
          className="
            order-2 flex min-h-[520px]
            xl:col-start-2 xl:row-start-1
            xl:h-[calc(100dvh-3rem)]
            xl:min-h-0
          "
        >
          <AuthCard
            variant="landing"
            onSuccess={(loggedUser) =>
              navigate(getRoleLandingPath(loggedUser, null), { replace: true })
            }
          />
        </aside>
      </div>
    </main>
  );
}
