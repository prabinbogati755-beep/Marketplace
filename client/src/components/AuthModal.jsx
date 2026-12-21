import { useEffect } from "react";
import { useAuth } from "../hooks/useAuth";
import AuthCard from "./AuthCard";
import "./AuthModal.css";

export default function AuthModal() {
  const { modal, closeAuthModal, finishAuth } = useAuth();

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
          onSuccess={finishAuth}
        />
      </div>
    </div>
  );
}
