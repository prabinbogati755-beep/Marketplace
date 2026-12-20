
import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from "lucide-react";

import { useAuth } from "../hooks/useAuth";
import "./Landing.css";

function getRoleLandingPath(user, seller) {
  if (!user) return "/home";

  if (user.role === "admin") {
    return "/admin/dashboard";
  }

  if (user.role === "seller" || seller?.status === "approved") {
    return "/seller/products";
  }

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
      let loggedUser;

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
      setError(
        err.message || "Authentication failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="glass-card flex h-full w-full flex-col p-6 sm:p-9 xl:p-8 2xl:p-10">

      {/* BUYWISE BRAND - CENTERED */}
      <div className="flex justify-center pt-2">
        <span className="t-label">
          BuyWise
        </span>
      </div>

      {/* WELCOME SECTION */}
      <div className="mt-10 text-center">

        <h2
          className="
            text-[clamp(1.5rem,2vw,1.9rem)]
            font-light
            leading-tight
            tracking-tight
            text-[#111111]
          "
        >
          {isSignup
            ? "Create your account"
            : "Namaste, welcome back"}
        </h2>

        <p className="t-body mt-3">
          {isSignup
            ? "Join in a minute"
            : "Sign in to continue your shopping journey"}
        </p>

      </div>

      {/* FORM SECTION */}
      <div className="flex flex-1 flex-col justify-center py-6">

        <div className="mx-auto w-full max-w-[420px]">

          <form onSubmit={handleSubmit} className="space-y-5">

            {/* USERNAME */}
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

            {/* EMAIL */}
            <label className="auth-field">
              <Mail />

              <input
                type="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email address"
                autoComplete="email"
                required
              />
            </label>

            {/* PASSWORD */}
            <label className="auth-field">
              <Lock />

              <input
                type={showPassword ? "text" : "password"}
                name="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                autoComplete={
                  isSignup ? "new-password" : "current-password"
                }
                minLength={isSignup ? 8 : undefined}
                required
              />

              <button
                type="button"
                onClick={() =>
                  setShowPassword((prev) => !prev)
                }
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
                className="auth-eye"
              >
                {showPassword ? (
                  <EyeOff size={18} />
                ) : (
                  <Eye size={18} />
                )}
              </button>
            </label>

            {/* ERROR */}
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            {/* CENTERED OUTLINED LOGIN BUTTON */}
            <div className="flex justify-center pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="
                  btn-outline
                  inline-flex
                  min-w-[160px]
                  items-center
                  justify-center
                  px-8
                  py-3
                  disabled:cursor-not-allowed
                  disabled:opacity-60
                "
              >
                {submitting
                  ? "Please wait..."
                  : isSignup
                    ? "Create account"
                    : "Login"}
              </button>
            </div>

          </form>

          {/* CONTINUE AS GUEST */}
          <Link
            to="/home"
            className="
              t-small
              mt-6
              block
              text-center
              underline
              underline-offset-4
            "
          >
            Continue as guest
          </Link>

        </div>
      </div>

      {/* SIGNUP LINK */}
      <p className="t-small text-center">
        {isSignup
          ? "Already have an account? "
          : "Don't have an account? "}

        <button
          type="button"
          onClick={() =>
            switchTab(isSignup ? "login" : "signup")
          }
          className="text-ink underline"
        >
          {isSignup ? "Login" : "Sign up"}
        </button>
      </p>

    </div>
  );
}

export default function Landing() {
  const { user, seller, loading } = useAuth();
  const navigate = useNavigate();

  if (!loading && user) {
    return (
      <Navigate
        to={getRoleLandingPath(user, seller)}
        replace
      />
    );
  }

  return (
    <main className="landing-page relative isolate min-h-screen overflow-x-hidden">

      {/* BACKGROUND */}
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

            {/* BUYWISE */}
            <p className="t-label flex items-center gap-3">
              <span className="h-px w-10 bg-white/60" />
              BUYWISE
            </p>

            {/* HERO HEADING */}
            <h1 className="t-hero-landing mt-5 max-w-[600px]">
              Shop Smarter.
              <br />
              <span className="opacity-70">
                Live Better.
              </span>
            </h1>

            {/* DESCRIPTION */}
            <p className="hero-copy t-body mt-5 max-w-[34ch]">
              Discover premium products, unbeatable prices and a seamless
              shopping experience.
            </p>

            {/* BOTTOM LEFT BUTTONS */}
            <div className="hero-cta mt-auto flex flex-wrap gap-3 pb-2">

              <Link
                to="/home"
                className="btn-outline btn-outline-light"
              >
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
            onSuccess={(loggedUser) =>
              navigate(
                getRoleLandingPath(loggedUser, null),
                { replace: true }
              )
            }
          />
        </aside>

      </div>
    </main>
  );
}
