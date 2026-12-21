import AuthCard from "../components/AuthCard";

export default function AuthPage({ onSuccess, message = "", initialTab = "login" }) {
  return (
    <main className="bg-page flex min-h-screen items-center justify-center p-4">
      <div className="auth-page">
        <AuthCard
          variant="page"
          initialTab={initialTab}
          notice={message}
          onSuccess={onSuccess}
        />
      </div>
    </main>
  );
}
