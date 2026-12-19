import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  X,
} from "lucide-react";

import DashboardShell from "../components/dashboard/DashboardShell";
import AccountPage from "./AccountPage";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const NAV_ITEMS = [
  { id: "products", label: "My Products", icon: Package },
  { id: "profile", label: "Profile", icon: User },
];

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function StatusBadge({ value }) {
  const status = String(value || "").toLowerCase();
  const label = status ? status.replace(/_/g, " ") : "Unknown";
  const classes =
    status === "approved" || status === "ready" || status === "active"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "pending" || status === "requested" || status === "in_review" || status === "in_progress"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : status === "rejected" || status === "declined"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-slate-200 bg-slate-100 text-slate-700";

  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${classes}`}>
      {label}
    </span>
  );
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export default function SellerPortal() {
  const { token, user, seller } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState("products");
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState(null);

  // Add Product modal state
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    category_id: "",
    price: "",
    short_description: "",
    request_3d: false,
    seller_note: "",
  });
  const [uploadedImages, setUploadedImages] = useState([]); // [{ url, name }]
  const [uploadingImages, setUploadingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Request 3D for existing product
  const [requesting3dId, setRequesting3dId] = useState(null);

  const api = useCallback(
    async (path, options = {}) => {
      const res = await fetch(path, {
        ...options,
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          Authorization: `Bearer ${token}`,
          ...(options.headers || {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Request failed.");
      return data;
    },
    [token]
  );

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [prods, cats] = await Promise.all([
        api("/api/seller/products"),
        fetch("/api/categories").then((r) => (r.ok ? r.json() : [])),
      ]);
      const list = Array.isArray(prods) ? prods : [];
      setProducts(list);
      setCategories(Array.isArray(cats) ? cats : []);
      setSelected((prev) =>
        prev ? list.find((item) => item.id === prev.id) || null : null
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [api, token]);

  useEffect(() => {
    Promise.resolve().then(() => {
      loadData();
    });
  }, [loadData]);

  const filteredProducts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter !== "all" && String(p.status || "").toLowerCase() !== statusFilter) {
        return false;
      }
      if (!needle) return true;
      return (
        String(p.name || "").toLowerCase().includes(needle) ||
        String(p.category || "").toLowerCase().includes(needle)
      );
    });
  }, [products, query, statusFilter]);

  async function handleImageFiles(event) {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;
    setFormError("");

    const remaining = Math.max(0, 6 - uploadedImages.length);
    const slice = files.slice(0, remaining);
    if (slice.length === 0) {
      setFormError("You can upload up to 6 images per product.");
      return;
    }

    setUploadingImages(true);
    try {
      const next = [];
      for (const file of slice) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          throw new Error(`"${file.name}" is not a JPG, PNG, or WEBP image.`);
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error(`"${file.name}" exceeds the 5 MB limit.`);
        }
        const dataUrl = await fileToDataUrl(file);
        const uploaded = await api("/api/uploads/file", {
          method: "POST",
          body: JSON.stringify({
            kind: "product_image",
            fileName: file.name,
            mimeType: file.type,
            data: dataUrl,
          }),
        });
        next.push({ url: uploaded.url, name: file.name });
      }
      setUploadedImages((prev) => [...prev, ...next]);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setUploadingImages(false);
      event.target.value = "";
    }
  }

  function moveImage(index, direction) {
    setUploadedImages((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }

  function removeUploadedImage(index) {
    setUploadedImages((prev) => prev.filter((_, idx) => idx !== index));
  }

  function resetForm() {
    setForm({
      name: "",
      category_id: categories[0]?.id ? String(categories[0].id) : "",
      price: "",
      short_description: "",
      request_3d: false,
      seller_note: "",
    });
    setUploadedImages([]);
    setFormError("");
  }

  async function handleCreateProduct(event) {
    event.preventDefault();
    setFormError("");

    if (form.name.trim().length < 3) {
      setFormError("Product name must be at least 3 characters.");
      return;
    }
    if (!form.category_id) {
      setFormError("Please choose a category.");
      return;
    }
    if (!Number.isFinite(Number(form.price)) || Number(form.price) <= 0) {
      setFormError("Please enter a valid price greater than 0.");
      return;
    }
    if (uploadedImages.length === 0) {
      setFormError("Please upload at least 1 product image.");
      return;
    }

    setSubmitting(true);
    try {
      await api("/api/seller/products", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          category_id: Number(form.category_id),
          price: Number(form.price),
          short_description: form.short_description.trim(),
          images: uploadedImages.map((img) => img.url),
          request_3d: form.request_3d,
          seller_note: form.request_3d ? form.seller_note.trim() : "",
        }),
      });
      showToast("Product submitted.", "success");
      setAddOpen(false);
      resetForm();
      await loadData();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteProduct() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await api(`/api/seller/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      showToast(res.message || "Product removed.", "success");
      setDeleteTarget(null);
      if (selected?.id === deleteTarget.id) setSelected(null);
      await loadData();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  }

  async function handleRequest3d(productId) {
    setRequesting3dId(productId);
    try {
      await api(`/api/seller/products/${productId}/3d-request`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      showToast("3D model request submitted.", "success");
      await loadData();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setRequesting3dId(null);
    }
  }

  return (
    <DashboardShell
      title={section === "profile" ? "Profile" : "My Products"}
      subtitle={seller?.store_name || user?.name || "Seller"}
      items={NAV_ITEMS}
      active={section}
      onChange={setSection}
    >
      {section === "profile" ? (
        <AccountPage />
      ) : (
        <div className="space-y-4">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">My Products</h2>
              <p className="text-xs text-slate-500">
                Manage your product listings and optional 3D model requests.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setAddOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#131921] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              <Plus size={16} />
              <span>Add Product</span>
            </button>
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products by name or category..."
                className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by product status"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
            >
              <option value="all">All statuses</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          {/* Main Content: Table + Detail Panel */}
          {loading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
              <p className="font-medium text-red-700">{error}</p>
              <button
                type="button"
                onClick={loadData}
                className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Retry
              </button>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <Package size={32} className="mx-auto text-slate-300" />
              <p className="mt-3 font-medium text-slate-800">
                {products.length === 0 ? "You haven't added any products yet." : "No matching products."}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {products.length === 0
                  ? "Click Add Product to publish your first listing."
                  : "Try adjusting your search or filter."}
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className={`${selected ? "lg:col-span-8" : "lg:col-span-12"} overflow-hidden rounded-xl border border-slate-200 bg-white`}>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Product</th>
                        <th className="px-4 py-3">Category</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">3D Request</th>
                        <th className="px-4 py-3">Date</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProducts.map((product) => (
                        <tr
                          key={product.id}
                          onClick={() => setSelected(product)}
                          className={`cursor-pointer transition hover:bg-slate-50 ${
                            selected?.id === product.id ? "bg-blue-50/60" : ""
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                {product.image ? (
                                  <img
                                    src={product.image}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                                    No img
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">{product.name}</p>
                                <p className="text-xs text-slate-500">{money(product.price)}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{product.category || "—"}</td>
                          <td className="px-4 py-3">
                            <StatusBadge value={product.status} />
                          </td>
                          <td className="px-4 py-3">
                            {product.request_3d_status ? (
                              <StatusBadge value={product.request_3d_status} />
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {formatDate(product.created_at)}
                          </td>
                          <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(product)}
                              aria-label={`Remove ${product.name}`}
                              className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                            >
                              <Trash2 size={13} />
                              <span>Remove</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Detail Panel */}
              {selected && (
                <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <h3 className="font-bold text-slate-900">{selected.name}</h3>
                      <p className="text-xs text-slate-500">{selected.category}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      aria-label="Close detail panel"
                      className="rounded p-1 text-slate-400 hover:bg-slate-100"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {Array.isArray(selected.images) && selected.images.length > 0 && (
                    <div className="mt-4 grid grid-cols-3 gap-2">
                      {selected.images.map((img, idx) => (
                        <img
                          key={idx}
                          src={img}
                          alt={`${selected.name} ${idx + 1}`}
                          className="h-20 w-full rounded-lg border border-slate-200 object-cover"
                        />
                      ))}
                    </div>
                  )}

                  <div className="mt-4 space-y-2 text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Price</span>
                      <span className="font-semibold text-slate-900">{money(selected.price)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Status</span>
                      <StatusBadge value={selected.status} />
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">3D Model</span>
                      {selected.request_3d_status ? (
                        <StatusBadge value={selected.request_3d_status} />
                      ) : (
                        <span className="text-xs text-slate-400">Not requested</span>
                      )}
                    </div>
                  </div>

                  {selected.short_description && (
                    <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                      {selected.short_description}
                    </p>
                  )}

                  {selected.request_3d_admin_note && (
                    <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                      <p className="font-semibold">Admin 3D Note</p>
                      <p className="mt-0.5">{selected.request_3d_admin_note}</p>
                    </div>
                  )}

                  {!selected.request_3d_status && (
                    <button
                      type="button"
                      disabled={requesting3dId === selected.id}
                      onClick={() => handleRequest3d(selected.id)}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <Box size={14} />
                      <span>
                        {requesting3dId === selected.id ? "Requesting..." : "Request a 3D Model"}
                      </span>
                    </button>
                  )}
                </aside>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Product Modal (same page) */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setAddOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Add Product</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close Add Product modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Product name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Wireless Noise-Canceling Headphones"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Category</label>
                  <select
                    required
                    value={form.category_id}
                    onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="">Select category</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700">Price (Rs.)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    placeholder="e.g. 2500"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Image Upload */}
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Product images (1–6 images, JPG/PNG/WEBP)
                </label>
                <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-600 hover:border-blue-400 hover:bg-blue-50/40">
                  {uploadingImages ? (
                    <Loader2 size={18} className="animate-spin text-blue-600" />
                  ) : (
                    <Upload size={18} className="text-slate-500" />
                  )}
                  <span>{uploadingImages ? "Uploading..." : "Choose image files"}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageFiles}
                    disabled={uploadingImages}
                    className="hidden"
                  />
                </label>

                {uploadedImages.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {uploadedImages.map((img, idx) => (
                      <div key={img.url} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        <img
                          src={img.url}
                          alt={img.name}
                          className="h-20 w-full object-cover"
                        />
                        <div className="flex items-center justify-between bg-white/90 px-1 py-0.5 text-[11px]">
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveImage(idx, -1)}
                              aria-label="Move image left"
                              className="rounded p-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowLeft size={12} />
                            </button>
                            <button
                              type="button"
                              disabled={idx === uploadedImages.length - 1}
                              onClick={() => moveImage(idx, 1)}
                              aria-label="Move image right"
                              className="rounded p-0.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <ArrowRight size={12} />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeUploadedImage(idx)}
                            aria-label="Remove image"
                            className="rounded p-0.5 text-red-600 hover:bg-red-50"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Short description</label>
                <textarea
                  rows={3}
                  value={form.short_description}
                  onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                  placeholder="Brief product highlights for shoppers..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                />
              </div>

              {/* Optional 3D Request */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.request_3d}
                    onChange={(e) => setForm({ ...form, request_3d: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Request a 3D Model</span>
                </label>
                {form.request_3d && (
                  <input
                    type="text"
                    value={form.seller_note}
                    onChange={(e) => setForm({ ...form, seller_note: e.target.value })}
                    placeholder="Optional note for the 3D team (e.g. dimensions or angles)"
                    className="mt-2 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-blue-500"
                  />
                )}
              </div>

              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingImages}
                  className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {submitting ? "Creating..." : "Create product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">Remove product?</h3>
            <p className="mt-2 text-sm text-slate-600">
              Are you sure you want to remove <strong>{deleteTarget.name}</strong>? Products with existing orders are safely archived.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteProduct}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deleting ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
