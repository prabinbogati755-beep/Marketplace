import { useEffect } from "react";
import { useAuth } from "../context/AuthContext";
import AuthPage from "../pages/AuthPage";
import "./AuthModal.css";

export default function AuthModal() {
  const { modal, closeAuthModal, finishAuth } = useAuth();

  // Close with the Escape key
  useEffect(() => {
    if (!modal.open) return;
    const onKey = (e) => e.key === "Escape" && closeAuthModal();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modal.open, closeAuthModal]);

  if (!modal.open) return null;

  return (
    <div className="auth-modal-overlay" onClick={closeAuthModal}>
      <div className="auth-modal-box" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="auth-modal-close"
          onClick={closeAuthModal}
          aria-label="Close"
        >
          ×
        </button>
        <AuthPage embedded message={modal.message} onSuccess={finishAuth} />
      </div>
    </div>
  );
}