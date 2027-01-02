import { upload } from "@vercel/blob/client";

let cachedProviderPromise = null;

export function getUploadProvider() {
  if (!cachedProviderPromise) {
    cachedProviderPromise = fetch("/api/uploads/config")
      .then((res) => (res.ok ? res.json() : {}))
      .then((data) => data.storage_provider || "local")
      .catch(() => {
        cachedProviderPromise = null;
        return "local";
      });
  }
  return cachedProviderPromise;
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });
}

export async function uploadMediaFile({
  file,
  kind,
  pathname,
  token,
  productId,
  multipart = false,
}) {
  const provider = await getUploadProvider();
  if (provider === "vercel_blob") {
    const blob = await upload(pathname, file, {
      access: "public",
      handleUploadUrl: "/api/uploads/blob-token",
      headers: { Authorization: `Bearer ${token}` },
      clientPayload: JSON.stringify({ kind }),
      ...(multipart ? { multipart: true } : {}),
    });
    return { url: blob.url, objectKey: blob.pathname };
  }

  const data = await fileToDataUrl(file);
  const response = await fetch("/api/uploads/file", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      kind,
      productId,
      fileName: file.name,
      mimeType: file.type,
      data,
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.message || "File upload failed.");
  }
  return { url: result.url, objectKey: result.objectKey };
}
