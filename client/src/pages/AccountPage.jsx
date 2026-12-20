import { useEffect, useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth";

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

export default function AccountPage() {
  const { token, user, updateUser } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    Promise.resolve().then(() => {
      setName(user?.name || "");
      setPhone(user?.phone || "");
      setAvatarUrl(user?.avatar_url || "");
    });
  }, [user]);

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError("");
    setSuccess("");

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Please select a JPG, PNG, or WEBP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Profile photo must be under 5 MB.");
      return;
    }

    setUploadingAvatar(true);
    try {
      const dataUrl = await fileToDataUrl(file);
      const response = await fetch("/api/auth/profile/avatar", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          data: dataUrl,
          fileName: file.name,
          mimeType: file.type,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Avatar upload failed.");
      setAvatarUrl(data.avatar_url || "");
      if (data.user) updateUser(data.user);
      setSuccess("Profile photo updated.");
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError("Name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: trimmedName,
          phone: phone.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "Could not update profile.");
      if (data.user) updateUser(data.user);
      setSuccess("Changes saved.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const initials = (user?.name || "U")
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <main className="min-h-[calc(100vh-76px)] bg-[#f7f8fa] px-4 py-8 sm:py-12">
      <div className="mx-auto max-w-xl rounded-2xl border border-[#e2e8f0] bg-[#ffffff] shadow-sm p-6 sm:p-8">
        {/* Top Avatar & Identity */}
        <div className="flex items-center gap-4 border-b border-[#e2e8f0] pb-6">
          <div className="relative shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={user?.name || "Profile"}
                className="h-16 w-16 rounded-full border border-[#e2e8f0] object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f1f3f5] text-lg font-bold text-[#475569]">
                {initials}
              </div>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              aria-label="Upload profile photo"
              title="Upload or replace profile photo"
              className="absolute -bottom-1 -right-1 flex h-7 w-7 items-center justify-center rounded-full border border-[#e2e8f0] bg-[#ffffff] text-[#475569] shadow-sm hover:bg-[#f1f3f5] disabled:opacity-60"
            >
              {uploadingAvatar ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Camera size={13} />
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarChange}
              className="hidden"
            />
          </div>

          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-[#0f172a]">
              {user?.name || "Your name"}
            </h1>
            <p className="truncate text-sm text-[#475569]">
              {user?.email || "No email"}
            </p>
          </div>
        </div>

        {/* Minimal Profile Form */}
        <form onSubmit={handleSave} className="mt-2 divide-y divide-[#e2e8f0]">
          <div className="flex flex-col gap-1.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <label htmlFor="profile-name" className="text-sm font-medium text-[#475569]">
              Name
            </label>
            <input
              id="profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-lg border border-[#e2e8f0] bg-[#ffffff] px-3 py-2 text-sm text-[#0f172a] outline-none focus:border-[#ffa41c] focus:ring-1 focus:ring-[#ffa41c] sm:w-64 sm:text-right"
            />
          </div>

          <div className="flex flex-col gap-1.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <label htmlFor="profile-email" className="text-sm font-medium text-[#475569]">
              Email account
            </label>
            <input
              id="profile-email"
              type="email"
              value={user?.email || ""}
              readOnly
              className="w-full cursor-not-allowed rounded-lg border border-[#f1f3f5] bg-[#f1f3f5] px-3 py-2 text-sm text-[#475569] outline-none sm:w-64 sm:text-right"
            />
          </div>

          <div className="flex flex-col gap-1.5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <label htmlFor="profile-phone" className="text-sm font-medium text-[#475569]">
              Mobile number
            </label>
            <input
              id="profile-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Add number (98XXXXXXXX)"
              className="w-full rounded-lg border border-[#e2e8f0] bg-[#ffffff] px-3 py-2 text-sm text-[#0f172a] outline-none focus:border-[#ffa41c] focus:ring-1 focus:ring-[#ffa41c] sm:w-64 sm:text-right"
            />
          </div>

          {error && (
            <div className="mt-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-sm text-[#991b1b]">
              {error}
            </div>
          )}

          {success && (
            <div className="mt-3 rounded-lg border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-2 text-sm text-[#166534]">
              {success}
            </div>
          )}

          <div className="pt-6">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#ffa41c] px-5 py-2.5 text-sm font-semibold text-[#0f172a] shadow-sm hover:bg-[#f89912] disabled:opacity-60 transition-colors"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
