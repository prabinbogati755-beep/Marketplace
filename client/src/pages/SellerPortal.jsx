import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Loader2,
  Mail,
  Package,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  Upload,
  Wallet,
  X,
  LayoutDashboard,
  ReceiptText,
  FileText,
  FileWarning,
} from "lucide-react";
import { upload } from "@vercel/blob/client";

import DashboardShell from "../components/dashboard/DashboardShell";
import HorizontalTableScroll from "../components/common/HorizontalTableScroll";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "receipts", label: "Receipts", icon: ReceiptText },
  { id: "products", label: "My Products", icon: Package },
  { id: "reports", label: "Reports", icon: FileWarning },
];

const SELLER_ORDER_TRANSITIONS = {
  placed: ["confirmed", "processing"],
  pending: ["confirmed"],
  confirmed: ["processing"],
  processing: ["shipped"],
  packed: ["shipped"],
  shipped: ["out_for_delivery"],
};

const SELLER_STATUS_LABELS = {
  placed: "Placed",
  confirmed: "Confirmed",
  processing: "Preparing order",
  packed: "Packed",
  shipped: "Handed to delivery",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
};

const sellerStatusLabel = (status) =>
  SELLER_STATUS_LABELS[status] || String(status || "").replace(/_/g, " ");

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

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
}

function formatTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function StatusBadge({ value, className = "" }) {
  const status = String(value || "").toLowerCase();
  const label = status === "cod_pin_attempts_exhausted"
    ? "PIN failed"
    : status ? status.replace(/_/g, " ") : "Unknown";
  const classes =
    status === "approved" || status === "ready" || status === "active"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "pending" || status === "requested" || status === "in_review" || status === "in_progress"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : status === "rejected" || status === "declined" || status === "failed" || status === "cod_pin_attempts_exhausted"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-slate-200 bg-slate-100 text-slate-700";

  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${classes} ${className}`}>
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

function createSubmissionId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

function shuffleIds(items) {
  const ids = items.map((item) => item.id);
  for (let index = ids.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [ids[index], ids[randomIndex]] = [ids[randomIndex], ids[index]];
  }
  return ids;
}

function exportReportsCsv(reports) {
  const rows = [
    ["Date", "Time", "Reporter", "Email", "Title", "Product", "Reason", "Message"],
    ...reports.map((report) => [
      formatDate(report.created_at),
      formatTime(report.created_at),
      report.reporter_name,
      report.reporter_email,
      report.title,
      report.product_name,
      report.reason,
      report.description,
    ]),
  ];
  const csv = rows.map((row) => row.map((value) => {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "buywise-seller-reports.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function exportRowsCsv(filename, columns, rows) {
  const csvRows = [columns, ...rows].map((row) =>
    row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")
  ).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csvRows], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function downloadRowsPdf(title, columns, rows) {
  const popup = window.open("", "_blank");
  if (!popup) return false;
  const tableRows = rows.map((row) =>
    `<tr>${row.map((value) => `<td>${String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])}</td>`).join("")}</tr>`
  ).join("");
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title}</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial,sans-serif;color:#131921}h1{font-size:22px;margin:0 0 6px}p{color:#526071}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #d9dee5;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f2f4f7}</style></head><body><h1>${title}</h1><p>Generated ${formatDateTime(new Date())} · ${rows.length} records</p><table><thead><tr>${columns.map((column) => `<th>${column}</th>`).join("")}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`);
  popup.document.close();
  popup.focus();
  window.setTimeout(() => popup.print(), 120);
  return true;
}

function downloadReportsPdf(reports, showToast) {
  if (reports.length === 0) return;
  const popup = window.open("", "_blank");
  if (!popup) {
    showToast("Allow pop-ups to save the report as PDF.", "error");
    return;
  }
  const rows = reports.map((report, index) => `
    <tr>
      <td>${index + 1}</td>
      <td>${String(formatDateTime(report.created_at)).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])}</td>
      <td>${String(report.source === "system" ? "BuyWise delivery monitor" : report.reporter_name || "Customer").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])}</td>
      <td>${String(report.target_type === "order" ? `Order #${report.target_id}` : report.product_name || report.target_type).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])}</td>
      <td>${String(report.reason || "—").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])}</td>
      <td>${String(report.description || "—").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character])}</td>
    </tr>`).join("");
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>BuyWise Seller Reports</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial,sans-serif;color:#131921}h1{font-size:22px;margin:0 0 6px}p{color:#526071}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #d9dee5;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f2f4f7}</style></head><body><h1>BuyWise Seller Reports</h1><p>Generated ${formatDateTime(new Date())} · ${reports.length} records</p><table><thead><tr><th>S.N.</th><th>Date</th><th>Reporter</th><th>Target</th><th>Reason</th><th>Message</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
  popup.document.close();
  popup.focus();
  window.setTimeout(() => popup.print(), 120);
}

function exportSellerProductsCsv(products) {
  const rows = [
    ["Product", "Category", "Status", "3D Request", "Date", "Time"],
    ...products.map((product) => [
      product.name,
      product.category,
      product.status,
      product.request_3d_status,
      formatDate(product.created_at),
      formatTime(product.created_at),
    ]),
  ];
  const csv = rows.map((row) => row.map((value) => {
    let text = String(value ?? "");
    if (/^[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "buywise-seller-products.csv";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default function SellerPortal() {
  const { token, user } = useAuth();
  const showToast = useToast();

  const suspendedSeller = user?.role === "seller" && user?.status === "suspended";
  const [section, setSection] = useState(suspendedSeller ? "reports" : "dashboard");
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sellerDashboard, setSellerDashboard] = useState(null);
  const dashboardItems = useMemo(() => sellerDashboard?.items || [], [sellerDashboard]);
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");
  const [orderActionId, setOrderActionId] = useState(null);
  const [receipts, setReceipts] = useState([]);
  const [receiptsLoading, setReceiptsLoading] = useState(true);
  const [receiptsError, setReceiptsError] = useState("");
  const [reports, setReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(true);
  const [reportsError, setReportsError] = useState("");
  const [reportsRetry, setReportsRetry] = useState(0);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [reportDetailOpen, setReportDetailOpen] = useState(false);
  const [featuredOrder, setFeaturedOrder] = useState([]);

  useEffect(() => {
    const handlePortalSection = (event) => {
      const nextSection = event.detail?.section;
      if (nextSection) setSection(nextSection);
    };
    window.addEventListener("buywise-portal-section", handlePortalSection);
    return () => window.removeEventListener("buywise-portal-section", handlePortalSection);
  }, []);

  useEffect(() => {
    setFeaturedOrder(shuffleIds(dashboardItems));
  }, [dashboardItems]);

  useEffect(() => {
    if (dashboardItems.length === 0) return undefined;
    const timer = window.setInterval(() => {
      setFeaturedOrder(shuffleIds(dashboardItems));
    }, 120_000);
    return () => window.clearInterval(timer);
  }, [dashboardItems]);

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const productDetailDialogRef = useRef(null);
  const [brokenImageUrls, setBrokenImageUrls] = useState(() => new Set());

  // Add Product modal state
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    category_id: "",
    price: "",
    short_description: "",
    description_points: "",
    specifications: [],
    model_3d: "",
    model_3d_name: "",
    request_3d: false,
    seller_note: "",
  });
  const [uploadedImages, setUploadedImages] = useState([]); // [{ url, name }]
  const [uploadingImages, setUploadingImages] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [submissionId, setSubmissionId] = useState(() => createSubmissionId());

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Request 3D for existing product
  const [requesting3dId, setRequesting3dId] = useState(null);

  useEffect(() => {
    if (!selected) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !requesting3dId) setSelected(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selected, requesting3dId]);

  useEffect(() => {
    if (!reportDetailOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setReportDetailOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [reportDetailOpen]);

  function markImageBroken(url) {
    setBrokenImageUrls((previous) => {
      if (previous.has(url)) return previous;
      const next = new Set(previous);
      next.add(url);
      return next;
    });
  }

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

  const loadOrders = useCallback(async () => {
    if (!token) return;
    try {
      const data = await api("/api/seller/orders");
      setOrders(Array.isArray(data) ? data : []);
      setOrdersError("");
    } catch (err) {
      setOrdersError(err.message || "Could not load orders.");
    } finally {
      setOrdersLoading(false);
    }
  }, [api, token]);

  const loadReceipts = useCallback(async () => {
    if (!token) return;
    try {
      const data = await api("/api/seller/receipts");
      setReceipts(Array.isArray(data) ? data : []);
      setReceiptsError("");
    } catch (err) {
      setReceiptsError(err.message || "Could not load receipts.");
    } finally {
      setReceiptsLoading(false);
    }
  }, [api, token]);

  useEffect(() => {
    if (suspendedSeller) return undefined;
    Promise.resolve().then(() => {
      loadData();
    });
    return undefined;
  }, [loadData, suspendedSeller]);

  useEffect(() => {
    if (suspendedSeller) return undefined;
    const refreshSellerActions = async () => {
      loadOrders();
      loadReceipts();
      try {
        const data = await api("/api/seller/products");
        setProducts(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Refresh seller product actions failed:", err);
      }
    };
    refreshSellerActions();
    window.addEventListener("focus", refreshSellerActions);
    return () => {
      window.removeEventListener("focus", refreshSellerActions);
    };
  }, [api, loadOrders, loadReceipts, suspendedSeller]);

  useEffect(() => {
    if (!token) return;
    let active = true;
    const loadSellerSections = async () => {
      try {
        if (!suspendedSeller) {
          try {
            const dashboardRes = await api("/api/seller/dashboard");
            setSellerDashboard(dashboardRes);
          } catch {
            setSellerDashboard(null);
          }
        }
        const reportsRes = await api("/api/seller/reports");
        const nextReports = Array.isArray(reportsRes) ? reportsRes : [];
        if (active) {
          setReports(nextReports);
          setReportsError("");
          setSelectedReportId((current) => current || nextReports[0]?.id || null);
        }
      } catch (loadError) {
        if (active) setReportsError(loadError.message || "Could not load reports.");
      } finally {
        if (active) setReportsLoading(false);
      }
    };
    loadSellerSections();
    return () => {
      active = false;
    };
  }, [api, reportsRetry, suspendedSeller, token]);

  useEffect(() => {
    if (suspendedSeller) return undefined;
    const handleFocus = () => loadData();
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("focus", handleFocus);
    };
  }, [loadData, suspendedSeller]);

  const filteredProducts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products.filter((p) =>
      (!needle ||
        String(p.name || "").toLowerCase().includes(needle) ||
        String(p.category || "").toLowerCase().includes(needle)) &&
      (categoryFilter === "all" || p.category === categoryFilter) &&
      (statusFilter === "all" || p.status === statusFilter)
    );
  }, [products, query, categoryFilter, statusFilter]);
  const filteredOrders = useMemo(() => {
    const needle = orderSearch.trim().toLowerCase();
    if (!needle) return orders;
    return orders.filter((item) => [
      item.order_id,
      item.product_name,
      item.ship_receiver_name,
      item.ship_phone,
      item.ship_address,
      item.status,
      item.payment_status,
    ].filter(Boolean).join(" ").toLowerCase().includes(needle));
  }, [orders, orderSearch]);
  const selectedImages = selected
    ? Array.isArray(selected.images) && selected.images.length > 0
      ? selected.images
      : selected.image
        ? [selected.image]
        : []
    : [];
  const sellerBadgeCounts = {
    orders: orders.filter((item) => ["pending", "placed", "confirmed", "processing"].includes(item.status)).length,
    products: products.filter((product) =>
      ["correction_requested", "rejected"].includes(product.status) ||
      product.request_3d_status === "declined"
    ).length,
    reports: reports.filter((report) => !report.is_read).length,
    receipts: receipts.filter((receipt) =>
      receipt.payment_method === "cash_on_delivery" &&
      receipt.item_status === "delivered" &&
      receipt.payment_status === "pending"
    ).length,
  };
  const sellerNavItems = NAV_ITEMS.map((item) => ({
    ...item,
    badgeCount: sellerBadgeCounts[item.id] || 0,
  }));

  const sellerExportOptions = useMemo(() => [
    {
      label: "Dashboard",
      detail: "Dashboard metrics and product activity",
      columns: ["Name", "Category", "Date added", "Date removed", "Price", "Units sold", "Earned"],
      rows: dashboardItems.map((item) => [item.name, item.category, formatDate(item.created_at), formatDate(item.deleted_at), item.price, item.units_sold, item.earned]),
    },
    {
      label: "Orders",
      detail: "Order items and fulfilment statuses",
      columns: ["Order", "Item", "Customer", "Date", "Status", "Amount"],
      rows: orders.map((item) => [item.order_id, item.product_name, item.ship_receiver_name, formatDateTime(item.order_created_at), item.status, item.line_total]),
    },
    {
      label: "Receipts",
      detail: "COD delivery and collection records",
      columns: ["Order", "Product", "Customer", "Payment", "Item status"],
      rows: receipts.map((item) => [item.order_id, item.product_name, item.ship_receiver_name, item.payment_status, item.item_status]),
    },
    {
      label: "Products",
      detail: "Product listings and 3D request statuses",
      columns: ["ID", "Name", "Category", "Price", "Status", "3D request"],
      rows: products.map((item) => [item.id, item.name, item.category, item.price, item.status, item.request_3d_status || item.request_3d]),
    },
    {
      label: "Reports",
      detail: "Customer and system report records",
      columns: ["Date", "Reporter", "Target", "Reason", "Message"],
      rows: reports.map((item) => [formatDateTime(item.created_at), item.reporter_name || "Customer", item.target_type === "order" ? `Order #${item.target_id}` : item.product_name || item.target_type, item.reason, item.description]),
    },
  ], [dashboardItems, orders, products, receipts, reports]);

  const featuredProducts = useMemo(() => {
    const productById = new Map(products.map((item) => [item.id, item]));
    const dashboardById = new Map(dashboardItems.map((item) => [item.id, item]));
    return featuredOrder.map((id) => {
      const dashboardItem = dashboardById.get(id);
      const product = productById.get(id);
      if (!dashboardItem && !product) return null;
      return {
        id,
        name: dashboardItem?.name || product?.name,
        category: dashboardItem?.category || product?.category,
        price: dashboardItem?.price ?? product?.price,
        status: product?.status || (dashboardItem?.deleted_at ? "removed" : "active"),
        image: product?.image,
      };
    }).filter(Boolean).slice(0, 9);
  }, [featuredOrder, dashboardItems, products]);

  async function updateOrderItemStatus(item, status) {
    setOrderActionId(item.id);
    try {
      await api(`/api/seller/orders/${item.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      showToast(`Order item updated to ${status.replace(/_/g, " ")}.`, "success");
      await loadOrders();
    } catch (err) {
      showToast(err.message || "Could not update order status.", "error");
    } finally {
      setOrderActionId(null);
    }
  }

  useEffect(() => {
    if (selected) productDetailDialogRef.current?.scrollTo({ top: 0 });
  }, [selected]);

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
        const blob = await upload(
          `product-images/user-${user.id}/${file.name}`,
          file,
          {
            access: "public",
            handleUploadUrl: "/api/uploads/blob-token",
            headers: { Authorization: `Bearer ${token}` },
            clientPayload: JSON.stringify({ kind: "product_image" }),
          }
        );
        next.push({ url: blob.url, name: file.name });
      }
      setUploadedImages((prev) => [...prev, ...next]);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setUploadingImages(false);
      event.target.value = "";
    }
  }

  async function handleModelFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    setFormError("");
    if (!file.name.toLowerCase().endsWith(".glb")) {
      setFormError("Only .glb 3D model files are allowed.");
      event.target.value = "";
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setFormError("3D model must not exceed 25 MB.");
      event.target.value = "";
      return;
    }
    try {
      const blob = await upload(
        `product-3d/seller-${user.id}/${file.name}`,
        file,
        {
          access: "public",
          handleUploadUrl: "/api/uploads/blob-token",
          headers: { Authorization: `Bearer ${token}` },
          clientPayload: JSON.stringify({ kind: "model_3d" }),
          multipart: true,
        }
      );
      setForm((prev) => ({
        ...prev,
        model_3d: blob.url,
        model_3d_name: file.name,
        request_3d: false,
      }));
    } catch (err) {
      setFormError(err.message);
    } finally {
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
      description_points: "",
      specifications: [],
      model_3d: "",
      model_3d_name: "",
      request_3d: false,
      seller_note: "",
    });
    setUploadedImages([]);
    setFormError("");
    setSubmissionId(createSubmissionId());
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
          submission_id: submissionId,
          name: form.name.trim(),
          category_id: Number(form.category_id),
          price: Number(form.price),
          short_description: form.short_description.trim(),
          description: form.description_points
            .split("\n").map((point) => point.trim()).filter(Boolean).join("\n"),
          specifications: form.specifications,
          model_3d: form.model_3d,
          images: uploadedImages.map((img) => img.url),
          request_3d: form.request_3d,
          seller_note: form.request_3d ? form.seller_note.trim() : "",
        }),
      });
      setAddOpen(false);
      resetForm();
      showToast("Product submitted for review.", "success");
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
      if (selected?.id === productId) setSelected(null);
      await loadData();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setRequesting3dId(null);
    }
  }

  return (
    <DashboardShell
      title="My Products"
      items={suspendedSeller ? sellerNavItems.filter((item) => item.id === "reports") : sellerNavItems}
      active={section}
      onChange={(nextSection) => {
        setSection(nextSection);
        setSelected(null);
      }}
      sellerStyle
      className="seller-portal"
      accountName={user?.name || user?.username || ""}
      accountRole="Seller"
    >
      {suspendedSeller && section !== "reports" ? null : section === "dashboard" && !suspendedSeller ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <p className="flex items-baseline gap-2 text-sm">
                <span className="font-semibold tracking-tight">
                  <span className="text-[#131921]">Buy</span>
                  <span className="text-[#FFA41C]">Wise</span>
                </span>
                <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
                  Seller Center
                </span>
              </p>
              <h2 className="mt-3 text-3xl font-light">Dashboard</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setAddOpen(true);
                }}
                className="dashboard-action-button"
              >
                <Plus size={14} />
                Add product
              </button>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Items added", value: sellerDashboard?.listings?.total_listings ?? 0, detail: "Current product listings", section: "products", Icon: Package },
              { label: "Units sold", value: sellerDashboard?.financials?.items_sold ?? 0, detail: "Completed sales", section: "orders", Icon: ShoppingCart },
              { label: "Money earned", value: money(sellerDashboard?.financials?.gross_sales), detail: "Gross sales value", section: "receipts", Icon: Wallet },
              { label: "Removed", value: sellerDashboard?.removed ?? 0, detail: "Deleted listings", section: "products", Icon: Trash2 },
            ].map(({ label, value, detail, section: targetSection, Icon }) => (
              <button
                key={label}
                type="button"
                onClick={() => setSection(targetSection)}
                className="dashboard-stat-card rounded-md border border-slate-200 bg-white p-4 text-left"
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-500">{label}</p>
                  <Icon size={18} strokeWidth={1.7} className="text-[#c96a00]" aria-hidden="true" />
                </div>
                <p className="mt-3 text-3xl font-light leading-none text-[#131921]">{value}</p>
                <p className="mt-2 text-xs text-slate-500">{detail}</p>
              </button>
            ))}
          </div>
          <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-[#131921]">Featured products</h3>
                <p className="mt-1 text-xs text-slate-500">A rotating selection from your listings</p>
              </div>
              <button type="button" onClick={() => setSection("products")} className="text-xs font-semibold uppercase tracking-[0.12em] text-[#c96a00] hover:underline">
                View products
              </button>
            </div>
            {featuredProducts.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">No products available.</p>
            ) : (
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {featuredProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => setSection("products")}
                    className="overflow-hidden rounded-md border border-slate-200 bg-white text-left transition hover:-translate-y-0.5 hover:border-[#e9b65f] hover:shadow-sm"
                  >
                    <div className="relative h-52 bg-slate-100">
                      {product.image && !brokenImageUrls.has(product.image) ? (
                        <img src={product.image} alt={product.name} className="h-full w-full object-cover" onError={() => markImageBroken(product.image)} />
                      ) : (
                        <div className="grid h-full place-items-center text-slate-400"><Package size={30} /></div>
                      )}
                      <span className="absolute left-2 top-2 inline-flex rounded-full border border-slate-200 bg-white/95 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-slate-600 shadow-sm">
                        {String(product.status || "active").replace(/_/g, " ")}
                      </span>
                    </div>
                    <div className="p-3">
                      <p className="truncate text-sm font-semibold text-[#131921]">{product.name}</p>
                      <p className="mt-1 truncate text-xs text-slate-500">{product.category || "Product"} · {money(product.price)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(260px,1fr)]">
            <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3">
                <h3 className="text-sm font-semibold text-[#131921]">Recent product activity</h3>
                <p className="text-xs text-slate-500">Latest listing changes and sales activity</p>
              </div>
              <div className="divide-y divide-slate-100">
                {(sellerDashboard?.items || []).slice(0, 5).map((item) => (
                  <div key={item.id} className="flex items-start gap-3 px-4 py-3">
                    <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#FFA41C]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800">{item.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.deleted_at ? "Removed" : "Added"} · {formatDate(item.deleted_at || item.created_at)}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-600">{item.units_sold || 0} sold</span>
                  </div>
                ))}
                {(sellerDashboard?.items || []).length === 0 && (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">No product activity yet.</p>
                )}
              </div>
            </section>
            <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#131921]">Recent reports</h3>
                  <p className="text-xs text-slate-500">Latest customer and delivery reports</p>
                </div>
                <button type="button" onClick={() => setSection("reports")} className="text-xs font-semibold text-[#c96a00] hover:underline">
                  View all
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {reports.slice(0, 4).map((report) => (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => setSection("reports")}
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#fff8ef]"
                  >
                    <FileText size={17} className="mt-1 shrink-0 text-[#15988f]" />
                    <span className="min-w-0 flex-1">
                      <strong className="block truncate text-sm text-[#30475a]">{report.reason || report.title || "Report"}</strong>
                      <span className="block truncate text-xs text-slate-500">{report.reporter_name || "Customer"} · {formatDateTime(report.created_at)}</span>
                    </span>
                    {!report.is_read && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#FFA41C]" />}
                  </button>
                ))}
                {reports.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">No reports received.</p>}
              </div>
            </section>
          </div>
          <section className="rounded-md border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-semibold text-[#131921]">Quick actions</h3>
            <p className="mt-1 text-xs text-slate-500">Common seller tasks</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => { resetForm(); setAddOpen(true); }} className="dashboard-action-button">
                <Plus size={14} /> Add product
              </button>
              <button type="button" onClick={() => setSection("orders")} className="dashboard-action-button">
                <ShoppingCart size={14} /> View orders
              </button>
              <button type="button" onClick={() => setSection("reports")} className="dashboard-action-button">
                <FileText size={14} /> View reports
              </button>
            </div>
          </section>
        </div>
      ) : section === "orders" && !suspendedSeller ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-2xl font-light text-[#131921]">Orders</h2>
              <p className="mt-1 text-sm text-slate-500">Update fulfilment and review delivery-person handoff confirmations.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-40 sm:w-48">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(event) => setOrderSearch(event.target.value)}
                  aria-label="Search seller orders"
                  placeholder="Search orders..."
                  className="w-full rounded-full border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs outline-none focus:border-[#FFA41C]"
                />
              </div>
              <button type="button" onClick={loadOrders} className="dashboard-action-button">
                Refresh orders
              </button>
            </div>
          </div>
          {ordersLoading && orders.length === 0 ? (
            <div className="space-y-3">
              {[0, 1, 2].map((index) => <div key={index} className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />)}
            </div>
          ) : ordersError ? (
            <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
              <p className="text-sm text-red-700">{ordersError}</p>
              <button type="button" onClick={loadOrders} className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                Retry
              </button>
            </div>
          ) : orders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
              <ShoppingCart size={32} className="mx-auto text-slate-300" />
              <p className="mt-3 font-medium text-slate-800">No orders yet.</p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <HorizontalTableScroll title="Order items">
                <table className="w-full min-w-[1200px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">S.N.</th>
                      <th className="px-4 py-3">Order / item</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Delivery</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Item status</th>
                      <th className="px-4 py-3">COD collection</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                          No orders match your search.
                        </td>
                      </tr>
                    ) : filteredOrders.map((item, index) => {
                      const transitions = SELLER_ORDER_TRANSITIONS[item.status] || [];
                      return (
                        <tr key={item.id} className="align-top hover:bg-[#fff8ef]">
                          <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{index + 1}</td>
                          <td className="px-4 py-4">
                            <p className="font-semibold text-slate-900">Order #{item.order_id}</p>
                            <p className="mt-1 text-slate-700">{item.product_name} × {item.quantity}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{formatDate(item.order_created_at)}</td>
                          <td className="whitespace-nowrap px-4 py-4 text-xs text-slate-500">{formatTime(item.order_created_at)}</td>
                          <td className="max-w-[260px] px-4 py-4 text-xs leading-5 text-slate-600">
                            <p>{item.ship_receiver_name || "—"} · {item.ship_phone || "—"}</p>
                            <p className="mt-1">{item.ship_address || "—"}</p>
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 font-medium text-slate-800">{money(item.line_total)}</td>
                          <td className="px-4 py-4">
                            <select
                              aria-label={`Update status for ${item.product_name} in order ${item.order_id}`}
                              title={item.status === "out_for_delivery"
                                ? "Delivery staff must verify the customer PIN before confirming delivery."
                                : undefined}
                              value={item.status}
                              disabled={orderActionId === item.id || transitions.length === 0}
                              onChange={(event) => updateOrderItemStatus(item, event.target.value)}
                              className="inline-flex h-9 max-w-full rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold capitalize text-slate-700 outline-none focus:border-[#FFA41C] disabled:cursor-not-allowed disabled:opacity-75"
                            >
                              <option value={item.status}>{sellerStatusLabel(item.status)}</option>
                              {transitions.map((status) => (
                                <option key={status} value={status}>{sellerStatusLabel(status)}</option>
                              ))}
                            </select>
                            {Number(item.cod_failed_attempts) >= 3 && (
                              <div className="mt-2"><StatusBadge value="cod_pin_attempts_exhausted" /></div>
                            )}
                          </td>
                          <td className="min-w-[280px] px-4 py-4">
                            {item.payment_method !== "cash_on_delivery" ? (
                              <span className="text-xs text-slate-500">Not COD</span>
                            ) : item.cod_driver_confirmed_at ? (
                              <div className="space-y-1">
                                <StatusBadge value={item.payment_status === "collected" ? "collected" : "handoff_confirmed"} />
                                <p className="text-xs text-slate-500">Delivery PIN verified and cash reported collected {formatDateTime(item.cod_driver_confirmed_at)}{item.cod_driver_confirmed_by ? ` by ${item.cod_driver_confirmed_by}` : ""}.</p>
                              </div>
                            ) : item.status === "out_for_delivery" ? (
                              <div className="space-y-1">
                                {Number(item.cod_failed_attempts) >= 3 && (
                                  <StatusBadge value="cod_pin_attempts_exhausted" />
                                )}
                                <p className="text-xs text-amber-700">Waiting for delivery staff to verify the customer PIN.</p>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {item.payment_status === "collected" ? "COD confirmed" : "Available after delivery"}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </HorizontalTableScroll>
            </div>
          )}
        </div>
      ) : section === "receipts" && !suspendedSeller ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-2xl font-light text-[#131921]">COD receipts</h2>
              <p className="mt-1 text-sm text-slate-500">Only items sold by your store are shown. Customer PINs are never visible here.</p>
            </div>
            <button type="button" onClick={loadReceipts} className="dashboard-action-button">Refresh receipts</button>
          </div>
          {receiptsLoading && receipts.length === 0 ? (
            <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ) : receiptsError ? (
            <div className="rounded-xl border border-red-200 bg-white p-6 text-sm text-red-700">{receiptsError}</div>
          ) : receipts.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No order receipts yet.</div>
          ) : (
            <div className="space-y-3">
              {receipts.map((receipt) => (
                <article key={receipt.order_item_id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#131921]">Order #{receipt.order_id} · {receipt.product_name}</p>
                      <p className="mt-1 text-xs text-slate-500">{receipt.ship_receiver_name || "Customer"} · {receipt.ship_phone || "No phone"} · Placed {formatDateTime(receipt.order_created_at)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-[#131921]">{money(receipt.line_total)}</p>
                      <StatusBadge value={receipt.payment_status} />
                    </div>
                  </div>
                  <div className="mt-4 grid gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2">
                    <p className="text-slate-600">Item status: <strong className="capitalize">{sellerStatusLabel(receipt.item_status)}</strong></p>
                    <p className="text-slate-600">PIN issued: <strong>{formatDateTime(receipt.code_issued_at)}</strong></p>
                    <p className="text-slate-600">Delivery PIN verified: <strong>{formatDateTime(receipt.driver_confirmed_at)}</strong></p>
                    <p className="text-slate-600">Delivery staff ID: <strong>{receipt.driver_confirmed_by || "—"}</strong></p>
                    <p className="text-slate-600">PIN expiry: <strong>{formatDateTime(receipt.code_expires_at)}</strong></p>
                    <p className="text-slate-600">Failed PIN attempts: <strong>{receipt.failed_attempts ?? "—"}</strong></p>
                  </div>
                  {Number(receipt.failed_attempts) >= 3 && (
                    <div className="mt-3"><StatusBadge value="cod_pin_attempts_exhausted" /></div>
                  )}
                  {receipt.handoff_history?.length > 0 && (
                    <ol className="mt-3 space-y-1 border-t border-slate-100 pt-3">
                      {receipt.handoff_history.map((event, index) => (
                        <li key={`${event.status}-${event.created_at}-${index}`} className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                          <span>{event.note}</span><time>{formatDateTime(event.created_at)}</time>
                        </li>
                      ))}
                    </ol>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : section === "reports" ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "Total", count: reports.length, detail: "All received reports" },
              { label: "Unread", count: reports.filter((item) => !item.is_read).length, detail: "Need your attention" },
              { label: "Orders", count: reports.filter((item) => item.target_type === "order").length, detail: "Order-related reports" },
            ].map(({ label, count, detail }) => (
              <section key={label} className="dashboard-stat-card rounded-md border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-500">{label}</p>
                <p className="mt-3 text-3xl font-light leading-none text-[#131921]">{count}</p>
                <p className="mt-2 text-xs text-slate-500">{detail}</p>
              </section>
            ))}
          </div>
          <section className="rounded-md border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-4 py-3">
              <h3 className="text-sm font-semibold text-[#131921]">Download reports</h3>
              <p className="mt-1 text-xs text-slate-500">Export every available portal part as CSV or PDF.</p>
            </div>
            <div className="divide-y divide-slate-100">
              {sellerExportOptions.map((option) => (
                <div key={option.label} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#eaf7f5] text-[#15988f]"><Download size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#30475a]">{option.label}</p>
                    <p className="text-xs text-slate-500">{option.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => exportRowsCsv(`buywise-seller-${option.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`, option.columns, option.rows)}
                    disabled={option.rows.length === 0}
                    className="dashboard-action-button"
                  >
                    <Download size={14} /> Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!downloadRowsPdf(`BuyWise ${option.label}`, option.columns, option.rows)) {
                        showToast("Allow pop-ups to save the report as PDF.", "error");
                      }
                    }}
                    disabled={option.rows.length === 0}
                    className="dashboard-action-button"
                  >
                    <FileText size={14} /> Export PDF
                  </button>
                </div>
              ))}
            </div>
          </section>
          <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold text-[#131921]">Reports</h2>
          </div>
          {reportsLoading ? (
            <div className="space-y-2 p-4">
              <div className="h-9 animate-pulse rounded bg-slate-100" />
              <div className="h-9 animate-pulse rounded bg-slate-100" />
              <div className="h-9 animate-pulse rounded bg-slate-100" />
            </div>
          ) : reportsError ? (
            <div className="p-8 text-center">
              <p className="text-sm text-red-700">{reportsError}</p>
              <button type="button" onClick={() => { setReportsLoading(true); setReportsRetry((value) => value + 1); }} className="mt-3 rounded border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#131921] hover:bg-slate-50">Retry</button>
            </div>
          ) : reports.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-500">No reports received.</p>
          ) : (
            <div>
              <HorizontalTableScroll title="Recent reports">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                       <th className="px-4 py-2.5">S.N.</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Reporter</th>
                      <th className="px-4 py-2.5">Order / product</th>
                      <th className="px-4 py-2.5">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reports.map((report, index) => (
                      <tr
                        key={report.id}
                        tabIndex={0}
                        onClick={async () => {
                          setSelectedReportId(report.id);
                          setReportDetailOpen(true);
                          if (report.is_read) return;
                          try {
                            await api(`/api/seller/reports/${report.id}/read`, { method: "PATCH" });
                            setReports((previous) => previous.map((item) => item.id === report.id ? { ...item, is_read: true } : item));
                          } catch (error) {
                            showToast(error.message || "Could not update report.", "error");
                          }
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") event.currentTarget.click();
                        }}
                        className={`h-10 cursor-pointer hover:bg-[#fff8ef] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FFA41C] ${selectedReportId === report.id ? "bg-[#fff1e0]" : ""}`}
                      >
                        <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">{index + 1}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">{formatDate(report.created_at)}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-xs text-slate-500">{formatTime(report.created_at)}</td>
                        <td className="px-4 py-2 text-slate-700">
                          {report.source === "system" ? "BuyWise delivery monitor" : report.reporter_name || "Customer"}
                          {!report.is_read && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-[#FFA41C]" />}
                        </td>
                        <td className="px-4 py-2 text-slate-700">
                          {report.target_type === "order" ? `Order #${report.target_id}` : report.product_name || report.target_type}
                          {report.order_products && <p className="mt-1 text-xs text-slate-500">{report.order_products}</p>}
                        </td>
                        <td className="px-4 py-2 text-slate-600">{report.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </HorizontalTableScroll>
              {reportDetailOpen && reports.length > 0 && (
                <div
                  className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
                  onClick={() => setReportDetailOpen(false)}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="seller-report-detail-title"
                    className="seller-add-modal portal-dialog-panel w-full max-w-[600px] p-4 sm:p-5"
                    onClick={(event) => event.stopPropagation()}
                  >
                    {(() => {
                      const selectedReport = reports.find((report) => report.id === selectedReportId) || reports[0];
                      return (
                        <>
                          <div className="relative border-b border-slate-200 pb-4 text-center">
                            <span className="t-label">BuyWise</span>
                            <h3 id="seller-report-detail-title" className="mt-3 break-words text-2xl font-light text-[#131921]">
                              {selectedReport.title || selectedReport.reason || "Report details"}
                            </h3>
                            <div className="mt-2 flex justify-center gap-5 text-sm text-slate-500">
                              <p><span className="font-medium text-slate-600">Date:</span> {formatDate(selectedReport.created_at)}</p>
                              <p><span className="font-medium text-slate-600">Time:</span> {formatTime(selectedReport.created_at)}</p>
                            </div>
                            <div className="mt-2 flex justify-center">
                              <StatusBadge value={selectedReport.status || "open"} />
                            </div>
                            <button
                              type="button"
                              onClick={() => setReportDetailOpen(false)}
                              aria-label="Close report details"
                              className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5"
                            >
                              <X size={18} />
                            </button>
                          </div>
                          <dl className="mt-5 grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Reporter</dt>
                              <dd className="mt-1 break-words text-[#131921]">{selectedReport.reporter_name || "Customer"}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Email</dt>
                              <dd className="mt-1 break-words text-[#131921]">{selectedReport.reporter_email || "Not provided"}</dd>
                            </div>
                            {selectedReport.product_name && (
                              <div className="sm:col-span-2">
                                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Product</dt>
                                <dd className="mt-1 break-words text-[#131921]">{selectedReport.product_name}</dd>
                              </div>
                            )}
                          </dl>
                          {selectedReport.target_type === "order" && (
                            <section className="mt-5 border-t border-slate-200 pt-4">
                              <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">Order context</h4>
                              <p className="mt-2 text-sm text-[#131921]">
                                Order #{selectedReport.target_id}
                                {selectedReport.order_status ? ` · ${selectedReport.order_status.replace(/_/g, " ")}` : ""}
                              </p>
                              {selectedReport.order_products && (
                                <p className="mt-1 text-sm text-slate-600">Your items: {selectedReport.order_products}</p>
                              )}
                            </section>
                          )}
                          <section className="mt-5 border-t border-slate-200 pt-4">
                            <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">Message</h4>
                            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                              {selectedReport.description || "No additional message."}
                            </p>
                          </section>
                          {selectedReport.resolution_note && (
                            <section className="mt-5 border-t border-slate-200 pt-4">
                              <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">BuyWise admin update</h4>
                              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                                {selectedReport.resolution_note}
                              </p>
                            </section>
                          )}
                          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                            <button
                              type="button"
                              onClick={() => setReportDetailOpen(false)}
                              className="dashboard-action-button"
                            >
                              Close
                            </button>
                            {selectedReport.reporter_email ? (
                              <a
                                href={`mailto:${encodeURIComponent(selectedReport.reporter_email)}?subject=${encodeURIComponent(`BuyWise report ${selectedReport.id}`)}`}
                                className="dashboard-action-button"
                              >
                                <Mail size={15} aria-hidden="true" />
                                Email customer
                              </a>
                            ) : null}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}
          </section>
        </div>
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

          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[
              { label: "All listings", count: products.length, detail: "Your catalog" },
              { label: "Active", count: products.filter((item) => ["active", "approved", "ready"].includes(item.status)).length, detail: "Currently visible" },
              { label: "Changes needed", count: products.filter((item) => ["correction_requested", "rejected"].includes(item.status)).length, detail: "Review required" },
            ].map(({ label, count, detail }) => (
              <section key={label} className="dashboard-stat-card rounded-md border border-slate-200 bg-white p-4">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-500">{label}</p>
                <p className="mt-3 text-3xl font-light leading-none text-[#131921]">{count}</p>
                <p className="mt-2 text-xs text-slate-500">{detail}</p>
              </section>
            ))}
          </div>

          {/* Search */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full max-w-[360px]">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search products by name or category..."
                aria-label="Search seller products"
                className="w-full rounded-full border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#FFA41C]"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              aria-label="Filter products by category"
              className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="all">All categories</option>
              {[...new Set(products.map((item) => item.category).filter(Boolean))].sort().map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter products by status"
              className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
            >
              <option value="all">All status</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="correction_requested">Changes needed</option>
              <option value="rejected">Rejected</option>
            </select>
            <button
              type="button"
              onClick={() => {
                resetForm();
                setAddOpen(true);
              }}
              className="dashboard-action-button"
            >
              <Plus size={16} />
              <span>Add Product</span>
            </button>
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
            <div className="space-y-4">
              <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
                <HorizontalTableScroll title="Your products">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                      <tr>
                         <th className="px-4 py-2">S.N.</th>
                        <th className="px-4 py-2">Product</th>
                        <th className="px-4 py-2">Category</th>
                        <th className="px-4 py-2">Status</th>
                        <th className="px-4 py-2">3D Request</th>
                        <th className="px-4 py-2">Date</th>
                        <th className="px-4 py-2">Time</th>
                        <th className="px-4 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredProducts.map((product, index) => (
                        <tr
                          key={product.id}
                          onClick={() => setSelected(product)}
                          className={`cursor-pointer transition odd:bg-white even:bg-slate-50/50 hover:bg-[#fff8ef] ${
                            selected?.id === product.id
                              ? "bg-[#fff1e0] odd:bg-[#fff1e0] even:bg-[#fff1e0]"
                              : ""
                          }`}
                        >
                          <td className="px-4 py-2 text-xs text-slate-500">{index + 1}</td>
                          <td className="px-4 py-2">
                            <div className="flex items-center gap-3">
                              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                                {product.image && !brokenImageUrls.has(product.image) ? (
                                  <img
                                    src={product.image}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                    onError={() => markImageBroken(product.image)}
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center px-1 text-center text-[10px] text-slate-400">
                                    No photo
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-slate-900">{product.name}</p>
                                <p className="text-sm text-slate-500">{money(product.price)}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4 text-slate-600">{product.category || "—"}</td>
                          <td className="px-6 py-4">
                            <StatusBadge value={product.status} className="px-4 py-1 text-sm" />
                          </td>
                          <td className="px-6 py-4">
                            {product.request_3d_status ? (
                              <StatusBadge value={product.request_3d_status} className="px-4 py-1 text-sm" />
                            ) : (
                              <span className="text-sm text-slate-400">—</span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-sm text-slate-500">
                            {formatDate(product.created_at)}
                          </td>
                          <td className="whitespace-nowrap px-6 py-4 text-sm text-slate-500">
                            {formatTime(product.created_at)}
                          </td>
                          <td className="px-6 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(product)}
                              aria-label={`Remove ${product.name}`}
                              className="inline-flex items-center gap-2 rounded-full border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
                            >
                              <Trash2 size={15} />
                              <span>Remove</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </HorizontalTableScroll>
              </div>
              {selected && (
                <div
                  className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
                  onClick={() => {
                    if (!requesting3dId) setSelected(null);
                  }}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="seller-product-detail-title"
                    ref={productDetailDialogRef}
                    className="seller-add-modal portal-dialog-panel w-full max-w-[560px] p-4 sm:p-5"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="relative text-center">
                      <h2
                        id="seller-product-detail-title"
                        className="text-2xl font-light tracking-tight text-slate-900"
                      >
                        Product details
                      </h2>
                      <button
                        type="button"
                        disabled={requesting3dId === selected.id}
                        onClick={() => setSelected(null)}
                        aria-label="Close product details"
                        className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5 disabled:opacity-50"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="mt-4 text-center">
                      <h3 className="text-lg font-medium text-slate-900">{selected.name}</h3>
                      <p className="mt-1 text-sm text-slate-500">{selected.category || "Uncategorized"}</p>
                    </div>

                    {selectedImages.length > 0 ? (
                      <div className={`mt-5 ${selectedImages.length === 1 ? "flex justify-center" : "grid grid-cols-3 gap-2"}`}>
                        {selectedImages.map((image, index) => (
                          <div
                            key={`${image}-${index}`}
                            className={`flex items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white ${
                              selectedImages.length === 1 ? "h-32 w-32 max-w-full" : "h-20 w-full"
                            }`}
                          >
                            {image && !brokenImageUrls.has(image) ? (
                              <img
                                src={image}
                                alt={`${selected.name} ${index + 1}`}
                                className="h-full w-full object-contain p-1"
                                onError={() => markImageBroken(image)}
                              />
                            ) : (
                              <div className="flex flex-col items-center gap-1 text-slate-400">
                                <Package size={18} aria-hidden="true" />
                                <span className="text-xs">No photo</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mx-auto mt-5 flex h-32 w-32 max-w-full flex-col items-center justify-center gap-2 rounded-md border border-slate-200 bg-slate-50 text-center text-sm text-slate-400">
                        <Package size={24} aria-hidden="true" />
                        No product photo
                      </div>
                    )}

                    <dl className="mt-5 space-y-3 border-t border-slate-200 pt-4 text-sm">
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">Price</dt>
                        <dd className="font-semibold text-slate-900">{money(selected.price)}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">Status</dt>
                        <dd><StatusBadge value={selected.status} /></dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="text-slate-500">3D Model</dt>
                        <dd>
                          {selected.request_3d_status ? (
                            <StatusBadge value={selected.request_3d_status} />
                          ) : (
                            <span className="text-slate-500">Not requested</span>
                          )}
                        </dd>
                      </div>
                    </dl>

                    {selected.short_description && (
                      <div className="mt-4">
                        <p className="text-xs font-semibold text-slate-700">Description</p>
                        <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                          {selected.short_description}
                        </p>
                      </div>
                    )}

                    {selected.request_3d_admin_note && (
                      <div className="mt-4 rounded-lg bg-white/70 p-3 text-sm text-slate-700">
                        <p className="text-xs font-semibold">3D request note</p>
                        <p className="mt-1">{selected.request_3d_admin_note}</p>
                      </div>
                    )}

                    <div className="mt-6 flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-center">
                      <button
                        type="button"
                        disabled={requesting3dId === selected.id}
                        onClick={() => setSelected(null)}
                        className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
                      >
                        Close
                      </button>
                      {!selected.request_3d_status && (
                        <button
                          type="button"
                          disabled={requesting3dId === selected.id}
                          onClick={() => handleRequest3d(selected.id)}
                          className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
                        >
                          {requesting3dId === selected.id && (
                            <Loader2 size={14} className="mr-2 inline animate-spin" />
                          )}
                          {requesting3dId === selected.id ? "Requesting..." : "Request a 3D Model"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Product Modal (same page) */}
      {addOpen && (
        <div
          className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          onClick={() => setAddOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="seller-add-product-title"
            className="seller-add-modal portal-dialog-panel portal-dialog-panel--form w-full max-w-[560px] p-4 sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative text-center">
              <h2 id="seller-add-product-title" className="text-2xl font-light tracking-tight text-slate-900">Add Product</h2>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                aria-label="Close Add Product modal"
                className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="mt-5 space-y-4">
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
                <label className="seller-upload-control mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-slate-400 px-4 py-4 text-sm text-slate-600">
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

              <div>
                <label className="block text-xs font-semibold text-slate-700">Description points (optional)</label>
                <textarea
                  rows={4}
                  value={form.description_points}
                  onChange={(e) => setForm({ ...form, description_points: e.target.value })}
                  placeholder={"One point per line\ne.g. 40 hour battery life\ne.g. Foldable design"}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">Specifications (optional)</p>
                {form.specifications.map((spec, index) => (
                  <div key={index} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                    <input value={spec.specification_name || ""} onChange={(e) => setForm((prev) => ({ ...prev, specifications: prev.specifications.map((item, i) => i === index ? { ...item, specification_name: e.target.value } : item) }))} placeholder="Name" className="border-b border-slate-300 bg-transparent py-2 text-sm" />
                    <input value={spec.specification_value || ""} onChange={(e) => setForm((prev) => ({ ...prev, specifications: prev.specifications.map((item, i) => i === index ? { ...item, specification_value: e.target.value } : item) }))} placeholder="Value" className="border-b border-slate-300 bg-transparent py-2 text-sm" />
                    <button type="button" onClick={() => setForm((prev) => ({ ...prev, specifications: prev.specifications.filter((_, i) => i !== index) }))} className="rounded-full border px-3">×</button>
                  </div>
                ))}
                <button type="button" onClick={() => setForm((prev) => ({ ...prev, specifications: [...prev.specifications, { specification_name: "", specification_value: "" }] }))} className="rounded-full border border-slate-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em]">+ Add specification</button>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700">3D model (optional)</p>
                <label className="inline-flex cursor-pointer rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em]">
                  Upload my model
                  <input type="file" accept=".glb,model/gltf-binary" onChange={handleModelFile} className="hidden" />
                </label>
                {form.model_3d_name && (
                  <button type="button" onClick={() => setForm((prev) => ({ ...prev, model_3d: "", model_3d_name: "" }))} className="block t-small">{form.model_3d_name} ×</button>
                )}
              </div>

              {/* Optional 3D Request */}
              <div className="rounded-lg border border-slate-200 bg-transparent p-3">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.request_3d}
                    onChange={(e) => setForm({ ...form, request_3d: e.target.checked, model_3d: e.target.checked ? "" : form.model_3d, model_3d_name: e.target.checked ? "" : form.model_3d_name })}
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

              <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 sm:flex-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || uploadingImages}
                  className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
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
          className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="seller-remove-product-title"
            className="seller-add-modal portal-dialog-panel w-full max-w-[440px] p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative text-center">
              <h3
                id="seller-remove-product-title"
                className="text-xl font-light tracking-tight text-slate-900"
              >
                Remove product?
              </h3>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                aria-label="Close remove product dialog"
                className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>
            <p className="mt-5 text-center text-sm text-slate-700">
              Remove <span className="font-semibold">{deleteTarget.name}</span> from your listings?
              Existing order history will be preserved.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-center">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteProduct}
                className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
              >
                {deleting && <Loader2 size={14} className="mr-2 inline animate-spin" />}
                {deleting ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
