const productImageFiles = import.meta.glob(
  "../assets/products/**/*.{png,jpg,jpeg,webp,avif}",
  {
    eager: true,
    query: "?url",
    import: "default",
  }
);

function basenameOf(path) {
  return String(path || "").split(/[/\\]/).pop().toLowerCase();
}

export function resolveProductImage(product, categoryHint) {
  const filename = String(product?.image || "").trim();
  if (!filename) return "";

  // Already-resolved Vite asset URLs, local uploads, data URLs, or external URLs
  if (
    /^(https?:\/\/|\/assets\/|\/uploads\/|data:|blob:)/i.test(filename)
  ) {
    return filename;
  }

  const imageFolder = String(product?.image_folder || "").trim();
  const candidateFolders = [
    (categoryHint || product?.category || "").trim().toLowerCase(),
    (product?.category || "").trim().toLowerCase(),
    (product?.category_slug || "").trim().toLowerCase(),
  ].filter(Boolean);

  if (imageFolder) {
    for (const folder of [...new Set(candidateFolders)]) {
      const imagePath = `../assets/products/${folder}/${imageFolder}/${filename}`;
      if (productImageFiles[imagePath]) {
        return productImageFiles[imagePath];
      }
    }
  }

  // Fallback: match any asset whose path ends with the image basename
  const target = basenameOf(filename);
  for (const [path, url] of Object.entries(productImageFiles)) {
    if (basenameOf(path) === target) {
      return url;
    }
  }

  return "";
}

export default { resolveProductImage };
