import { useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";
import { useLanguage } from "../hooks/useLanguage";
import "./AuthPage.css";

export default function AuthPage({ onSuccess, embedded = false, message = "" }) {
  const { login, signup, sendOtp, verifyOtp, checkUsername } = useAuth();
  const { t } = useLanguage();

  const [mode, setMode] = useState("login"); // "login" or "signup"
  const [method, setMethod] = useState("email"); // "email" or "phone"
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [usernameInfo, setUsernameInfo] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isSignup = mode === "signup";
  const isPhone = method === "phone";

  // check the username while typing (waits a moment after the last key)
  useEffect(() => {
    const u = username.trim();
    if (!isSignup || !u) {
      Promise.resolve().then(() => setUsernameInfo(null));
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const info = await checkUsername(u);
        if (!cancelled) setUsernameInfo(info);
      } catch {
        if (!cancelled) setUsernameInfo(null);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, isSignup, checkUsername]);

  function switchMode() {
    setMode(isSignup ? "login" : "signup");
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

    if (isSignup && usernameInfo && !usernameInfo.available) {
      setError(usernameInfo.message || "usernameNotAvailable");
      return;
    }

    setSubmitting(true);
    try {
      let loggedUser = null;
      if (!isPhone) {
        // the username is also used as the display name
        if (isSignup) loggedUser = await signup(username, username, email, password);
        else loggedUser = await login(email, password);
        if (onSuccess) onSuccess(loggedUser);
      } else if (!otpSent) {
        await sendOtp(phone, isSignup ? username : undefined);
        setOtpSent(true);
      } else {
        loggedUser = await verifyOtp(
          phone,
          code,
          isSignup ? username : undefined,
          isSignup ? username : undefined
        );
        if (onSuccess) onSuccess(loggedUser);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  const buttonText = submitting
    ? t("pleaseWait")
    : isPhone
    ? otpSent
      ? t("verifyContinue")
      : t("sendCode")
    : isSignup
    ? t("signUp")
    : t("logIn");

  return (
    <div className={embedded ? "" : "auth-page"}>
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>{isSignup ? t("createYourAccount") : t("welcomeBack")}</h1>
        <p className="auth-subtitle">
          {isSignup ? t("signupSubtitle") : t("loginSubtitle")}
        </p>

        {message && <div className="auth-notice">{message}</div>}

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!isPhone}
            className={`auth-tab ${!isPhone ? "active" : ""}`}
            onClick={() => switchMethod("email")}
          >
            {t("email")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={isPhone}
            className={`auth-tab ${isPhone ? "active" : ""}`}
            onClick={() => switchMethod("phone")}
          >
            {t("phoneTab")}
          </button>
        </div>

        {isSignup && (
          <>
            <label>
              {t("username")}
              <input
                type="text"
                value={username}
                onChange={(e) =>
                  setUsername(
                    e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "")
                  )
                }
                maxLength={20}
                autoComplete="username"
                disabled={otpSent}
                required
              />
            </label>

            {usernameInfo && usernameInfo.available && (
              <small className="auth-ok">
                {t("usernameAvailable", { name: username })}
              </small>
            )}
            {usernameInfo && !usernameInfo.available && (
              <>
                <small className="auth-bad">{t(usernameInfo.message)}</small>
                {usernameInfo.suggestions?.length > 0 && (
                  <div className="auth-chips">
                    {usernameInfo.suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className="auth-chip"
                        onClick={() => setUsername(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}

        {!isPhone && (
          <>
            <label>
              {t("email")}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>

            <label>
              {t("password")}
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={isSignup ? "new-password" : "current-password"}
                minLength={isSignup ? 8 : undefined}
                required
              />
            </label>

            {isSignup && (
              <small className="auth-hint">{t("passwordHint")}</small>
            )}
          </>
        )}

        {isPhone && (
          <>
            <label>
              {t("mobileNumber")}
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98XXXXXXXX"
                autoComplete="tel"
                disabled={otpSent}
                required
              />
            </label>

            {otpSent && (
              <>
                <label>
                  {t("sixDigitCode")}
                  <input
                    type="text"
                    inputMode="numeric"
                    value={code}
                    onChange={(e) =>
                      setCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    autoComplete="one-time-code"
                    required
                  />
                </label>
                <small className="auth-hint">
                  {t("codeSent", { phone })}{" "}
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      setOtpSent(false);
                      setCode("");
                      setError("");
                    }}
                  >
                    {t("changeNumber")}
                  </button>
                </small>
              </>
            )}
          </>
        )}

        {error && <div className="auth-error">{t(error)}</div>}

        <button type="submit" disabled={submitting}>
          {buttonText}
        </button>

        <p className="auth-switch">
          {isSignup ? t("haveAccount") : t("newToBuyWise")}{" "}
          <button type="button" className="link-btn" onClick={switchMode}>
            {isSignup ? t("logIn") : t("createAccountLink")}
          </button>
        </p>
      </form>
    </div>
  );
}