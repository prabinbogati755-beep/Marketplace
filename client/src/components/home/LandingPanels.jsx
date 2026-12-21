
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail, User } from "lucide-react";

import { useAuth } from "../hooks/useAuth";
import PromoPanels from "../components/home/PromoPanels";
import "./Landing.css";

function getRoleLandingPath(user) {
  if (!user) return "/home";
  if (user.role === "admin") return "/admin/dashboard";
  if (user.role === "seller") return "/seller/products";
  return "/home";
}

function AuthCard({ onSuccess }) {
  const { login, signup } = useAuth();
  const [tab, setTab] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isSignup = tab === "signup";

  function switchTab(next) {
    setTab(next);
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();

    if (!trimmedEmail || !password) {
      setError("Please enter your email and password.");
      return;
    }

    if (isSignup) {
      const cleanUser = username.trim().toLowerCase();

      if (!/^[a-z0-9_]{3,20}$/.test(cleanUser)) {
        setError(
          "Username must be 3-20 characters: letters, numbers or underscore."
        );
        return;
      }

      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
    }

    setSubmitting(true);

    try {
      let loggedUser = null;

      if (isSignup) {
        const cleanUser = username.trim().toLowerCase();
        loggedUser = await signup(
          cleanUser,
          cleanUser,
          trimmedEmail,
          password
        );
      } else {
        loggedUser = await login(trimmedEmail, password);
      }

      if (onSuccess) onSuccess(loggedUser);
    } catch (err) {
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="glass-card flex h-full w-full flex-col p-6 sm:p-9 xl:p-8 2xl:p-10">
      {/* Top row: Brand + Tabs */}
      <div className="flex items-center justify-between gap-4">
        <span className="t-label">BuyWise</span>

        <div
          role="tablist"
          aria-label="Account access"
          className="flex shrink-0 gap-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isSignup}
            onClick={() => switchTab("login")}
            className="auth-tab"
          >
            Login
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isSignup}
            onClick={() => switchTab("signup")}
            className="auth-tab"
          >
            Sign up
          </button>
        </div>
      </div>

      {/* Middle form */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto py-6">
        <div className="my-auto">
          <h2 className="t-h2 auth-title">
            {isSignup ? "Create your account" : "Welcome back"}
          </h2>

          <p className="t-body mt-2">
            {isSignup
              ? "Join in a minute"
              : "Sign in to continue your shopping journey"}
          </p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            {isSignup && (
              <label className="auth-field">
                <User />
                <input
                  type="text"
                  name="username"
                  value={username}
                  onChange={(e) =>
                    setUsername(
                      e.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9_]/g, "")
                    )
                  }
                  placeholder="Username"
                  autoComplete="username"
                  maxLength={20}
                  required
                />
              </label>
            )}

            <label className="auth-field">
              <Mail />
              <input
                type={isSignup ? "email" : "text"}
                name={isSignup ? "email" : "identifier"}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                autoComplete={isSignup ? "email" : "username"}
                required
              />
            </label>

            <label className="auth-field">
              <Lock />
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete={isSignup ? "new-password" : "current-password"}
                minLength={isSignup ? 8 : undefined}
                required
              />

              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                className="auth-eye"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </label>

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" disabled={submitting} className="btn w-full">
              {submitting
                ? "Please wait..."
                : isSignup
                  ? "Create account"
                  : "Sign in"}
            </button>
          </form>

          <Link
            to="/home"
            className="t-small mt-5 block text-center underline underline-offset-4"
          >
            Continue as guest
          </Link>
        </div>
      </div>

      {/* Bottom switch link */}
      <p className="t-small text-center">
        {isSignup ? "Already have an account? " : "Don't have an account? "}

        <button
          type="button"
          onClick={() => switchTab(isSignup ? "login" : "signup")}
          className="text-ink underline"
        >
          {isSignup ? "Login" : "Sign up"}
        </button>
      </p>
    </div>
  );
}

export default function Landing() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();

  if (!loading && user) {
    return <Navigate to={getRoleLandingPath(user)} replace />;
  }

  return (
    <main className="landing-page relative isolate min-h-screen overflow-x-hidden">
      {/* Background */}
      <picture className="fixed inset-0 z-0 block">
        <source
          srcSet="/assets/landing/landing-bg.webp"
          type="image/webp"
        />

        <img
          src="/assets/landing/landing-bg.jpg"
          alt=""
          aria-hidden="true"
          decoding="async"
          className="h-full w-full object-cover object-[62%_35%]"
        />
      </picture>

      <div className="landing-scrim pointer-events-none fixed inset-0 z-0" />

      {/* Main layout */}
      <div
        className="
          relative z-10 mx-auto grid min-h-screen w-full max-w-[1600px]
          gap-6 p-4 sm:p-6
          xl:grid-cols-[minmax(0,1fr)_400px]
          xl:grid-rows-[auto_auto]
          2xl:grid-cols-[minmax(0,1fr)_420px]
        "
      >
        {/* HERO */}
        <section className="on-photo order-1 self-start pt-2 sm:pt-4 xl:col-start-1 xl:row-start-1">
          {/* Top row */}
          <div className="flex flex-wrap items-center justify-between gap-4 xl:max-w-[640px]">
            <p className="t-label flex items-center gap-3">
              <span className="h-px w-10 bg-white/60" />
              MARKETPLACE
            </p>

            <div className="hero-cta flex flex-wrap gap-3">
              <Link to="/home" className="btn btn-light gap-2">
                <span>Shop Now</span>
                <ArrowRight size={16} />
              </Link>

              <Link
                to="/products/phones"
                className="btn-outline btn-outline-light"
              >
                Explore Deals
              </Link>
            </div>
          </div>

          {/* Heading */}
          <h1 className="t-hero-landing mt-5 max-w-[600px]">
            Shop Smarter.
            <br />
            <span className="opacity-70">Live Better.</span>
          </h1>

          <p className="hero-copy t-body mt-5 max-w-[34ch]">
            Discover premium products, unbeatable prices and a seamless
            shopping experience.
          </p>
        </section>

        {/* AUTH CARD */}
        <aside className="order-2 flex min-h-[520px] xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:min-h-0">
          <AuthCard
            onSuccess={(loggedUser) =>
              navigate(getRoleLandingPath(loggedUser, null), {
                replace: true,
              })
            }
          />
        </aside>

        {/* PHONES + FASHION PANELS */}
        <section
          className="
            order-3 grid gap-6 sm:grid-cols-2
            xl:col-start-1 xl:row-start-2 xl:mt-20
          "
        >
          <PromoPanels />
        </section>
      </div>
    </main>
  );
}
