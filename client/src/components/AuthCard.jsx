import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";

import { useAuth } from "../hooks/useAuth";

function getRoleLandingPath(user, seller) {
  if (!user) return "/home";
  if (user.role === "admin") return "/admin/dashboard";
  if (user.role === "seller" || seller?.status === "approved") {
    return "/seller/products";
  }
  return "/home";
}

export default function AuthCard({
  variant = "landing",
  initialTab = "login",
  onSuccess,
  notice = "",
}) {
  const { login, signup, sendOtp, verifyOtp } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState(initialTab);
  const [method, setMethod] = useState("email"); // "email" | "phone"
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isSignup = tab === "signup";
  const isPhone = method === "phone";

  function switchTab(next) {
    setTab(next);
    setOtpSent(false);
    setCode("");
    setError("");
  }

  function switchMethod(next) {
    setMethod(next);
    setOtpSent(false);
    setCode("");
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();

    if (isSignup) {
      const cleanUser = username.trim().toLowerCase();
      if (!/^[a-z0-9_]{3,20}$/.test(cleanUser)) {
        setError(
          "Username must be 3-20 characters: letters, numbers or underscore."
        );
        return;
      }
    }

    if (!isPhone) {
      if (!trimmedEmail || !password) {
        setError("Please enter your email and password.");
        return;
      }
      if (isSignup && password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
    } else if (!phone.trim()) {
      setError("Please enter your mobile number.");
      return;
    }

    setSubmitting(true);
    try {
      let loggedUser = null;
      const cleanUser = username.trim().toLowerCase();

      if (!isPhone) {
        if (isSignup) {
          loggedUser = await signup(cleanUser, cleanUser, trimmedEmail, password);
        } else {
          loggedUser = await login(trimmedEmail, password);
        }
      } else if (!otpSent) {
        await sendOtp(phone.trim(), isSignup ? cleanUser : undefined);
        setOtpSent(true);
        setSubmitting(false);
        return;
      } else {
        if (!code.trim()) {
          setError("Please enter the 6-digit verification code.");
          setSubmitting(false);
          return;
        }
        loggedUser = await verifyOtp(
          phone.trim(),
          code.trim(),
          isSignup ? cleanUser : undefined,
          isSignup ? cleanUser : undefined
        );
      }

      if (onSuccess) {
        onSuccess(loggedUser);
      } else {
        navigate(getRoleLandingPath(loggedUser, null), { replace: true });
      }
    } catch (err) {
      setError(err.message || "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const buttonText = submitting
    ? "Please wait..."
    : isPhone
      ? otpSent
        ? "Verify & continue"
        : "Send code"
      : isSignup
        ? "Create account"
        : "Login";

  const wrapperClass =
    variant === "landing"
      ? "glass-card flex h-full w-full flex-col p-6 sm:p-9 xl:p-8 2xl:p-10"
      : variant === "modal"
        ? "flex flex-col px-8 pb-7 pt-5 sm:px-10 sm:pb-8"
      : "p-8 sm:p-10 flex flex-col";

  return (
    <div className={wrapperClass}>
      {/* BUYWISE BRAND - CENTERED */}
      <div className="flex justify-center pt-2">
        <span className="t-label">BuyWise</span>
      </div>

      {/* WELCOME SECTION */}
      <div className={variant === "modal" ? "mt-5 text-center" : "mt-8 text-center"}>
        <h2 className="text-[clamp(1.5rem,2vw,1.9rem)] font-light leading-tight tracking-tight text-ink">
          {isSignup ? "Create your account" : "Namaste, welcome back"}
        </h2>
        <p className="t-body mt-2">
          {isSignup
            ? "Join in a minute"
            : "Sign in to continue your shopping journey"}
        </p>
      </div>

      {notice && <p className="auth-notice mt-4">{notice}</p>}

      {/* EMAIL / PHONE TABS */}
      <div
        className={variant === "modal" ? "mt-4 flex justify-center gap-6" : "mt-6 flex justify-center gap-6"}
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          aria-selected={!isPhone}
          onClick={() => switchMethod("email")}
          className="auth-tab"
        >
          Email
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={isPhone}
          onClick={() => switchMethod("phone")}
          className="auth-tab"
        >
          Phone
        </button>
      </div>

      {/* FORM SECTION */}
      <div
        className={
          variant === "modal"
            ? "flex flex-1 flex-col justify-center py-4"
            : "flex flex-1 flex-col justify-center py-6"
        }
      >
        <div className="mx-auto w-full max-w-[420px]">
          <form
            onSubmit={handleSubmit}
            className={variant === "modal" ? "space-y-4" : "space-y-5"}
          >
            {isSignup && (
              <label className="auth-field">
                <User />
                <input
                  type="text"
                  name="username"
                  value={username}
                  onChange={(e) =>
                    setUsername(
                      e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "")
                    )
                  }
                  placeholder="Username"
                  autoComplete="username"
                  maxLength={20}
                  disabled={otpSent}
                />
              </label>
            )}

            {!isPhone ? (
              <>
                <label className="auth-field">
                  <Mail />
                  <input
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    autoComplete="email"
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

                {isSignup && (
                  <p className="t-small">At least 8 characters.</p>
                )}
              </>
            ) : (
              <>
                <label className="auth-field">
                  <Phone />
                  <input
                    type="tel"
                    name="phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    autoComplete="tel"
                    disabled={otpSent}
                  />
                </label>

                {otpSent && (
                  <>
                    <label className="auth-field">
                      <Lock />
                      <input
                        type="text"
                        name="code"
                        inputMode="numeric"
                        value={code}
                        onChange={(e) =>
                          setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        placeholder="6-digit code"
                        autoComplete="one-time-code"
                      />
                    </label>
                    <p className="t-small">
                      Code sent to {phone}.{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setCode("");
                          setError("");
                        }}
                        className="text-ink underline"
                        style={{ background: "none", border: 0, cursor: "pointer" }}
                      >
                        Change number
                      </button>
                    </p>
                  </>
                )}
              </>
            )}

            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}

            <div className="flex justify-center pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="btn-outline"
              >
                {buttonText}
              </button>
            </div>
          </form>

          {variant !== "modal" && (
            <Link
              to="/home"
              className="t-small mt-6 block text-center underline underline-offset-4"
            >
              Continue as guest
            </Link>
          )}
        </div>
      </div>

      {/* SWITCH LINK */}
      <p className="t-small text-center">
        {isSignup ? "Already have an account? " : "Don't have an account? "}
        <button
          type="button"
          onClick={() => switchTab(isSignup ? "login" : "signup")}
          className="text-ink underline"
          style={{ background: "none", border: 0, cursor: "pointer" }}
        >
          {isSignup ? "Login" : "Sign up"}
        </button>
      </p>
    </div>
  );
}
