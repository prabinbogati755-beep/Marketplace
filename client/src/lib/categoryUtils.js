const GROUP_DEFINITIONS = [
  {
    key: "phones",
    label: "Phones",
    route: "/products/phones",
    keywords: ["smartphone", "mobile-phone", "mobile", "phone"],
  },
  {
    key: "fashion",
    label: "Fashion",
    route: "/products/fashion",
    keywords: ["shoe", "cloth", "fashion", "accessor", "apparel", "sneaker"],
  },
  {
    key: "gaming",
    label: "Gaming",
    route: "/products/gaming",
    keywords: ["gaming", "xbox", "controller", "mouse", "console", "dualsense"],
  },
];

// Conservative phone detection: only matches Technology products whose
// name/brand/description contains phone terms (never maps all of Technology to Phones).
const PHONE_TERMS = /\b(iphone|galaxy|pixel|phone|smartphone|redmi|oneplus|xiaomi)\b/i;

export function categorizeCategory(categoryName, categorySlug) {
  const text = `${categoryName || ""} ${categorySlug || ""}`.toLowerCase();

  for (const def of GROUP_DEFINITIONS) {
    if (def.keywords.some((k) => text.includes(k))) {
      return def.key;
    }
  }

  return null;
}

export function getGroupDefinition(key) {
  return GROUP_DEFINITIONS.find((d) => d.key === key) || null;
}

export function getGroupLabel(key) {
  const def = getGroupDefinition(key);
  return def ? def.label : key;
}

export function getGroupRoute(key) {
  const def = getGroupDefinition(key);
  return def ? def.route : `/products/${key}`;
}

export function categorizeProduct(product) {
  const direct = categorizeCategory(product?.category, product?.category_slug);
  if (direct) return direct;

  const catText = `${product?.category || ""} ${product?.category_slug || ""}`.toLowerCase();
  const productText = `${product?.name || ""} ${product?.brand || ""} ${product?.short_description || ""}`;

  if (catText.includes("technology") && PHONE_TERMS.test(productText)) {
    return "phones";
  }

  return null;
}

export function groupProducts(products) {
  const groups = {};
  GROUP_DEFINITIONS.forEach((d) => {
    groups[d.key] = [];
  });

  products.forEach((product) => {
    const key = categorizeProduct(product);
    if (key && groups[key] !== undefined) {
      groups[key].push(product);
    }
  });

  return groups;
}

export default {
  categorizeCategory,
  getGroupDefinition,
  getGroupLabel,
  getGroupRoute,
  categorizeProduct,
  groupProducts,
  GROUP_DEFINITIONS,
};
