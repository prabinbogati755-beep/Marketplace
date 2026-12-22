import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Eye, EyeOff, Lock } from "lucide-react";

export default function SetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sellerId, setSellerId] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (password.length < 8 || password.length > 128) {
      setError("Password must be between 8 and 128 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/seller-password/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not save your password.");
      setSellerId(data.seller_id || "");
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-page px-4 py-10">
      <section className="auth-page w-full p-7 sm:p-10">
        <p className="t-label text-center">BuyWise</p>
        <h1 className="t-h2 mt-7 text-center">Set your seller password</h1>
        <p className="t-body mt-3 text-center">
          Choose a password with at least 8 characters.
        </p>

        {sellerId ? (
          <div className="mt-8 space-y-5 text-center">
            <p className="t-body">
              Password saved for seller ID <strong>{sellerId}</strong>.
            </p>
            <Link to="/auth" className="btn-outline">
              Go to login
            </Link>
          </div>
        ) : !token ? (
          <div className="mt-8 space-y-5 text-center">
            <p className="auth-error" role="alert">
              This password link is invalid or expired.
            </p>
            <Link to="/" className="btn-outline">
              Return home
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mx-auto mt-8 max-w-sm space-y-5">
            <label className="auth-field">
              <Lock />
              <input
                type={showPassword ? "text" : "password"}
                name="new-password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="New password"
                minLength={8}
                maxLength={128}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="auth-eye"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </label>
            <label className="auth-field">
              <Lock />
              <input
                type={showConfirmPassword ? "text" : "password"}
                name="confirm-password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Confirm password"
                minLength={8}
                maxLength={128}
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((visible) => !visible)}
                aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                aria-pressed={showConfirmPassword}
                className="auth-eye"
              >
                {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </label>
            {error && (
              <p className="auth-error" role="alert">
                {error}
              </p>
            )}
            <div className="flex justify-center pt-2">
              <button type="submit" className="btn-outline" disabled={submitting}>
                {submitting ? "Saving..." : "Save password"}
              </button>
            </div>
          </form>
        )}
      </section>
    </main>
  );
}
