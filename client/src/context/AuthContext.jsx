import { createContext, useContext, useEffect, useRef, useState } from "react";

const API_URL = "http://localhost:5000/api/auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("buywise_token"));
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState({ open: false, message: "" });
  const pendingAction = useRef(null);

  useEffect(() => {
    async function checkSession() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`${API_URL}/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.status === 401 || res.status === 403) {
          // the token really is invalid or expired
          localStorage.removeItem("buywise_token");
          setToken(null);
          setUser(null);
        } else if (res.ok) {
          const data = await res.json();
          setUser(data.user);
        }
      } catch {
        // server unreachable (for example restarting): keep the token
      } finally {
        setLoading(false);
      }
    }
    checkSession();
  }, [token]);

  async function request(path, body) {
    const res = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Something went wrong.");
    return data;
  }

  function saveSession(data) {
    localStorage.setItem("buywise_token", data.token);
    setToken(data.token);
    setUser(data.user);
  }

  // email + password
  async function login(email, password) {
    saveSession(await request("/login", { email, password }));
  }

  async function signup(name, username, email, password) {
    await request("/signup", { name, username, email, password });
    await login(email, password);
  }

  // phone + one-time code
  async function sendOtp(phone, username) {
    await request("/otp/send", { phone, username });
  }

  async function verifyOtp(phone, code, name, username) {
    saveSession(await request("/otp/verify", { phone, code, name, username }));
  }

  // is this username free? returns { available, message, suggestions }
  async function checkUsername(username) {
    const res = await fetch(
      `${API_URL}/username-check?username=${encodeURIComponent(username)}`
    );
    return res.json();
  }

  function logout() {
    localStorage.removeItem("buywise_token");
    setToken(null);
    setUser(null);
  }

  // Run the action if logged in, otherwise open the popup first
  function requireAuth(action, message) {
    if (user) {
      if (action) action();
      return;
    }
    pendingAction.current = action || null;
    setModal({
      open: true,
      message: message || "Please log in or sign up to continue.",
    });
  }

  function closeAuthModal() {
    pendingAction.current = null;
    setModal({ open: false, message: "" });
  }

  // Called after a successful login/signup inside the popup
  function finishAuth() {
    const action = pendingAction.current;
    pendingAction.current = null;
    setModal({ open: false, message: "" });
    if (action) action();
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        signup,
        sendOtp,
        verifyOtp,
        checkUsername,
        logout,
        requireAuth,
        modal,
        closeAuthModal,
        finishAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}