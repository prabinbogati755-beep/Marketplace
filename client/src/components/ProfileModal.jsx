import { useEffect, useRef, useState } from "react";
import { AtSign, Phone, Plus, X } from "lucide-react";
import { getUploadProvider } from "../lib/uploadMedia";

import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import "./ProfileModal.css";

const GENDERS = ["Male", "Female", "Other", "Prefer not to say"];
const COUNTRIES = ["Nepal", "India", "United States", "United Kingdom", "Australia"];
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read the selected photo."));
    reader.readAsDataURL(file);
  });
}

function makeUserUpdate(profile) {
  return {
    name: profile.full_name,
    username: profile.username,
    email: profile.email,
    phone: profile.phone,
    avatar_url: profile.avatar_url,
    role: profile.role,
  };
}

export default function ProfileModal() {
  const {
    user,
    token,
    profileOpen,
    closeProfile,
    updateUser,
  } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef(null);
  const [profile, setProfile] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState("");
  const [contactType, setContactType] = useState("");
  const [contactValue, setContactValue] = useState("");
  const [contactError, setContactError] = useState("");
  const [date, setDate] = useState(() => dateFormatter.format(new Date()));

  useEffect(() => {
    if (!profileOpen) return undefined;
    const controller = new AbortController();

    fetch("/api/auth/profile", {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.message || "Could not load profile.");
        setProfile(data.profile);
        setContacts(Array.isArray(data.contacts) ? data.contacts : []);
        updateUser(makeUserUpdate(data.profile));
      })
      .catch((err) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [profileOpen, token, updateUser]);

  useEffect(() => {
    if (!profileOpen) return undefined;
    const updateDate = () => setDate(dateFormatter.format(new Date()));
    updateDate();
    const timer = window.setInterval(updateDate, 60 * 1000);
    return () => window.clearInterval(timer);
  }, [profileOpen]);

  useEffect(() => {
    if (!profileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeProfile();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [profileOpen, closeProfile]);

  if (!profileOpen) return null;

  const isSeller = profile?.role === "seller";
  const initials = (profile?.full_name || user?.name || "U")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function updateField(key, value) {
    setProfile((current) => ({ ...current, [key]: value }));
    setFieldErrors((current) => ({ ...current, [key]: "" }));
    setError("");
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!editing || !profile) return;
    setSaving(true);
    setError("");
    setFieldErrors({});
    try {
      const body = {
        full_name: profile.full_name,
        phone: profile.phone,
      };
      if (isSeller) {
        body.store_name = profile.seller?.store_name;
        body.business_address = profile.seller?.business_address;
      } else {
        body.username = profile.username;
        body.gender = profile.gender;
        body.country = profile.country;
      }

      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFieldErrors(data.fieldErrors || {});
        throw new Error(data.message || "Could not save profile.");
      }
      setProfile(data.profile);
      setContacts(Array.isArray(data.contacts) ? data.contacts : contacts);
      updateUser(makeUserUpdate(data.profile));
      setEditing(false);
      toast("Profile changes saved.", "success");
      closeProfile();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Choose a JPG, PNG, or WEBP photo.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError("Profile photos must be 2 MB or smaller.");
      event.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const provider = await getUploadProvider();
      let response;
      if (provider === "vercel_blob") {
        const { upload } = await import("@vercel/blob/client");
        const blob = await upload(
          `profile-photos/user-${user.id}/${file.name}`,
          file,
          {
            access: "public",
            handleUploadUrl: "/api/uploads/blob-token",
            headers: { Authorization: `Bearer ${token}` },
            clientPayload: JSON.stringify({ kind: "avatar" }),
          }
        );
        response = await fetch("/api/auth/profile/avatar-url", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            url: blob.url,
            objectKey: blob.pathname,
          }),
        });
      } else {
        const dataUrl = await fileToDataUrl(file);
        response = await fetch("/api/auth/profile/avatar", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            data: dataUrl,
          }),
        });
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Photo upload failed.");
      setProfile((current) => ({ ...current, ...data.profile }));
      updateUser(makeUserUpdate(data.profile));
      toast("Profile photo updated.", "success");
      closeProfile();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function handleAddContact(event) {
    event.preventDefault();
    setContactError("");
    try {
      const response = await fetch("/api/auth/profile/contacts", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ type: contactType, value: contactValue }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not add contact.");
      setContacts((current) => [...current, data.contact]);
      setContactValue("");
      setContactType("");
      toast("Contact added.", "success");
      closeProfile();
    } catch (err) {
      setContactError(err.message);
    }
  }

  async function handleRemoveContact(id) {
    setContactError("");
    try {
      const response = await fetch(`/api/auth/profile/contacts/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not remove contact.");
      setContacts((current) => current.filter((contact) => contact.id !== id));
      toast("Contact removed.", "success");
      closeProfile();
    } catch (err) {
      setContactError(err.message);
    }
  }

  function renderInput(label, key, options = {}) {
    const value = options.value ?? profile?.[key] ?? "";
    const locked = Boolean(options.locked);
    const errorKey = options.errorKey || key;
    return (
      <label className="profile-field" key={key}>
        {label}
        <input
          type={options.type || "text"}
          value={value}
          readOnly={!editing || locked}
          maxLength={options.maxLength}
          autoComplete={options.autoComplete}
          onChange={(event) => {
            if (options.sellerField) {
              setProfile((current) => ({
                ...current,
                seller: { ...current.seller, [options.sellerField]: event.target.value },
              }));
              setFieldErrors((current) => ({ ...current, [errorKey]: "" }));
            } else {
              updateField(key, event.target.value);
            }
          }}
          aria-invalid={Boolean(fieldErrors[errorKey])}
        />
        {fieldErrors[errorKey] && (
          <span className="profile-field-error" role="alert">
            {fieldErrors[errorKey]}
          </span>
        )}
      </label>
    );
  }

  function renderSelect(label, key, options) {
    return (
      <label className="profile-field" key={key}>
        {label}
        <select
          value={profile?.[key] || ""}
          disabled={!editing}
          onChange={(event) => updateField(key, event.target.value)}
          aria-invalid={Boolean(fieldErrors[key])}
        >
          <option value="" disabled>
            Select
          </option>
          {options.map((option) => (
            <option value={option} key={option}>
              {option}
            </option>
          ))}
          {profile?.[key] && !options.includes(profile[key]) && (
            <option value={profile[key]}>{profile[key]}</option>
          )}
        </select>
        {fieldErrors[key] && (
          <span className="profile-field-error" role="alert">
            {fieldErrors[key]}
          </span>
        )}
      </label>
    );
  }

  return (
    <div
      className="profile-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeProfile();
      }}
    >
      <div
        className="profile-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-title"
      >
        <section className="profile-card">
          <form onSubmit={handleSave}>
            <div className="profile-top">
              <div>
                <h2 id="profile-title">
                  Welcome, {profile?.full_name || user?.name || ""}
                </h2>
                <span className="profile-date">{date}</span>
              </div>
              <button
                type="button"
                onClick={closeProfile}
                className="profile-close"
                aria-label="Close profile"
              >
                <X size={20} />
              </button>
            </div>

            <div className="profile-identity">
              <div className="profile-avatar">
                {profile?.avatar_url ? (
                  <img src={profile.avatar_url} alt="" />
                ) : (
                  initials
                )}
                <button
                  type="button"
                  className="profile-photo-button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  aria-label="Upload profile photo"
                  title="Upload photo"
                >
                  {uploading ? <span aria-hidden="true">…</span> : <Plus size={16} />}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handlePhotoChange}
                  hidden
                />
              </div>
              <div className="profile-identity-text">
                <span className="profile-identity-name">
                  {profile?.full_name || user?.name || ""}
                </span>
                <div className="profile-identity-meta">
                  {profile?.email || "No email"} · {profile?.role || user?.role || ""}
                </div>
              </div>
              <div className="profile-actions">
                <button
                  type="button"
                  className="profile-button"
                  onClick={() => {
                    setError("");
                    setFieldErrors({});
                    setEditing(true);
                  }}
                  disabled={loading || saving || !profile || editing}
                  aria-pressed={editing}
                >
                  Edit
                </button>
                <button
                  type="submit"
                  className="profile-button"
                  disabled={loading || saving || !profile || !editing}
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </div>

            {loading && <p className="profile-empty">Loading profile…</p>}
            {error && <p className="profile-feedback" role="alert">{error}</p>}

            {profile && (
              <div className={`profile-fields${editing ? " is-editing" : ""}`}>
                {renderInput("Full name", "full_name", {
                  maxLength: 100,
                  autoComplete: "name",
                })}
                {isSeller ? (
                  renderInput("Store name", "store_name", {
                    value: profile.seller?.store_name,
                    sellerField: "store_name",
                    errorKey: "store_name",
                    maxLength: 120,
                  })
                ) : (
                  renderInput("Username", "username", {
                    maxLength: 20,
                    autoComplete: "username",
                  })
                )}
                {renderInput("Primary email", "email", {
                  type: "email",
                  locked: true,
                  autoComplete: "email",
                })}
                {renderInput("Primary phone", "phone", {
                  type: "tel",
                  maxLength: 16,
                  autoComplete: "tel",
                })}
                {isSeller ? (
                  <>
                    {renderInput("Seller ID", "seller_id", {
                      value: profile.seller?.seller_id || "Not assigned",
                      locked: true,
                    })}
                    {renderInput("Business address", "business_address", {
                      value: profile.seller?.business_address,
                      sellerField: "business_address",
                      errorKey: "business_address",
                      maxLength: 500,
                    })}
                  </>
                ) : (
                  <>
                    {renderSelect("Gender", "gender", GENDERS)}
                    {renderSelect("Country", "country", [
                      ...COUNTRIES,
                      ...(profile.country && !COUNTRIES.includes(profile.country)
                        ? [profile.country]
                        : []),
                    ])}
                  </>
                )}
              </div>
            )}
          </form>
        </section>

        <section className="profile-card" aria-labelledby="contacts-title">
          <h2 id="contacts-title" className="profile-section-title">
            Other contacts
          </h2>
          {!contacts.length && (
            <p className="profile-empty">No other contacts yet</p>
          )}
          {contacts.length > 0 && (
            <div className="profile-contact-list">
              {contacts.map((contact) => {
                const Icon = contact.type === "email" ? AtSign : Phone;
                return (
                  <div className="profile-contact-row" key={contact.id}>
                    <span className="profile-contact-icon" aria-hidden="true">
                      <Icon size={16} />
                    </span>
                    <div className="profile-contact-value">
                      {contact.value}
                      <div className="profile-contact-kind">
                        Secondary {contact.type}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="profile-button"
                      onClick={() => handleRemoveContact(contact.id)}
                      aria-label={`Remove secondary ${contact.type}`}
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <div className="profile-contact-actions">
            <button
              type="button"
              className="profile-button"
              onClick={() => {
                setContactType("email");
                setContactValue("");
                setContactError("");
              }}
            >
              + Add email
            </button>
            <button
              type="button"
              className="profile-button"
              onClick={() => {
                setContactType("phone");
                setContactValue("");
                setContactError("");
              }}
            >
              + Add phone
            </button>
          </div>

          {contactType && (
            <form className="profile-contact-editor" onSubmit={handleAddContact}>
              <input
                type={contactType === "email" ? "email" : "tel"}
                value={contactValue}
                onChange={(event) => setContactValue(event.target.value)}
                placeholder={contactType === "email" ? "Email address" : "98XXXXXXXX"}
                autoComplete={contactType === "email" ? "email" : "tel"}
                aria-label={`Secondary ${contactType}`}
                required
              />
              <button type="submit" className="profile-button">
                Add {contactType}
              </button>
              <button
                type="button"
                className="profile-button"
                aria-label="Close contact form"
                onClick={() => {
                  setContactType("");
                  setContactValue("");
                  setContactError("");
                }}
              >
                <X size={14} />
              </button>
              {contactError && (
                <span className="profile-contact-error" role="alert">
                  {contactError}
                </span>
              )}
            </form>
          )}
          {!contactType && contactError && (
            <p className="profile-feedback" role="alert">{contactError}</p>
          )}
        </section>
      </div>
    </div>
  );
}
