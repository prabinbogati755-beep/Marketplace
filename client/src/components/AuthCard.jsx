import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";

import { useAuth } from "../hooks/useAuth";

function getRoleLandingPath(user) {
  if (!user) return "/home";
  if (user.role === "admin") return "/admin/dashboard";
  if (user.role === "seller") return "/seller/products";
  return "/home";
}

export default function AuthCard({
  variant = "landing",
  initialTab = "login",
  onSuccess,
  notice = "",
}) {
  const { login, loginWithGoogle, signup, sendOtp, verifyOtp, closeAuthModal } = useAuth();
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
  const googleButtonRef = useRef(null);
  const googleResponseHandler = useRef(null);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;

  const isSignup = tab === "signup";
  const isPhone = method === "phone";
  const isSeller = method === "seller";

  useEffect(() => {
    googleResponseHandler.current = async (response) => {
      setError("");
      setSubmitting(true);
      try {
        const loggedUser = await loginWithGoogle(
          response.credential,
          isSeller ? "seller" : "customer"
        );
        if (onSuccess) {
          onSuccess(loggedUser);
        } else {
          navigate(getRoleLandingPath(loggedUser), { replace: true });
        }
      } catch (err) {
        setError(err.message || "Google sign-in failed. Please try again.");
      } finally {
        setSubmitting(false);
      }
    };
  }, [isSeller, loginWithGoogle, navigate, onSuccess]);

  useEffect(() => {
    if (!googleClientId || isPhone || !googleButtonRef.current) return undefined;

    let cancelled = false;
    let script = null;
    const initializeGoogleSignIn = () => {
      if (cancelled || !window.google?.accounts?.id || !googleButtonRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => googleResponseHandler.current?.(response),
      });
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        shape: "pill",
        text: "continue_with",
        width: "340",
      });
    };
    const onLoad = () => initializeGoogleSignIn();
    const onError = () => {
      if (!cancelled) setError("Google sign-in could not be loaded. Please try again.");
    };

    if (window.google?.accounts?.id) {
      initializeGoogleSignIn();
    } else {
      script = document.querySelector('script[data-google-identity]');
      if (!script) {
        script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.dataset.googleIdentity = "true";
        document.head.appendChild(script);
      }
      script.addEventListener("load", onLoad);
      script.addEventListener("error", onError, { once: true });
    }

    return () => {
      cancelled = true;
      script?.removeEventListener("load", onLoad);
      script?.removeEventListener("error", onError);
    };
  }, [googleClientId, isPhone]);

  function switchTab(next) {
    setTab(next);
    if (next === "signup" && isSeller) setMethod("email");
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
        setError(
          isSeller
            ? "Please enter your Seller ID and password."
            : "Please enter your email and password."
        );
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
        navigate(getRoleLandingPath(loggedUser), { replace: true });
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
        : isSeller
          ? "Sign in as seller"
          : "Login";

  const wrapperClass =
    variant === "landing"
      ? "glass-card flex min-h-[calc(100dvh-3rem)] w-full flex-col p-6 sm:p-9 xl:p-8 2xl:p-10"
      : variant === "modal"
        ? "flex flex-col px-8 pb-7 pt-5 sm:px-10 sm:pb-8"
      : "flex min-h-[calc(100dvh-2rem)] flex-col p-8 sm:p-10";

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
      {isSeller ? (
        <p className="t-small mt-4 text-center">Seller account login</p>
      ) : (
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
      )}

      {/* FORM SECTION */}
      <div
        className={
          variant === "modal"
            ? "flex flex-1 flex-col justify-center py-4"
            : "flex flex-1 flex-col justify-center py-6"
        }
      >
        <div className="mx-auto flex w-full max-w-[420px] flex-1 flex-col">
          <form
            onSubmit={handleSubmit}
            className={`my-auto ${variant === "modal" ? "space-y-4" : "space-y-5"}`}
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
                  {isSeller ? <User /> : <Mail />}
                  <input
                    type={isSignup ? "email" : "text"}
                    name={isSignup ? "email" : "identifier"}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={isSeller ? "Seller ID" : "Email address"}
                    autoComplete={isSignup ? "email" : "username"}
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

          <div className="mt-4 flex flex-col items-center justify-center gap-3 text-center sm:flex-row">
            <button
              type="button"
              onClick={() => {
                closeAuthModal();
                navigate("/home", { replace: true });
              }}
              className="btn-outline btn-sm w-52 sm:w-auto sm:flex-1"
            >
              Guest login
            </button>
            {!isSignup && (
              <button
                type="button"
                onClick={() => switchMethod(isSeller ? "email" : "seller")}
                className="btn-outline btn-sm w-52 sm:w-auto sm:flex-1"
              >
                {isSeller ? "Customer login" : "Seller login"}
              </button>
            )}
          </div>
          <p className="mt-auto pt-10 text-center t-small">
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
          {googleClientId && !isPhone && (
            <div className="mt-4 flex flex-col items-center gap-2">
              <div ref={googleButtonRef} className="min-h-10" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
