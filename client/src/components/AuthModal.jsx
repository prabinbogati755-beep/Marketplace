import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import AuthCard from "./AuthCard";
import "./AuthModal.css";

export default function AuthModal() {
  const { modal, closeAuthModal, finishAuth } = useAuth();
  const navigate = useNavigate();

  function handleAuthSuccess(loggedUser) {
    finishAuth();
    if (loggedUser?.role === "seller") {
      navigate("/seller/products", { replace: true });
    } else if (loggedUser?.role === "admin") {
      navigate("/admin/dashboard", { replace: true });
    }
  }

  useEffect(() => {
    if (!modal.open) return;
    const onKey = (e) => e.key === "Escape" && closeAuthModal();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal.open, closeAuthModal]);

  if (!modal.open) return null;

  return (
    <div className="auth-modal-overlay" onClick={closeAuthModal}>
      <div
        className="auth-modal-panel"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="auth-modal-close"
          onClick={closeAuthModal}
          aria-label="Close"
        >
          ✕
        </button>
        <AuthCard
          variant="modal"
          initialTab="login"
          onSuccess={handleAuthSuccess}
        />
      </div>
    </div>
  );
}
