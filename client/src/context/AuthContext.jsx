import { useCallback, useEffect, useRef, useState } from "react";
import { AuthContext } from "./AuthContextInstance";

const API_URL = "/api/auth";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [seller, setSeller] = useState(null);
  const [token, setToken] = useState(localStorage.getItem("buywise_token"));
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState({ open: false, message: "" });
  const [profileOpen, setProfileOpen] = useState(false);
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
          setSeller(null);
          setProfileOpen(false);
        } else if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          setSeller(data.seller || null);
        }
      } catch {
        // server unreachable (for example restarting): keep the token
      } finally {
        setLoading(false);
      }
    }
    checkSession();
  }, [token]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    const refreshStatus = async () => {
      try {
        const res = await fetch(`${API_URL}/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setUser(data.user);
          setSeller(data.seller || null);
        }
      } catch {
        // Keep the current session when the server is temporarily unreachable.
      }
    };
    const interval = window.setInterval(refreshStatus, 30_000);
    window.addEventListener("focus", refreshStatus);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshStatus);
    };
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
    return data.user;
  }

  const updateUser = useCallback((nextUser) => {
    setUser((prev) => (nextUser ? { ...prev, ...nextUser } : prev));
  }, []);

  // email + password
  async function login(email, password) {
    return saveSession(await request("/login", { identifier: email, password }));
  }

  async function loginWithGoogle(credential, role) {
    return saveSession(await request("/google", { credential, role }));
  }

  async function signup(name, username, email, password) {
    await request("/signup", { name, username, email, password });
    return login(email, password);
  }

  // phone + one-time code
  async function sendOtp(phone, username) {
    await request("/otp/send", { phone, username });
  }

  async function verifyOtp(phone, code, name, username) {
    return saveSession(await request("/otp/verify", { phone, code, name, username }));
  }

  // is this username free? returns { available, message, suggestions }
  const checkUsername = useCallback(async (username) => {
    const res = await fetch(
      `${API_URL}/username-check?username=${encodeURIComponent(username)}`
    );
    return res.json();
  }, []);

  const logout = useCallback(() => {
    if (token) {
      fetch(`${API_URL}/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).then((response) => {
        if (!response.ok) console.error("Could not record account logout.");
      }).catch((error) => console.error("Could not record account logout:", error));
    }
    localStorage.removeItem("buywise_token");
    setToken(null);
    setUser(null);
    setSeller(null);
    setProfileOpen(false);
    pendingAction.current = null;
    setModal({ open: false, message: "" });
  }, [token]);

  const openProfile = useCallback(() => {
    if (user) setProfileOpen(true);
  }, [user]);

  const closeProfile = useCallback(() => setProfileOpen(false), []);

  const updateSeller = useCallback((nextSeller) => {
    setSeller(nextSeller || null);
  }, []);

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
        seller,
        token,
        loading,
        login,
        loginWithGoogle,
        signup,
        sendOtp,
        verifyOtp,
        checkUsername,
        updateUser,
        updateSeller,
        logout,
        profileOpen,
        openProfile,
        closeProfile,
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
