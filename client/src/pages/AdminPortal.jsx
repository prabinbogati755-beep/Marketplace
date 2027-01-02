import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FileText,
  FileWarning,
  Download,
  ChevronDown,
  LayoutDashboard,
  Loader2,
  Package,
  Search,
  ShoppingCart,
  Store,
  Upload,
  UserRound,
  Users,
  X,
  Mail,
  Plus,
  Eye,
  EyeOff,
  RefreshCw,
  Activity,
  ClipboardList,
  History,
  ReceiptText,
} from "lucide-react";
import { upload } from "@vercel/blob/client";

import DashboardShell from "../components/dashboard/DashboardShell";
import HorizontalTableScroll from "../components/common/HorizontalTableScroll";
import HotspotEditor from "../components/3D/HotspotEditor";
import ModelViewer from "../components/3D/ModelViewer";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const NAV_ITEMS = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: Users },
  { id: "products", label: "Products", icon: Package },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "receipts", label: "Receipts", icon: ReceiptText },
  { id: "reports", label: "Reports", icon: FileWarning },
  { id: "activity", label: "Activity Logs", icon: History },
];

const ORDER_STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "placed", label: "Placed" },
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "packed", label: "Packed" },
  { value: "shipped", label: "Shipped" },
  { value: "out_for_delivery", label: "Out for delivery" },
  { value: "delivered", label: "Delivered" },
  { value: "cancelled", label: "Cancelled" },
  { value: "returned", label: "Returned" },
  { value: "refunded", label: "Refunded" },
];

const EMPTY_ADMIN_ACCOUNT_FORM = {
  name: "",
  username: "",
  email: "",
  phone: "",
  password: "",
  confirmPassword: "",
  store_name: "",
  business_address: "",
};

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

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function exportAdminReportsCsv(reports) {
  const rows = [
    ["Date", "Time", "Reporter", "Email", "Target", "Reason", "Message", "Status", "Resolution"],
    ...reports.map((report) => [
      formatDate(report.created_at),
      formatTime(report.created_at),
      report.source === "system" ? "BuyWise delivery monitor" : report.reporter_name || report.reporter_username || "Anonymous",
      report.reporter_email || "",
      report.target_type === "order" ? `Order #${report.target_id}` : report.title || report.target_type,
      report.reason || "",
      report.description || "",
      report.status || "open",
      report.resolution_note || "",
    ]),
  ];
  const csv = rows.map((row) => row.map((value) => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `buywise-admin-reports-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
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
    `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`
  ).join("");
  popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial,sans-serif;color:#131921}h1{font-size:22px;margin:0 0 6px}p{color:#526071}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #d9dee5;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f2f4f7}</style></head><body><h1>${escapeHtml(title)}</h1><p>Generated ${escapeHtml(formatDateTime(new Date()))} · ${rows.length} records</p><table><thead><tr>${columns.map((column) => `<th>${escapeHtml(column)}</th>`).join("")}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`);
  popup.document.close();
  popup.focus();
  window.setTimeout(() => popup.print(), 120);
  return true;
}

function shuffleIds(items) {
  const ids = items.map((item) => item.id);
  for (let index = ids.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [ids[index], ids[randomIndex]] = [ids[randomIndex], ids[index]];
  }
  return ids;
}

function formatTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function getStatusToneClass(value) {
  const status = String(value || "").toLowerCase();
  if (["approved", "active", "ready", "confirmed", "delivered", "paid", "collected", "refunded"].includes(status)) {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (status === "verified") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
  if (status === "fake") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  if ([
    "pending",
    "payment_reported",
    "requested",
    "in_review",
    "in_progress",
    "verification_in_progress",
    "placed",
    "returned",
    "processing",
    "shipped",
    "out_for_delivery",
    "correction_requested",
  ].includes(status)) {
    return "border-amber-200 bg-amber-50 text-amber-700";
  }
  if ([
    "rejected",
    "suspended",
    "declined",
    "cancelled",
    "failed",
    "cod_pin_attempts_exhausted",
  ].includes(status)) {
    return "border-red-200 bg-red-50 text-red-700";
  }
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function StatusBadge({ value, className = "" }) {
  const status = String(value || "").toLowerCase();
  const label = status === "cod_pin_attempts_exhausted"
    ? "PIN failed"
    : status ? status.replace(/_/g, " ") : "Unknown";
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${getStatusToneClass(status)} ${className}`}>
      {label}
    </span>
  );
}

function StatusSelect({ value, options, onChange, disabled = false, label }) {
  return (
    <span className="admin-status-select-wrap" onClick={(event) => event.stopPropagation()}>
      <select
        aria-label={label}
        className={`admin-status-select ${getStatusToneClass(value)}`}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        {options.map((option) => (
          <option key={option} value={option}>{formatStatusLabel(option)}</option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" className="admin-status-select-icon" />
    </span>
  );
}

function canVerifyCodPayment(order) {
  const activeItems = (order.items || []).filter((item) => item.status !== "cancelled");
  if (activeItems.length === 0) return false;
  return activeItems.every((item) =>
    item.status === "delivered" &&
    Boolean(item.cod_driver_confirmed_at)
  );
}

function formatStatusLabel(value) {
  return String(value || "Unknown")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatActivityDetailValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.map(formatActivityDetailValue).join(", ");
  if (typeof value === "object") {
    return Object.entries(value)
      .map(([key, entry]) => `${formatStatusLabel(key)}: ${formatActivityDetailValue(entry)}`)
      .join(" · ");
  }
  return String(value);
}

function getOrderStatusOptions(order) {
  const currentStatus = String(order.status || "");
  const currentItems = order.items || [];
  const canCancel = ["pending", "placed", "confirmed", "processing", "packed"].includes(currentStatus) &&
    currentItems.length > 0 &&
    !currentItems.some((item) => ["shipped", "out_for_delivery", "delivered"].includes(item.status));
  const terminal = ["cancelled", "refunded"].includes(currentStatus);
  const options = ORDER_STATUS_OPTIONS.filter(({ value }) => {
    if (value === currentStatus) return true;
    if (terminal) return false;
    if (value === "cancelled" && !canCancel) return false;
    if (value === "delivered" && order.payment_method === "cash_on_delivery" && !canVerifyCodPayment(order)) return false;
    if (value === "refunded" && order.payment_status !== "collected") return false;
    return true;
  });

  if (currentStatus && !options.some(({ value }) => value === currentStatus)) {
    options.unshift({ value: currentStatus, label: formatStatusLabel(currentStatus) });
  }
  return options;
}

function getCodPaymentOptions(order) {
  const currentStatus = String(order.payment_status || "pending");
  if (currentStatus === "pending") {
    const options = [{ value: "pending", label: "Pending" }];
    if (order.status === "delivered" && canVerifyCodPayment(order)) {
      options.push({ value: "collected", label: "Collected" });
    }
    return options;
  }
  if (currentStatus === "collected") {
    return [
      { value: "collected", label: "Collected" },
      { value: "refunded", label: "Refunded" },
    ];
  }
  return [{ value: currentStatus, label: formatStatusLabel(currentStatus) }];
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export default function AdminPortal() {
  const { token, user } = useAuth();
  const showToast = useToast();

  const [section, setSection] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Data collections
  const [overview, setOverview] = useState(null);
  const [usersData, setUsersData] = useState({ users: [], total: 0, page: 1, limit: 10 });
  const [exportUsers, setExportUsers] = useState([]);
  const [sellerApplications, setSellerApplications] = useState([]);
  const [products, setProducts] = useState([]);
  const [savingProductVerification, setSavingProductVerification] = useState({});
  const [requests3d, setRequests3d] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState("");
  const [savingOrderFields, setSavingOrderFields] = useState({});
  const [codReceipts, setCodReceipts] = useState([]);
  const [codReceiptsError, setCodReceiptsError] = useState("");
  const [reports, setReports] = useState([]);
  const [reportsError, setReportsError] = useState("");
  const [reportSearch, setReportSearch] = useState("");
  const [reportStatuses, setReportStatuses] = useState({});
  const [reportResolutionNotes, setReportResolutionNotes] = useState({});
  const [reportSavingId, setReportSavingId] = useState(null);
  const [logs, setLogs] = useState({ audit_logs: [], activity_logs: [] });
  const [activitySearch, setActivitySearch] = useState("");
  const [activityReportOpen, setActivityReportOpen] = useState(false);
  const [activityReportSearch, setActivityReportSearch] = useState("");
  const [activityHistoryActor, setActivityHistoryActor] = useState("");
  const [activityRefreshing, setActivityRefreshing] = useState(false);
  const [activityError, setActivityError] = useState("");

  // Filters & selection
  const [userSearch, setUserSearch] = useState("");
  const [userRole, setUserRole] = useState("all");
  const [userPage, setUserPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedSellerApplication, setSelectedSellerApplication] = useState(null);
  const [accountDropdownOpen, setAccountDropdownOpen] = useState(false);
  const [accountDialog, setAccountDialog] = useState(null);
  const [accountForm, setAccountForm] = useState(EMPTY_ADMIN_ACCOUNT_FORM);
  const [accountSaving, setAccountSaving] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [showAccountPassword, setShowAccountPassword] = useState(false);
  const [showAccountConfirmPassword, setShowAccountConfirmPassword] = useState(false);
  const [resetLookup, setResetLookup] = useState("");
  const [resetUser, setResetUser] = useState(null);
  const [resetSearching, setResetSearching] = useState(false);
  const [resetSaving, setResetSaving] = useState(false);
  const [resetForm, setResetForm] = useState({ password: "", confirmPassword: "", reason: "" });
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [showResetConfirmPassword, setShowResetConfirmPassword] = useState(false);
  const accountDropdownRef = useRef(null);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [brokenImageUrls, setBrokenImageUrls] = useState(() => new Set());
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
    setFeaturedOrder(shuffleIds(products));
  }, [products]);

  useEffect(() => {
    if (products.length === 0) return undefined;
    const timer = window.setInterval(() => {
      setFeaturedOrder(shuffleIds(products));
    }, 120_000);
    return () => window.clearInterval(timer);
  }, [products]);

  const [productSearch, setProductSearch] = useState("");
  const [sellerFilter, setSellerFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const productDetailDialogRef = useRef(null);

  const [reqSearch, setReqSearch] = useState("");
  const [selectedReq, setSelectedReq] = useState(null);
  const [reqForm, setReqForm] = useState({
    status: "requested",
    admin_note: "",
    model_url: "",
    model_object_key: "",
    model_hotspots: [],
  });
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [savingReq, setSavingReq] = useState(false);
  const [hotspotEditorOpen, setHotspotEditorOpen] = useState(false);

  const [orderSearch, setOrderSearch] = useState("");
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Confirmation modal for destructive/reasoned actions
  const [confirmState, setConfirmState] = useState(null);
  const [confirmReason, setConfirmReason] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);

  function markImageBroken(url) {
    if (!url) return;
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

  const loadCore = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const [ov, prods, reqs, ords, applications] = await Promise.all([
        api("/api/admin/overview"),
        api("/api/admin/products?include_deleted=1"),
        api("/api/admin/3d-requests"),
        api("/api/admin/orders"),
        api("/api/admin/sellers?status=pending"),
      ]);
      const [activityData, reportData] = await Promise.all([
        api("/api/admin/logs"),
        api("/api/admin/reports"),
      ]);
      setOverview(ov);
      setProducts(Array.isArray(prods) ? prods : []);
      setRequests3d(Array.isArray(reqs) ? reqs : []);
      setOrders(Array.isArray(ords) ? ords : []);
      setSellerApplications(Array.isArray(applications) ? applications : []);
      setLogs(activityData || { audit_logs: [], activity_logs: [] });
      setActivityError("");
      setReports(Array.isArray(reportData) ? reportData : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [api, token]);

  useEffect(() => {
    if (section !== "reports" || !token) return;
    let active = true;
    Promise.all([
      api("/api/admin/users?paginated=1&page=1&limit=100"),
      api("/api/admin/receipts"),
    ]).then(([usersRes, receiptsRes]) => {
      if (!active) return;
      setExportUsers(Array.isArray(usersRes?.users) ? usersRes.users : []);
      setCodReceipts(Array.isArray(receiptsRes) ? receiptsRes : []);
    }).catch((err) => {
      if (active) showToast(err.message || "Could not load report export data.", "error");
    });
    return () => { active = false; };
  }, [api, section, showToast, token]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    const refreshSellerApplications = async () => {
      try {
        const data = await api("/api/admin/sellers?status=pending");
        if (active) setSellerApplications(Array.isArray(data) ? data : []);
      } catch (err) {
        if (active) console.error("Refresh seller applications failed:", err);
      }
    };
    window.addEventListener("focus", refreshSellerApplications);
    return () => {
      active = false;
      window.removeEventListener("focus", refreshSellerApplications);
    };
  }, [api, token]);

  const loadActivityLogs = useCallback(async () => {
    if (!token) return;
    setActivityRefreshing(true);
    setActivityError("");
    try {
      const data = await api("/api/admin/logs");
      setLogs(data || { audit_logs: [], activity_logs: [] });
    } catch (err) {
      setActivityError(err.message || "Could not refresh activity.");
    } finally {
      setActivityRefreshing(false);
    }
  }, [api, token]);

  const loadAdminOrders = useCallback(async () => {
    try {
      const data = await api("/api/admin/orders");
      const nextOrders = Array.isArray(data) ? data : [];
      setOrders(nextOrders);
      setSelectedOrder((current) =>
        current ? nextOrders.find((order) => order.id === current.id) || current : null
      );
      setOrdersError("");
    } catch (err) {
      setOrdersError(err.message || "Could not refresh orders.");
    }
  }, [api]);

  const updateOrderField = useCallback(async (order, field, value) => {
    const key = `${order.id}:${field}`;
    setSavingOrderFields((current) => ({ ...current, [key]: true }));
    try {
      const isOrderStatus = field === "status";
      const updatedOrder = await api(`/api/admin/orders/${order.id}/${isOrderStatus ? "status" : "payment-status"}`, {
        method: "PATCH",
        body: JSON.stringify(isOrderStatus ? { status: value } : { payment_status: value }),
      });
      setOrders((current) => current.map((item) =>
        item.id === order.id ? { ...item, ...updatedOrder } : item
      ));
      showToast(isOrderStatus ? "Order status updated." : "Payment status updated.", "success");
      await loadAdminOrders();
    } catch (err) {
      showToast(err.message || "Could not update this order.", "error");
    } finally {
      setSavingOrderFields((current) => {
        const next = { ...current };
        delete next[key];
        return next;
      });
    }
  }, [api, loadAdminOrders, showToast]);

  const loadReports = useCallback(async () => {
    try {
      const data = await api("/api/admin/reports");
      setReports(Array.isArray(data) ? data : []);
      setReportsError("");
    } catch (err) {
      setReportsError(err.message || "Could not refresh reports.");
    }
  }, [api]);

  const loadCodReceipts = useCallback(async () => {
    try {
      const data = await api("/api/admin/receipts");
      setCodReceipts(Array.isArray(data) ? data : []);
      setCodReceiptsError("");
    } catch (err) {
      setCodReceiptsError(err.message || "Could not load COD receipts.");
    }
  }, [api]);

  const loadUsers = useCallback(async () => {
    if (!token) return;
    try {
      const params = new URLSearchParams({
        paginated: "1",
        page: String(userPage),
        limit: "10",
      });
      if (userSearch.trim()) params.set("search", userSearch.trim());
      if (userRole !== "all") params.set("role", userRole);
      const res = await api(`/api/admin/users?${params.toString()}`);
      setUsersData(res);
    } catch (err) {
      showToast(err.message, "error");
    }
  }, [api, showToast, token, userPage, userRole, userSearch]);

  useEffect(() => {
    if (section !== "overview") return undefined;
    const refresh = () => loadCore();
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
    };
  }, [loadActivityLogs, loadCore, section]);

  useEffect(() => {
    if (section !== "orders") return undefined;
    Promise.resolve().then(loadAdminOrders);
    return undefined;
  }, [loadAdminOrders, section]);

  useEffect(() => {
    if (section !== "reports") return undefined;
    Promise.resolve().then(loadReports);
    return undefined;
  }, [loadReports, section]);

  useEffect(() => {
    if (section !== "receipts") return undefined;
    Promise.resolve().then(loadCodReceipts);
    return undefined;
  }, [loadCodReceipts, section]);

  useEffect(() => {
    Promise.resolve().then(() => {
      loadUsers();
    });
  }, [loadUsers]);

  function selectRequest(r) {
    setSelectedReq(r);
    setHotspotEditorOpen(false);
    if (r) {
      setReqForm({
        status: r.status || "requested",
        admin_note: r.admin_note || "",
        model_url: r.model_url || "",
        model_object_key: r.model_object_key || "",
        model_hotspots: Array.isArray(r.model_hotspots) ? r.model_hotspots : [],
      });
    }
  }

  useEffect(() => {
    if (!selectedReq) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !savingReq && !uploadingGlb) {
        if (hotspotEditorOpen) setHotspotEditorOpen(false);
        else setSelectedReq(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedReq, savingReq, uploadingGlb, hotspotEditorOpen]);

  useEffect(() => {
    if (!selectedUser) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !confirmState) setSelectedUser(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedUser, confirmState]);

  useEffect(() => {
    if (!selectedSellerApplication) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !confirmState) setSelectedSellerApplication(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedSellerApplication, confirmState]);

  useEffect(() => {
    if (!activityHistoryActor) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setActivityHistoryActor("");
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activityHistoryActor]);

  useEffect(() => {
    if (!activityReportOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setActivityReportOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activityReportOpen]);

  useEffect(() => {
    if (!accountDropdownOpen) return undefined;
    const handlePointerDown = (event) => {
      if (!accountDropdownRef.current?.contains(event.target)) setAccountDropdownOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setAccountDropdownOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountDropdownOpen]);

  useEffect(() => {
    if (!accountDialog) return undefined;
    const handleKeyDown = (event) => {
      if (
        event.key === "Escape" &&
        !accountSaving &&
        !resetSaving &&
        !resetSearching
      ) {
        setAccountDialog(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [accountDialog, accountSaving, resetSaving, resetSearching]);

  useEffect(() => {
    if (!selectedProduct) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape" && !confirmState) setSelectedProduct(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedProduct, confirmState]);

  useEffect(() => {
    if (selectedProduct) productDetailDialogRef.current?.scrollTo({ top: 0 });
  }, [selectedProduct]);

  useEffect(() => {
    if (!selectedOrder) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSelectedOrder(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedOrder]);

  async function handleExportCsv(path, filename) {
    setExportingCsv(true);
    try {
      const res = await fetch(path, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "CSV export failed.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast("CSV exported.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setExportingCsv(false);
    }
  }

  async function handleExportUsersCsv() {
    const params = new URLSearchParams();
    if (userSearch.trim()) params.set("search", userSearch.trim());
    if (userRole !== "all") params.set("role", userRole);
    const qs = params.toString();
    const dateTag = new Date().toISOString().slice(0, 10);
    await handleExportCsv(
      `/api/admin/exports/users.csv${qs ? `?${qs}` : ""}`,
      `buywise-users-${dateTag}.csv`
    );
  }

  function downloadReportsPdf() {
    if (reports.length === 0) {
      showToast("There are no reports to export.", "error");
      return;
    }
    const popup = window.open("", "_blank");
    if (!popup) {
      showToast("Allow pop-ups to save the report as PDF.", "error");
      return;
    }
    const rows = reports.map((report, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(formatDateTime(report.created_at))}</td>
        <td>${escapeHtml(report.source === "system" ? "BuyWise delivery monitor" : report.reporter_name || report.reporter_username || "Anonymous")}</td>
        <td>${escapeHtml(report.target_type === "order" ? `Order #${report.target_id}` : report.title || report.target_type)}</td>
        <td>${escapeHtml(report.reason || "—")}</td>
        <td>${escapeHtml(report.description || "—")}</td>
        <td>${escapeHtml(report.status || "open")}</td>
      </tr>`).join("");
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>BuyWise Reports</title><style>@page{size:A4 landscape;margin:12mm}body{font:12px Arial,sans-serif;color:#131921}h1{font-size:22px;margin:0 0 6px}p{color:#526071}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{border:1px solid #d9dee5;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#f2f4f7}</style></head><body><h1>BuyWise Reports</h1><p>Generated ${escapeHtml(formatDateTime(new Date()))} · ${reports.length} records</p><table><thead><tr><th>S.N.</th><th>Date</th><th>Reporter</th><th>Target</th><th>Reason</th><th>Message</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table></body></html>`);
    popup.document.close();
    popup.focus();
    window.setTimeout(() => popup.print(), 120);
  }

  function downloadActivityReport(format) {
    const rows = filteredActivityReportRows;
    if (rows.length === 0) {
      showToast("There are no matching activity records to export.", "error");
      return;
    }

    const generatedAt = formatDateTime(new Date());
    const dateTag = new Date().toISOString().slice(0, 10);
    const searchTag = activityReportSearch.trim().toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const filename = `buywise-activity-report${searchTag ? `-${searchTag}` : ""}-${dateTag}`;
    const itemLabel = (item) => item.entityType
      ? `${item.entityType}${item.entityId ? ` #${item.entityId}` : ""}`
      : "No related item";
    const actionLabel = (item) => String(item.action || "Activity").replaceAll("_", " ");
    const detailsLabel = (item) => item.details
      ? formatActivityDetailValue(item.details)
      : "—";

    if (format === "txt") {
      const reportText = [
        "BuyWise Activity Report",
        `Generated: ${generatedAt}`,
        `Search: ${activityReportSearch.trim() || "All activity"}`,
        `Records: ${rows.length}`,
        "",
        ...rows.flatMap((item, index) => [
          `${index + 1}. ${formatDateTime(item.createdAt)} | ${item.actor} (${item.actorRole})`,
          `   Source: ${item.source}`,
          `   Action: ${actionLabel(item)}`,
          `   Item: ${itemLabel(item)}`,
          `   Reason: ${item.reason || "—"}`,
          `   Details: ${detailsLabel(item)}`,
          "",
        ]),
      ].join("\n");
      const url = URL.createObjectURL(new Blob([reportText], { type: "text/plain;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `${filename}.txt`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Activity report downloaded as TXT.", "success");
      return;
    }

    const tableRows = rows.map((item, index) => `
      <tr>
        <td>${index + 1}</td>
        <td>${escapeHtml(formatDateTime(item.createdAt))}</td>
        <td>${escapeHtml(item.actor)}<br><small>${escapeHtml(item.actorRole)}</small></td>
        <td>${escapeHtml(item.source)}<br><strong>${escapeHtml(actionLabel(item))}</strong></td>
        <td>${escapeHtml(itemLabel(item))}${item.reason ? `<br><small>Reason: ${escapeHtml(item.reason)}</small>` : ""}</td>
        <td>${escapeHtml(detailsLabel(item))}</td>
      </tr>`).join("");
    const reportHtml = `<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8">
          <title>${escapeHtml(filename)}</title>
          <style>
            @page { size: A4 landscape; margin: 12mm; }
            body { color: #131921; font: 12px Arial, sans-serif; }
            h1 { margin: 0 0 6px; font-size: 22px; }
            p { margin: 4px 0; color: #526071; }
            table { width: 100%; margin-top: 18px; border-collapse: collapse; table-layout: fixed; }
            th, td { padding: 8px; border: 1px solid #d9dee5; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
            th { background: #f2f4f7; }
            th:nth-child(1) { width: 15%; }
            th:nth-child(2) { width: 15%; }
            th:nth-child(3) { width: 20%; }
            th:nth-child(4) { width: 18%; }
            small { color: #5d6878; }
            tr { break-inside: avoid; }
          </style>
        </head>
        <body>
          <h1>BuyWise Activity Report</h1>
          <p>Generated: ${escapeHtml(generatedAt)} · Search: ${escapeHtml(activityReportSearch.trim() || "All activity")} · Records: ${rows.length}</p>
          <table>
            <thead><tr><th>S.N.</th><th>Date</th><th>Actor</th><th>Source / action</th><th>Item</th><th>Details</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>
        </body>
      </html>`;
    const printWindow = window.open("", "_blank", "width=1000,height=800");
    if (!printWindow) {
      showToast("Allow pop-ups to save the activity report as PDF.", "error");
      return;
    }
    printWindow.document.open();
    printWindow.document.write(reportHtml);
    printWindow.document.close();
    window.setTimeout(() => {
      if (!printWindow.closed) {
        printWindow.focus();
        printWindow.print();
      }
    }, 300);
    showToast("Choose Save as PDF in the print dialog.", "success");
  }

  async function updateReport(report) {
    const status = reportStatuses[report.id] || report.status || "open";
    const isCancellationRequest =
      report.reason === "Order cancellation request" && report.target_type === "order";
    const resolutionNote = String(
      reportResolutionNotes[report.id] ?? report.resolution_note ?? ""
    ).trim();
    if (["resolved", "dismissed"].includes(status) && !resolutionNote) {
      showToast("Add a resolution note before closing a report.", "error");
      return;
    }

    setReportSavingId(report.id);
    try {
      const updated = await api(`/api/admin/reports/${report.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, resolution_note: resolutionNote }),
      });
      setReports((current) =>
        current.map((item) => item.id === report.id ? { ...item, ...updated } : item)
      );
      showToast(
        isCancellationRequest && status === "resolved"
          ? "Cancellation approved. Order records were updated."
          : isCancellationRequest && status === "dismissed"
            ? "Cancellation request declined."
            : "Report updated.",
        "success"
      );
    } catch (err) {
      showToast(err.message || "Could not update report.", "error");
    } finally {
      setReportSavingId(null);
    }
  }

  async function handleGlbUpload(event) {
    const file = event.target.files?.[0];
    if (!file || !selectedReq) return;
    if (!file.name.toLowerCase().endsWith(".glb")) {
      showToast("Only .glb 3D model files are supported.", "error");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      showToast("3D model must be under 25 MB.", "error");
      return;
    }
    setUploadingGlb(true);
    try {
      const blob = await upload(
        `product-3d/product-${selectedReq.product_id}/${file.name}`,
        file,
        {
          access: "public",
          handleUploadUrl: "/api/uploads/blob-token",
          headers: { Authorization: `Bearer ${token}` },
          clientPayload: JSON.stringify({ kind: "model_3d" }),
          multipart: true,
        }
      );
      setReqForm((prev) => ({
        ...prev,
        model_url: blob.url,
        model_object_key: `vercel_blob:${blob.pathname}`,
        model_hotspots: [],
      }));
      setHotspotEditorOpen(true);
      showToast("3D model (.glb) uploaded.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setUploadingGlb(false);
      event.target.value = "";
    }
  }

  async function handleSave3dRequest(overrideStatus) {
    if (!selectedReq) return;
    const nextStatus = overrideStatus || reqForm.status;
    if (
      nextStatus === "ready" &&
      (!reqForm.model_hotspots.length ||
        reqForm.model_hotspots.some(
          (hotspot) => !hotspot.title?.trim() || !hotspot.description?.trim()
        ))
    ) {
      showToast("Generate at least one point and add a description to every feature before publishing.", "error");
      setHotspotEditorOpen(true);
      return;
    }

    setSavingReq(true);
    try {
      await api(`/api/admin/3d-requests/${selectedReq.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          admin_note: reqForm.admin_note,
          model_url: reqForm.model_url,
          model_object_key: reqForm.model_object_key,
          model_hotspots: reqForm.model_hotspots,
        }),
      });
      showToast(`3D request updated to ${nextStatus.replace(/_/g, " ")}.`, "success");
      setHotspotEditorOpen(false);
      setSelectedReq(null);
      await loadCore();
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSavingReq(false);
    }
  }

  async function runConfirmedAction() {
    if (!confirmState) return;
    if (confirmState.requireReason && !confirmReason.trim()) {
      showToast("Please enter a reason.", "error");
      return;
    }
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm(confirmReason.trim());
      setConfirmState(null);
      setConfirmReason("");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setConfirmBusy(false);
    }
  }

  function openAccountDialog(type) {
    setAccountDropdownOpen(false);
    setAccountDialog(type);
    setAccountError("");
    setAccountForm(EMPTY_ADMIN_ACCOUNT_FORM);
    setShowAccountPassword(false);
    setShowAccountConfirmPassword(false);
    setResetLookup("");
    setResetUser(null);
    setResetForm({ password: "", confirmPassword: "", reason: "" });
    setShowResetPassword(false);
    setShowResetConfirmPassword(false);
  }

  function closeAccountDialog() {
    if (accountSaving || resetSaving || resetSearching) return;
    setAccountDialog(null);
    setAccountError("");
    setAccountForm(EMPTY_ADMIN_ACCOUNT_FORM);
    setShowAccountPassword(false);
    setShowAccountConfirmPassword(false);
    setResetUser(null);
    setResetForm({ password: "", confirmPassword: "", reason: "" });
    setShowResetPassword(false);
    setShowResetConfirmPassword(false);
  }

  async function handleCreateAccountSubmit(event) {
    event.preventDefault();
    if (!["customer", "seller", "delivery", "admin"].includes(accountDialog)) return;
    if (accountForm.password !== accountForm.confirmPassword) {
      setAccountError("The passwords do not match.");
      return;
    }

    setAccountSaving(true);
    setAccountError("");
    try {
      const created = await api("/api/admin/accounts", {
        method: "POST",
        body: JSON.stringify({
          role: accountDialog,
          name: accountForm.name,
          username: accountDialog === "customer" ? undefined : accountForm.username,
          email: accountForm.email,
          phone: accountForm.phone,
          password: accountForm.password,
          store_name: accountForm.store_name,
          business_address: accountForm.business_address,
        }),
      });
      const successMessage = accountDialog === "seller"
        ? `Seller ID ${created.username} created and sent for review.`
        : accountDialog === "customer"
          ? "Customer account created. The customer can sign in with their email address."
          : `${formatStatusLabel(accountDialog)} account ${created.username} created.`;
      showToast(successMessage, "success");
      setUserRole(accountDialog);
      setUserSearch(created.username);
      setUserPage(1);
      setAccountDialog(null);
      setAccountForm(EMPTY_ADMIN_ACCOUNT_FORM);
      await loadCore();
    } catch (err) {
      setAccountError(err.message || "Could not create the account.");
    } finally {
      setAccountSaving(false);
    }
  }

  async function handlePasswordResetSearch(event) {
    event.preventDefault();
    const identifier = resetLookup.trim();
    if (!identifier) {
      setAccountError("Enter an email address or phone number.");
      return;
    }
    const params = new URLSearchParams();
    params.set(identifier.includes("@") ? "email" : "phone", identifier);
    setResetSearching(true);
    setAccountError("");
    setResetUser(null);
    try {
      const found = await api(`/api/admin/users/lookup?${params.toString()}`);
      setResetUser(found);
      setResetForm({ password: "", confirmPassword: "", reason: "" });
      setShowResetPassword(false);
      setShowResetConfirmPassword(false);
    } catch (err) {
      setAccountError(err.message || "Could not find the account.");
    } finally {
      setResetSearching(false);
    }
  }

  async function handlePasswordResetSubmit(event) {
    event.preventDefault();
    if (!resetUser) return;
    if (resetForm.password !== resetForm.confirmPassword) {
      setAccountError("The passwords do not match.");
      return;
    }
    setResetSaving(true);
    setAccountError("");
    try {
      const result = await api(`/api/admin/users/${resetUser.id}/password`, {
        method: "PATCH",
        body: JSON.stringify({
          password: resetForm.password,
          reason: resetForm.reason,
          lookup_email: resetLookup.includes("@") ? resetLookup.trim() : "",
          lookup_phone: resetLookup.includes("@") ? "" : resetLookup.trim(),
        }),
      });
      if (result.email_notification?.sent === false) {
        showToast(`Password reset, but email notification failed: ${result.email_notification.reason || "delivery unavailable"}`, "error");
      } else {
        showToast(`Password reset for ${resetUser.username}.`, "success");
      }
      setAccountDialog(null);
      setResetUser(null);
      setResetForm({ password: "", confirmPassword: "", reason: "" });
      await loadCore();
    } catch (err) {
      setAccountError(err.message || "Could not reset the password.");
    } finally {
      setResetSaving(false);
    }
  }

  function changeUserStatus(targetUser, nextStatus) {
    if (!targetUser || nextStatus === targetUser.status || targetUser.id === user?.id) return;

    const saveStatus = async (reason) => {
      const updated = await api(`/api/admin/users/${targetUser.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, reason }),
      });
      setSelectedUser((current) =>
        current?.id === targetUser.id ? { ...current, ...updated } : current
      );
      showToast(`User ${nextStatus}.`, "success");
      await Promise.all([loadUsers(), loadCore()]);
    };

    if (nextStatus === "suspended") {
      setConfirmState({
        title: `Suspend ${targetUser.name}?`,
        requireReason: true,
        onConfirm: saveStatus,
      });
      return;
    }

    saveStatus("").catch((err) => showToast(err.message || "Could not update user status.", "error"));
  }

  function changeProductStatus(targetProduct, nextStatus) {
    if (!targetProduct || targetProduct.is_deleted) return;
    const actionByStatus = {
      approved: "approve",
      rejected: "reject",
      correction_requested: "request_correction",
      suspended: "suspend",
      removed: "remove",
    };
    const action = actionByStatus[nextStatus];
    if (!action || nextStatus === targetProduct.status) return;

    const saveStatus = async (reason) => {
      const updated = await api(`/api/admin/products/${targetProduct.id}/moderate`, {
        method: "PATCH",
        body: JSON.stringify({ action, reason }),
      });
      setSelectedProduct((current) =>
        current?.id === targetProduct.id ? { ...current, ...updated } : current
      );
      setProducts((current) =>
        current.map((product) => product.id === targetProduct.id
          ? { ...product, ...updated }
          : product)
      );
      showToast(`Product status updated to ${formatStatusLabel(nextStatus)}.`, "success");
      await loadCore();
    };

    if (["rejected", "correction_requested", "suspended", "removed"].includes(nextStatus)) {
      setConfirmState({
        title: nextStatus === "removed"
          ? `Remove ${targetProduct.name}? It will be hidden from the store while order history is preserved.`
          : `${formatStatusLabel(nextStatus)} ${targetProduct.name}?`,
        requireReason: true,
        onConfirm: saveStatus,
      });
      return;
    }

    saveStatus("").catch((err) => showToast(err.message || "Could not update product status.", "error"));
  }

  async function reviewSellerApplication(application, action, reason = "") {
    try {
      const result = await api(`/api/admin/sellers/${application.id}/review`, {
        method: "PATCH",
        body: JSON.stringify({ action, reason }),
      });
      setSelectedSellerApplication(null);
      showToast(
        action === "approve" && result.seller_login_id
          ? `Seller approved. Seller ID: ${result.seller_login_id}.`
          : `Seller application ${action === "approve" ? "approved" : "rejected"}.`,
        "success"
      );
      await Promise.all([loadUsers(), loadCore()]);
    } catch (err) {
      showToast(err.message || "Could not update the seller application.", "error");
    }
  }

  async function changeProductVerificationStatus(targetProduct, nextStatus) {
    if (
      !targetProduct ||
      !["fake", "verification_in_progress", "verified"].includes(nextStatus) ||
      nextStatus === targetProduct.verification_status ||
      savingProductVerification[targetProduct.id]
    ) {
      return;
    }

    setSavingProductVerification((current) => ({ ...current, [targetProduct.id]: true }));
    try {
      const updated = await api(`/api/admin/products/${targetProduct.id}/verification-status`, {
        method: "PATCH",
        body: JSON.stringify({ verification_status: nextStatus }),
      });
      setProducts((current) =>
        current.map((product) => product.id === targetProduct.id
          ? { ...product, ...updated }
          : product)
      );
      setSelectedProduct((current) =>
        current?.id === targetProduct.id ? { ...current, ...updated } : current
      );
      showToast(`Customer badge changed to ${formatStatusLabel(nextStatus)}.`, "success");
    } catch (err) {
      showToast(err.message || "Could not update the customer badge.", "error");
    } finally {
      setSavingProductVerification((current) => {
        const next = { ...current };
        delete next[targetProduct.id];
        return next;
      });
    }
  }

  const filteredProducts = useMemo(() => {
    const needle = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch = !needle ||
        String(p.name || "").toLowerCase().includes(needle) ||
        String(p.seller_name || "").toLowerCase().includes(needle) ||
        String(p.category || "").toLowerCase().includes(needle);
      return matchesSearch &&
        (sellerFilter === "all" || p.seller_name === sellerFilter) &&
        (categoryFilter === "all" || p.category === categoryFilter) &&
        (statusFilter === "all" || p.status === statusFilter);
    });
  }, [products, productSearch, sellerFilter, categoryFilter, statusFilter]);

  const filteredRequests = useMemo(() => {
    const needle = reqSearch.trim().toLowerCase();
    return requests3d.filter((r) => {
      if (!needle) return true;
      return (
        String(r.product_name || "").toLowerCase().includes(needle) ||
        String(r.seller_name || "").toLowerCase().includes(needle) ||
        String(r.seller_email || "").toLowerCase().includes(needle)
      );
    });
  }, [requests3d, reqSearch]);

  const filteredOrders = useMemo(() => {
    const needle = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (!needle) return true;
      return (
        String(o.id).includes(needle) ||
        String(o.customer_name || "").toLowerCase().includes(needle) ||
        String(o.customer_email || "").toLowerCase().includes(needle)
      );
    });
  }, [orders, orderSearch]);

  const activityRows = useMemo(() => [
    ...(logs.activity_logs || []).map((item) => ({
      id: `activity-${item.id}`,
      source: "Activity log",
      actor: item.actor_username || "Unknown",
      actorRole: item.actor_role || "—",
      action: item.action,
      entityType: item.entity_type,
      entityId: item.entity_id,
      reason: "",
      details: item.details,
      createdAt: item.created_at,
    })),
    ...(logs.audit_logs || []).map((item) => ({
      id: `audit-${item.id}`,
      source: "Admin audit",
      actor: item.admin_username || "Admin",
      actorRole: "admin",
      action: item.action,
      entityType: item.target_type,
      entityId: item.target_id,
      reason: item.reason,
      details: item.metadata,
      createdAt: item.created_at,
    })),
  ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)), [logs]);

  const filteredActivityRows = useMemo(() => {
    const needle = activitySearch.trim().toLowerCase();
    if (!needle) return activityRows;
    return activityRows.filter((item) =>
      [
        item.actor,
        item.actorRole,
        item.action,
        item.entityType,
        item.entityId,
        item.reason,
        JSON.stringify(item.details || ""),
      ].join(" ").toLowerCase().includes(needle)
    );
  }, [activityRows, activitySearch]);

  const featuredProducts = useMemo(() => {
    const byId = new Map(products.map((item) => [item.id, item]));
    return featuredOrder.map((id) => byId.get(id)).filter(Boolean).slice(0, 9);
  }, [featuredOrder, products]);

  const filteredReports = useMemo(() => {
    const needle = reportSearch.trim().toLowerCase();
    if (!needle) return reports;
    return reports.filter((report) => [
      report.reporter_name,
      report.reporter_username,
      report.reporter_email,
      report.target_type,
      report.target_id,
      report.title,
      report.reason,
      report.description,
      report.order_products,
      report.order_status,
      report.status,
      report.resolution_note,
      report.source,
    ].filter(Boolean).join(" ").toLowerCase().includes(needle));
  }, [reports, reportSearch]);

  const adminBadgeCounts = useMemo(() => {
    const pendingSellerCount = sellerApplications.filter((application) => application.status === "pending").length;
    const pendingProductCount = products.filter((product) => product.status === "pending").length;
    const pending3dCount = requests3d.filter((request) =>
      ["requested", "in_review", "in_progress"].includes(request.status)
    ).length;
    return {
      users: pendingSellerCount,
      products: pendingProductCount + pending3dCount,
      orders: orders.filter((order) => ["pending", "placed"].includes(order.status)).length,
      receipts: orders.filter((order) =>
        order.payment_method === "cash_on_delivery" &&
        order.status === "delivered" &&
        order.payment_status === "pending"
      ).length,
      reports: reports.filter((report) => ["open", "investigating"].includes(report.status)).length +
        pendingSellerCount,
    };
  }, [orders, products, reports, requests3d, sellerApplications]);

  const reportSearchNeedle = activityReportSearch.trim().toLowerCase();
  const filteredActivityReportRows = !reportSearchNeedle
    ? activityRows
    : activityRows.filter((item) =>
      [
        item.actor,
        item.actorRole,
        item.action,
        item.entityType,
        item.entityId,
        item.reason,
        JSON.stringify(item.details || ""),
      ].join(" ").toLowerCase().includes(reportSearchNeedle)
    );

  const actorHistoryRows = useMemo(() => {
    if (!activityHistoryActor) return [];
    const actor = activityHistoryActor.toLowerCase();
    return activityRows.filter((item) => item.actor.toLowerCase() === actor);
  }, [activityHistoryActor, activityRows]);

  const adminExportOptions = useMemo(() => [
    {
      label: "Dashboard",
      detail: "Overview metrics and current totals",
      columns: ["Metric", "Value"],
      rows: [
        ["Users", overview?.users?.total ?? 0],
        ["Sellers", overview?.sellers?.total ?? 0],
        ["Customers", overview?.customers?.total ?? 0],
        ["Orders", orders.length],
      ],
    },
    {
      label: "Users",
      detail: "User accounts, roles and statuses",
      columns: ["ID", "Name", "Email", "Phone", "Role", "Status"],
      rows: exportUsers.map((item) => [item.id, item.name, item.email, item.phone, item.role, item.status]),
    },
    {
      label: "Products",
      detail: "Marketplace product catalog",
      columns: ["ID", "Name", "Seller", "Category", "Price", "Stock", "Status"],
      rows: products.map((item) => [item.id, item.name, item.seller_name, item.category, item.price, item.stock, item.status]),
    },
    {
      label: "3D requests",
      detail: "Product 3D model requests",
      columns: ["ID", "Product", "Seller", "Status", "Requested"],
      rows: requests3d.map((item) => [item.id, item.product_name, item.seller_name, item.status, formatDateTime(item.requested_at)]),
    },
    {
      label: "Orders",
      detail: "Marketplace orders and payment statuses",
      columns: ["ID", "Customer", "Items", "Status", "Payment", "Total", "Date"],
      rows: orders.map((item) => [item.id, item.customer_name || item.ship_receiver_name, (item.items || []).map((entry) => entry.product_name).join(", "), item.status, item.payment_status, item.total, formatDateTime(item.created_at)]),
    },
    {
      label: "Receipts",
      detail: "COD delivery and collection records",
      columns: ["Order", "Product", "Seller", "Customer", "Payment", "Item status"],
      rows: codReceipts.map((item) => [item.order_id, item.product_name, item.seller_name, item.customer_name, item.payment_status, item.item_status]),
    },
    {
      label: "Reports",
      detail: "Customer and system report records",
      columns: ["Date", "Reporter", "Target", "Reason", "Message", "Status"],
      rows: reports.map((item) => [formatDateTime(item.created_at), item.reporter_name || item.reporter_username || "Anonymous", item.target_type === "order" ? `Order #${item.target_id}` : item.title || item.target_type, item.reason, item.description, item.status]),
    },
    {
      label: "Activity",
      detail: "System activity and audit records",
      columns: ["Date", "Actor", "Role", "Action", "Item", "Reason", "Details"],
      rows: activityRows.map((item) => [formatDateTime(item.createdAt), item.actor, item.actorRole, item.action, item.entityType ? `${item.entityType}${item.entityId ? ` #${item.entityId}` : ""}` : "", item.reason, item.details ? formatActivityDetailValue(item.details) : ""]),
    },
    {
      label: "Seller applications",
      detail: "Pending seller applications",
      columns: ["ID", "Applicant", "Store", "Email", "Phone", "Status", "Submitted"],
      rows: sellerApplications.map((item) => [item.id, item.applicant_name || item.username, item.store_name, item.contact_email || item.user_email, item.contact_phone, item.status, formatDateTime(item.created_at)]),
    },
  ], [activityRows, codReceipts, exportUsers, orders, overview, products, reports, requests3d, sellerApplications]);

  const userTotalPages = Math.max(1, Math.ceil((usersData.total || 0) / (usersData.limit || 10)));
  const pageTitle =
    section === "requests3d"
      ? "3D Requests"
      : NAV_ITEMS.find((item) => item.id === section)?.label || "Dashboard";
  const sellerApplicationDetails = selectedSellerApplication || {};

  return (
    <DashboardShell
      title={pageTitle}
      items={NAV_ITEMS.map((item) => ({
        ...item,
        badgeCount: adminBadgeCounts[item.id] || 0,
      }))}
      active={section === "requests3d" ? "products" : section}
      onChange={setSection}
      sellerStyle
      className="admin-portal"
      accountName={user?.name || user?.username || ""}
      accountRole="Admin"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          {section === "overview" && (
            <p className="flex items-baseline gap-2 text-sm">
              <span className="font-semibold tracking-tight">
                <span className="text-[#131921]">Buy</span>
                <span className="text-[#FFA41C]">Wise</span>
              </span>
              <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-500">
                Marketplace admin
              </span>
            </p>
          )}

          <h2 className={`${section === "overview" ? "mt-3" : ""} text-3xl font-light`}>
            {pageTitle}
          </h2>
        </div>

      </div>
      {loading && !overview ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-200 bg-white p-8 text-center">
          <p className="font-medium text-red-700">{error}</p>
          <button
            type="button"
            onClick={loadCore}
            className="mt-3 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          {section === "overview" && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[
                  { label: "Users", count: overview?.users?.total ?? 0, detail: "All BuyWise accounts", section: "users", Icon: Users },
                  { label: "Sellers", count: overview?.sellers?.total ?? 0, detail: `${sellerApplications.length} applications awaiting review`, section: "users", Icon: Store },
                  { label: "Customers", count: overview?.customers?.total ?? 0, detail: "Customer accounts", section: "users", Icon: UserRound },
                  { label: "Orders", count: orders.length, detail: "Marketplace orders", section: "orders", Icon: ShoppingCart },
                ].map(({ label, count, detail, section: targetSection, Icon }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setSection(targetSection)}
                    className="admin-stat-card dashboard-stat-card rounded-md border border-slate-200 bg-white p-4 text-left"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-500">{label}</p>
                      <Icon size={18} strokeWidth={1.7} className="text-[#c96a00]" aria-hidden="true" />
                    </div>
                    <p className="mt-3 text-3xl font-light leading-none text-[#131921]">{count}</p>
                    <p className="mt-2 text-xs text-slate-500">{detail}</p>
                  </button>
                ))}
              </div>

              <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#131921]">Featured products</h3>
                    <p className="mt-1 text-xs text-slate-500">A rotating selection from the marketplace catalog</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection("products")}
                    className="text-xs font-semibold uppercase tracking-[0.12em] text-[#c96a00] hover:underline"
                  >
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
                            <img
                              src={product.image}
                              alt={product.name}
                              className="h-full w-full object-cover"
                              onError={() => markImageBroken(product.image)}
                            />
                          ) : (
                            <div className="grid h-full place-items-center text-slate-400"><Package size={30} /></div>
                          )}
                          <span className="absolute left-2 top-2 inline-flex rounded-full border border-slate-200 bg-white/95 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-slate-600 shadow-sm">
                            {String(product.status || "active").replace(/_/g, " ")}
                          </span>
                        </div>
                        <div className="p-3">
                          <p className="truncate text-sm font-semibold text-[#131921]">{product.name}</p>
                          <p className="mt-1 truncate text-xs text-slate-500">{product.category || "Marketplace product"} · {money(product.price)}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <div className="grid gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)]">
                <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#131921]">Recent order activity</h3>
                      <p className="mt-1 text-xs text-slate-500">Latest marketplace orders</p>
                    </div>
                    <button type="button" onClick={() => setSection("orders")} className="text-xs font-semibold text-[#c96a00] hover:underline">
                      View all
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {orders.slice(0, 4).map((order) => (
                      <button
                        key={order.id}
                        type="button"
                        onClick={() => setSection("orders")}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#fff8ef]"
                      >
                        <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-[#FFA41C]" />
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-sm text-[#30475a]">Order #{order.id}</strong>
                          <span className="block text-xs text-slate-500">{order.customer_name || "Customer"} · {formatDateTime(order.created_at)}</span>
                        </span>
                        <StatusBadge value={order.status} />
                      </button>
                    ))}
                    {orders.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">No order activity yet.</p>}
                  </div>
                </section>
                <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#131921]">Recent system activity</h3>
                      <p className="mt-1 text-xs text-slate-500">Latest changes made in BuyWise</p>
                    </div>
                    <button type="button" onClick={() => setSection("activity")} className="text-xs font-semibold text-[#c96a00] hover:underline">
                      Activity log
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {activityRows.slice(0, 4).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSection("activity")}
                        className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-[#fff8ef]"
                      >
                        <ClipboardList size={17} className="mt-1 shrink-0 text-[#15988f]" />
                        <span className="min-w-0 flex-1">
                          <strong className="block truncate text-sm text-[#30475a]">{String(item.action || "Activity").replaceAll("_", " ")}</strong>
                          <span className="block truncate text-xs text-slate-500">{item.reason || item.actor || "BuyWise activity"}</span>
                        </span>
                        <time className="shrink-0 text-[11px] text-slate-400">{formatDateTime(item.createdAt)}</time>
                      </button>
                    ))}
                    {activityRows.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">No activity recorded yet.</p>}
                  </div>
                </section>
              </div>
              <section className="rounded-md border border-slate-200 bg-white p-4">
                <h3 className="text-sm font-semibold text-[#131921]">Quick actions</h3>
                <p className="mt-1 text-xs text-slate-500">Common admin tasks</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => setSection("users")} className="dashboard-action-button"><Users size={14} /> Review users</button>
                  <button type="button" onClick={() => setSection("products")} className="dashboard-action-button"><Package size={14} /> Review products</button>
                  <button type="button" onClick={() => setSection("orders")} className="dashboard-action-button"><ShoppingCart size={14} /> View orders</button>
                  <button type="button" onClick={() => setSection("reports")} className="dashboard-action-button"><FileText size={14} /> View reports</button>
                </div>
              </section>
            </div>
          )}

          {section === "activity" && (
            <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3">
                <h3 className="text-sm font-semibold text-[#131921]">Recent activity</h3>
                <p className="text-xs text-slate-500">{filteredActivityRows.length} of {activityRows.length} entries</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
                <div className="admin-search-wrapper relative w-full max-w-[320px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={activitySearch}
                    onChange={(event) => setActivitySearch(event.target.value)}
                    placeholder="Search activity"
                    className="admin-search-control w-full rounded-full border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#FFA41C]"
                  />
                </div>
                <button type="button" onClick={loadActivityLogs} disabled={activityRefreshing} className="dashboard-action-button">
                  {activityRefreshing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                  {activityRefreshing ? "Refreshing..." : "Refresh"}
                </button>
              </div>
              {activityError && <p role="alert" className="border-b border-red-100 bg-red-50 px-4 py-2 text-sm text-red-700">{activityError}</p>}
              <div className="divide-y divide-slate-100">
                {filteredActivityRows.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-slate-500">
                    {activityRows.length === 0 ? "No activity recorded yet." : "No activity matches your search."}
                  </p>
                ) : filteredActivityRows.map((item) => (
                  <div key={item.id} className="flex items-start gap-3 px-4 py-4 hover:bg-[#fff8ef]">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#eaf7f5] text-[#15988f]"><Activity size={17} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#30475a]">{String(item.action || "Activity").replaceAll("_", " ")}</p>
                      <p className="mt-1 text-xs leading-5 text-slate-600">{item.reason || (item.details ? formatActivityDetailValue(item.details) : "—")}</p>
                      <p className="mt-1 text-[11px] text-slate-400">{item.actor} · {item.actorRole}</p>
                    </div>
                    <time className="shrink-0 text-[11px] text-slate-400">{formatDateTime(item.createdAt)}</time>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* USERS DIRECTORY & CSV EXPORT */}
          {section === "users" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <div className="admin-search-wrapper relative w-full max-w-[320px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => {
                        setUserSearch(e.target.value);
                        setUserPage(1);
                      }}
                      placeholder="Search users by name, email, or phone..."
                      className="admin-search-control w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                  <select
                    value={userRole}
                    onChange={(e) => {
                      setUserRole(e.target.value);
                      setUserPage(1);
                    }}
                    aria-label="Filter users by role"
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                  >
                    <option value="all">All roles</option>
                    <option value="customer">Customer</option>
                    <option value="seller">Seller</option>
                    <option value="admin">Admin</option>
                    <option value="delivery">Delivery staff</option>
                  </select>
                </div>
                <div className="relative shrink-0" ref={accountDropdownRef}>
                  <button
                    type="button"
                    aria-haspopup="menu"
                    aria-expanded={accountDropdownOpen}
                    onClick={() => setAccountDropdownOpen((open) => !open)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#131921] px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-white hover:bg-slate-700"
                  >
                    <Plus size={14} />
                    Account actions
                    <ChevronDown size={14} aria-hidden="true" />
                  </button>
                  {accountDropdownOpen && (
                    <div
                      role="menu"
                      aria-label="User account actions"
                      className="absolute right-0 top-full z-30 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
                    >
                      {[
                        ["customer", "Add customer ID"],
                        ["seller", "Add seller ID"],
                        ["delivery", "Add delivery ID"],
                        ["admin", "Add admin ID"],
                      ].map(([type, label]) => (
                        <button
                          key={type}
                          type="button"
                          role="menuitem"
                          onClick={() => openAccountDialog(type)}
                          className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-[#fff8ef] hover:text-[#131921]"
                        >
                          {label}
                        </button>
                      ))}
                      <div className="my-1 border-t border-slate-100" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => openAccountDialog("reset")}
                        className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-[#fff8ef] hover:text-[#131921]"
                      >
                        Update password
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="overflow-hidden rounded-md border border-slate-200 bg-white lg:col-span-12">
                  <HorizontalTableScroll title="Users">
                    <table className="w-full min-w-[1080px] text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">S.N.</th>
                          <th className="px-4 py-3">ID</th>
                          <th className="px-4 py-3">Name / Email</th>
                          <th className="px-4 py-3">Phone</th>
                          <th className="px-4 py-3">Last login</th>
                          <th className="px-4 py-3">Last logout</th>
                          <th className="px-4 py-3">Role</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {usersData.users.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                              No matching users found.
                            </td>
                          </tr>
                        ) : (
                          usersData.users.map((u, index) => (
                            <tr
                              key={u.id}
                              onClick={() => setSelectedUser(u)}
                              className={`cursor-pointer odd:bg-white even:bg-slate-50/50 hover:bg-[#fff8ef] ${
                                selectedUser?.id === u.id
                                  ? "bg-[#fff1e0] odd:bg-[#fff1e0] even:bg-[#fff1e0]"
                                  : ""
                              }`}
                            >
                              <td className="px-4 py-2.5 text-xs text-slate-500">{index + 1}</td>
                              <td className="px-4 py-2.5 text-xs text-slate-500">{u.id}</td>
                              <td className="px-4 py-2.5">
                                <div className="flex items-center gap-4">
                                  {u.avatar_url && !brokenImageUrls.has(u.avatar_url) ? (
                                    <img
                                      src={u.avatar_url}
                                      alt={u.name}
                                      className="h-9 w-9 rounded-full border border-slate-200 object-cover"
                                      onError={() => markImageBroken(u.avatar_url)}
                                    />
                                  ) : (
                                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-sm font-medium text-slate-600">
                                      {(u.name || "U").charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-slate-900">{u.name}</p>
                                    <p className="truncate text-xs text-slate-500">{u.email || "—"}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-slate-600">{u.phone || "—"}</td>
                              <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{formatDateTime(u.last_login_at)}</td>
                              <td className="whitespace-nowrap px-4 py-2.5 text-xs text-slate-500">{formatDateTime(u.last_logout_at)}</td>
                              <td className="px-4 py-2.5 capitalize text-slate-700">{u.role}</td>
                              <td className="px-4 py-2.5" onClick={(event) => event.stopPropagation()}>
                                <StatusSelect
                                  label={`Change status for ${u.name || "user"}`}
                                  value={u.status}
                                  options={["active", "suspended"]}
                                  onChange={(nextStatus) => changeUserStatus(u, nextStatus)}
                                  disabled={u.id === user?.id}
                                />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </HorizontalTableScroll>

                  {/* Pagination */}
                  <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
                    <span>
                      Showing {usersData.users.length} of {usersData.total} matching users
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={userPage <= 1}
                        onClick={() => setUserPage((p) => Math.max(1, p - 1))}
                        className="rounded-full border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Prev
                      </button>
                      <span>
                        Page {userPage} / {userTotalPages}
                      </span>
                      <button
                        type="button"
                        disabled={userPage >= userTotalPages}
                        onClick={() => setUserPage((p) => Math.min(userTotalPages, p + 1))}
                        className="rounded-full border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>

                {selectedUser && (
                  <div
                    className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
                    onClick={() => {
                      if (!confirmState) setSelectedUser(null);
                    }}
                  >
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="admin-user-detail-title"
                      className="seller-add-modal portal-dialog-panel w-full max-w-[600px] p-4 sm:p-5"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="relative border-b border-slate-200 pb-4 text-center">
                        <span className="t-label">BuyWise</span>
                        <h3 id="admin-user-detail-title" className="mt-3 text-2xl font-light text-[#131921]">User details</h3>
                        <button
                          type="button"
                          onClick={() => setSelectedUser(null)}
                          aria-label="Close user detail"
                          className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      <div className="mt-5 grid gap-5 sm:grid-cols-[88px_minmax(0,1fr)]">
                        <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-white text-lg font-medium text-slate-600 sm:mx-0">
                          {selectedUser.avatar_url && !brokenImageUrls.has(selectedUser.avatar_url) ? (
                            <img
                              src={selectedUser.avatar_url}
                              alt={selectedUser.name}
                              className="h-full w-full object-cover"
                              onError={() => markImageBroken(selectedUser.avatar_url)}
                            />
                          ) : (
                            (selectedUser.name || "U").charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-lg font-medium text-[#131921]">{selectedUser.name || "User"}</h4>
                          <p className="mt-1 break-words text-sm text-slate-600">{selectedUser.email || "—"}</p>
                          <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Role</dt>
                              <dd className="mt-1 capitalize text-[#131921]">{selectedUser.role || "—"}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Phone</dt>
                              <dd className="mt-1 break-words text-[#131921]">{selectedUser.phone || "—"}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Status</dt>
                              <dd className="mt-1"><StatusBadge value={selectedUser.status} /></dd>
                            </div>
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Joined</dt>
                              <dd className="mt-1 text-[#131921]">{formatDate(selectedUser.created_at)}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Last login</dt>
                              <dd className="mt-1 break-words text-[#131921]">{formatDateTime(selectedUser.last_login_at)}</dd>
                            </div>
                            <div>
                              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Last logout</dt>
                              <dd className="mt-1 break-words text-[#131921]">{formatDateTime(selectedUser.last_logout_at)}</dd>
                            </div>
                          </dl>
                        </div>
                      </div>

                      {selectedUser.status_reason && (
                        <div className="mt-5 border-t border-slate-200 pt-4 text-sm">
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Status reason</p>
                          <p className="mt-1 break-words text-slate-800">{selectedUser.status_reason}</p>
                        </div>
                      )}

                      {selectedUser.seller_profile_id && selectedUser.seller_status === "pending" && (
                        <div className="mt-4 grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const result = await api(`/api/admin/sellers/${selectedUser.seller_profile_id}/review`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ action: "approve" }),
                                });
                                showToast(
                                  result.seller_login_id
                                    ? `Seller approved. Seller ID: ${result.seller_login_id}.`
                                    : "Seller approved.",
                                  "success"
                                );
                                setSelectedUser(null);
                                await Promise.all([loadUsers(), loadCore()]);
                              } catch (error) {
                                showToast(error.message, "error");
                              }
                            }}
                            className="dashboard-action-button w-full"
                          >
                            Approve seller
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmState({
                              title: `Reject seller application for ${selectedUser.name}?`,
                              requireReason: true,
                              onConfirm: async (reason) => {
                                await api(`/api/admin/sellers/${selectedUser.seller_profile_id}/review`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ action: "reject", reason }),
                                });
                                showToast("Seller application rejected.", "success");
                                setSelectedUser(null);
                                await Promise.all([loadUsers(), loadCore()]);
                              },
                            })}
                            className="w-full rounded-full border border-red-300 bg-transparent px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FFA41C]"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* PRODUCTS MODERATION */}
          {section === "products" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[
                  { label: "All products", count: products.length, detail: "Marketplace catalog" },
                  { label: "Active", count: products.filter((item) => ["active", "approved", "ready"].includes(item.status)).length, detail: "Currently visible" },
                  { label: "3D requests", count: requests3d.length, detail: "Model requests" },
                ].map(({ label, count, detail }) => (
                  <section key={label} className="dashboard-stat-card rounded-md border border-slate-200 bg-white p-4">
                    <p className="text-xs font-medium uppercase tracking-[0.12em] text-slate-500">{label}</p>
                    <p className="mt-3 text-3xl font-light leading-none text-[#131921]">{count}</p>
                    <p className="mt-2 text-xs text-slate-500">{detail}</p>
                  </section>
                ))}
              </div>
              <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
                <HorizontalTableScroll title="3D model requests">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5">S.N.</th>
                        <th className="px-4 py-2.5">Product</th>
                        <th className="px-4 py-2.5">Seller</th>
                        <th className="px-4 py-2.5">Requested</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {requests3d.length === 0 ? (
                        <tr><td colSpan={6} className="px-4 py-7 text-center text-slate-500">No 3D model requests.</td></tr>
                      ) : requests3d.map((request, index) => (
                        <tr key={request.id} className="h-10 hover:bg-[#fff8ef]">
                          <td className="px-4 py-2 text-xs text-slate-500">{index + 1}</td>
                          <td className="px-4 py-2 font-medium text-slate-800">{request.product_name}</td>
                          <td className="px-4 py-2 text-slate-600">{request.seller_name}</td>
                          <td className="px-4 py-2 text-xs text-slate-500">{formatDate(request.requested_at)}</td>
                          <td className="px-4 py-2"><StatusBadge value={request.status} /></td>
                          <td className="px-4 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                selectRequest(request);
                                setSection("requests3d");
                              }}
                              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#131921] hover:bg-slate-50"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </HorizontalTableScroll>
              </section>

              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="admin-search-wrapper relative w-full max-w-[320px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products by name, seller, or category..."
                    className="admin-search-control w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <select
                  value={sellerFilter}
                  onChange={(event) => setSellerFilter(event.target.value)}
                  aria-label="Filter products by seller"
                  className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="all">All sellers</option>
                  {[...new Set(products.map((item) => item.seller_name).filter(Boolean))].sort().map((seller) => (
                    <option key={seller} value={seller}>{seller}</option>
                  ))}
                </select>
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
                  <option value="verification_in_progress">Verification in progress</option>
                  <option value="correction_requested">Changes needed</option>
                  <option value="rejected">Rejected</option>
                  <option value="removed">Removed</option>
                </select>
                <button
                  type="button"
                  onClick={loadAdminOrders}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Refresh orders
                </button>
              </div>
              {ordersError && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
                  {ordersError}
                </p>
              )}

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="overflow-hidden rounded-md border border-slate-200 bg-white lg:col-span-12">
                  <HorizontalTableScroll title="Products">
                    <table className="w-full min-w-[1120px] text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">S.N.</th>
                          <th className="px-4 py-3">ID</th>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3">Seller</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Price</th>
                          <th className="px-4 py-3">Stock</th>
                          <th className="px-4 py-3">Date added</th>
                          <th className="px-4 py-3">Date removed</th>
                          <th className="px-4 py-3">Customer badge</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredProducts.length === 0 ? (
                          <tr>
                            <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                              No matching products.
                            </td>
                          </tr>
                        ) : (
                          filteredProducts.map((p, index) => (
                            <tr
                              key={p.id}
                              onClick={() => setSelectedProduct(p)}
                              className={`cursor-pointer hover:bg-[#fff8ef] ${
                                selectedProduct?.id === p.id ? "bg-[#fff1e0]" : ""
                              }`}
                            >
                              <td className="px-4 py-3 text-xs text-slate-500">{index + 1}</td>
                              <td className="px-4 py-3 text-xs text-slate-500">{p.id}</td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                                    {p.image && !brokenImageUrls.has(p.image) ? (
                                      <img
                                        src={p.image}
                                        alt={p.name}
                                        className="h-full w-full object-contain p-0.5"
                                        onError={() => markImageBroken(p.image)}
                                      />
                                    ) : (
                                      <Package size={17} className="text-slate-400" aria-hidden="true" />
                                    )}
                                  </div>
                                  <span className="font-semibold text-slate-900">{p.name}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-slate-600">{p.seller_name || "BuyWise"}</td>
                              <td className="px-4 py-3 text-slate-600">{p.category || "—"}</td>
                              <td className="px-4 py-3 font-medium text-slate-900">{money(p.price)}</td>
                              <td className="px-4 py-3 text-right tabular-nums text-slate-700">{p.stock ?? 0}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(p.created_at)}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(p.removed_at)}</td>
                              <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                                <StatusSelect
                                  label={`Change customer badge for ${p.name}`}
                                  value={p.verification_status}
                                  options={["fake", "verification_in_progress", "verified"]}
                                  onChange={(nextStatus) => changeProductVerificationStatus(p, nextStatus)}
                                  disabled={Boolean(savingProductVerification[p.id])}
                                />
                              </td>
                              <td className="px-4 py-3" onClick={(event) => event.stopPropagation()}>
                                <StatusSelect
                                  label={`Change status for ${p.name}`}
                                  value={p.is_deleted ? "removed" : p.status}
                                  options={p.is_deleted
                                    ? ["removed"]
                                    : [
                                        ...(p.status === "pending" ? ["pending"] : []),
                                        "approved",
                                        "rejected",
                                        "correction_requested",
                                        "suspended",
                                        "removed",
                                      ]}
                                  onChange={(nextStatus) => changeProductStatus(p, nextStatus)}
                                  disabled={p.is_deleted}
                                />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </HorizontalTableScroll>
                </div>

                {selectedProduct && (
                  <div
                    className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
                    onClick={() => {
                      if (!confirmState) setSelectedProduct(null);
                    }}
                  >
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="admin-product-detail-title"
                      ref={productDetailDialogRef}
                      className="seller-add-modal portal-dialog-panel w-full max-w-[600px] p-4 sm:p-5"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="relative border-b border-slate-200 pb-4 text-center">
                        <span className="t-label">BuyWise</span>
                        <h3 id="admin-product-detail-title" className="mt-3 text-2xl font-light text-[#131921]">Product details</h3>
                        <p className="mt-1 break-words text-sm text-slate-500">{selectedProduct.name}</p>
                        <button
                          type="button"
                          onClick={() => setSelectedProduct(null)}
                          aria-label="Close product detail"
                          className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5"
                        >
                          <X size={18} />
                        </button>
                      </div>

                      <div className="mt-5 grid gap-5 sm:grid-cols-[160px_minmax(0,1fr)]">
                        <div className="mx-auto flex h-32 w-32 max-w-full items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-50 sm:mx-0">
                          {selectedProduct.image && !brokenImageUrls.has(selectedProduct.image) ? (
                            <img
                              src={selectedProduct.image}
                              alt={selectedProduct.name}
                              className="h-full w-full object-contain p-2"
                              onError={() => markImageBroken(selectedProduct.image)}
                            />
                          ) : (
                            <div className="flex flex-col items-center gap-2 text-center text-slate-400">
                              <Package size={28} aria-hidden="true" />
                              <span className="text-xs">No product photo</span>
                            </div>
                          )}
                        </div>

                        <dl className="grid grid-cols-1 content-start gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                          <div className="min-w-0">
                            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Seller</dt>
                            <dd className="mt-1 break-words text-[#131921]">{selectedProduct.seller_name || "BuyWise"}</dd>
                          </div>
                          <div className="min-w-0">
                            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Category</dt>
                            <dd className="mt-1 break-words text-[#131921]">{selectedProduct.category || "—"}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Price</dt>
                            <dd className="mt-1 font-medium text-[#131921]">{money(selectedProduct.price)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Stock</dt>
                            <dd className="mt-1 text-[#131921]">{selectedProduct.stock ?? 0}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Date added</dt>
                            <dd className="mt-1 text-[#131921]">{formatDate(selectedProduct.created_at)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Date removed</dt>
                            <dd className="mt-1 text-[#131921]">{formatDate(selectedProduct.removed_at)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Status</dt>
                            <dd className="mt-1">
                              <StatusBadge value={selectedProduct.is_deleted ? "removed" : selectedProduct.status} />
                            </dd>
                          </div>
                        </dl>
                      </div>

                      {selectedProduct.short_description && (
                        <div className="mt-5 border-t border-slate-200 pt-4">
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Description</p>
                          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
                            {selectedProduct.short_description}
                          </p>
                        </div>
                      )}

                      {selectedProduct.model_3d && (
                        <section className="mt-5 border-t border-slate-200 pt-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">
                              Submitted 3D model
                            </h4>
                            <span className="text-xs text-slate-500">
                              {(selectedProduct.model_hotspots || []).length} interactive features
                            </span>
                          </div>
                          <div className="relative mt-3 h-72 overflow-hidden rounded-xl bg-slate-950">
                            <ModelViewer
                              productId={selectedProduct.id}
                              model3d={selectedProduct.model_3d}
                              hotspots={selectedProduct.model_hotspots || []}
                              className="absolute inset-0"
                            />
                          </div>
                          <p className="mt-2 text-xs leading-5 text-slate-500">
                            The seller’s model and feature details remain unpublished until you approve the product.
                          </p>
                        </section>
                      )}

                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={exportingCsv}
                  onClick={() => {
                    const params = new URLSearchParams();
                    if (productSearch.trim()) params.set("search", productSearch.trim());
                    const query = params.toString();
                    return handleExportCsv(
                      `/api/admin/exports/products.csv${query ? `?${query}` : ""}`,
                      "buywise-products.csv"
                    );
                  }}
                  className="inline-flex items-center gap-2 rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#131921] hover:bg-slate-50 disabled:opacity-60"
                >
                  {exportingCsv ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                  Export products CSV
                </button>
              </div>
            </div>
          )}

          {/* 3D REQUESTS MANAGEMENT */}
          {section === "requests3d" && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setSection("products")}
                className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#131921] hover:bg-slate-50"
              >
                Back to Products
              </button>
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="admin-search-wrapper relative w-full max-w-[320px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Search 3D requests by product or seller..."
                    className="admin-search-control w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <HorizontalTableScroll title="3D requests">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">S.N.</th>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3">Seller</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Requested</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRequests.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                              No 3D model requests found.
                            </td>
                          </tr>
                        ) : (
                          filteredRequests.map((r, index) => (
                            <tr
                              key={r.id}
                              onClick={() => selectRequest(r)}
                              className={`cursor-pointer hover:bg-slate-50 ${
                                selectedReq?.id === r.id ? "bg-[#fff1e0]" : ""
                              }`}
                            >
                              <td className="px-4 py-3 text-xs text-slate-500">{index + 1}</td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                    {r.product_images?.[0] && !brokenImageUrls.has(r.product_images[0]) ? (
                                      <img
                                        src={r.product_images[0]}
                                        alt={r.product_name}
                                        className="h-full w-full object-contain p-0.5"
                                        onError={() => markImageBroken(r.product_images[0])}
                                      />
                                    ) : (
                                      <Package size={17} className="text-slate-400" aria-hidden="true" />
                                    )}
                                  </div>
                                  <div>
                                    <p className="font-semibold text-slate-900">{r.product_name}</p>
                                    <p className="text-xs text-slate-500">{r.category_name || "—"}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <p className="text-slate-900">{r.seller_name}</p>
                                <p className="text-xs text-slate-500">{r.seller_email}</p>
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge value={r.status} />
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500">
                                {formatDate(r.requested_at)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </HorizontalTableScroll>
              </div>

                {selectedReq && (
                  <div
                    className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
                    onClick={() => {
                      if (!savingReq && !uploadingGlb) {
                        setHotspotEditorOpen(false);
                        setSelectedReq(null);
                      }
                    }}
                  >
                    <div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="admin-3d-request-title"
                      className="seller-add-modal portal-dialog-panel portal-dialog-panel--form w-full max-w-[500px] p-4 sm:p-5"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="relative text-center">
                        <h3
                          id="admin-3d-request-title"
                          className="text-[clamp(1.75rem,4vw,2.25rem)] font-light tracking-tight text-slate-900"
                        >
                          Review 3D Model Request
                        </h3>
                        <button
                          type="button"
                          disabled={savingReq || uploadingGlb}
                          onClick={() => {
                            setHotspotEditorOpen(false);
                            setSelectedReq(null);
                          }}
                          aria-label="Close 3D request"
                          className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5 disabled:opacity-50"
                        >
                          <X size={18} />
                        </button>
                      </div>
                      <div className="mt-4 text-center">
                        <p className="text-base font-medium text-slate-900">{selectedReq.product_name}</p>
                        <p className="mt-1 text-xs text-slate-600">
                          Seller: {selectedReq.seller_name} ({selectedReq.seller_email})
                        </p>
                      </div>

                    {Array.isArray(selectedReq.product_images) && selectedReq.product_images.length > 0 && (
                      <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {selectedReq.product_images.map((img, idx) => (
                          <div key={`${img}-${idx}`} className="flex h-24 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white">
                            {img && !brokenImageUrls.has(img) ? (
                              <img
                                src={img}
                                alt={`${selectedReq.product_name} ${idx + 1}`}
                                className="h-full w-full object-contain p-1"
                                onError={() => markImageBroken(img)}
                              />
                            ) : (
                              <Package size={17} className="text-slate-400" aria-hidden="true" />
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedReq.seller_note && (
                      <div className="mt-4 rounded-lg bg-white/70 p-3 text-xs text-slate-700">
                        <span className="font-semibold">Seller note:</span> {selectedReq.seller_note}
                      </div>
                    )}

                    <form
                      className="mt-6 space-y-5"
                      onSubmit={(event) => {
                        event.preventDefault();
                        handleSave3dRequest();
                      }}
                    >
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Request Status</label>
                        <select
                          value={reqForm.status}
                          onChange={(e) => setReqForm({ ...reqForm, status: e.target.value })}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                        >
                          <option value="requested">Requested</option>
                          <option value="in_review">In Review</option>
                          <option value="in_progress">In Progress</option>
                          <option value="ready">Ready / Published</option>
                          <option value="declined">Declined</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Completed 3D Model (.glb)
                        </label>
                        <label className="seller-upload-control mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-slate-400 px-4 py-4 text-sm text-slate-600">
                          {uploadingGlb ? (
                            <Loader2 size={15} className="animate-spin text-blue-600" />
                          ) : (
                            <Upload size={15} />
                          )}
                          <span>{uploadingGlb ? "Uploading .glb..." : "Upload .glb 3D Model"}</span>
                          <input
                            type="file"
                            accept=".glb,model/gltf-binary"
                            onChange={handleGlbUpload}
                            disabled={uploadingGlb}
                            className="hidden"
                          />
                        </label>
                        {reqForm.model_url && (
                          <>
                            <p className="mt-1 truncate text-xs text-emerald-700">
                              Attached: {reqForm.model_url}
                            </p>
                            <button
                              type="button"
                              onClick={() => setHotspotEditorOpen(true)}
                              className="mt-3 rounded-full border border-slate-900 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-900"
                            >
                              Review clickable points ({reqForm.model_hotspots.length})
                            </button>
                            <p className="mt-2 text-xs leading-5 text-slate-500">
                              Points are generated from the GLB meshes. Review and describe them before publishing.
                            </p>
                          </>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Admin Note</label>
                        <textarea
                          rows={3}
                          value={reqForm.admin_note}
                          onChange={(e) => setReqForm({ ...reqForm, admin_note: e.target.value })}
                          placeholder="Notes for seller or reason if declined..."
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="flex flex-col-reverse gap-3 pt-3 sm:flex-row sm:justify-center">
                        <button
                          type="button"
                          disabled={savingReq || uploadingGlb}
                          onClick={() => {
                            setHotspotEditorOpen(false);
                            setSelectedReq(null);
                          }}
                          className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={savingReq || uploadingGlb}
                          className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-60 sm:flex-1"
                        >
                          {savingReq && <Loader2 size={14} className="mr-2 inline animate-spin" />}
                          {savingReq ? "Saving..." : "Save Update"}
                        </button>
                        <button
                          type="button"
                          disabled={
                            savingReq ||
                            uploadingGlb ||
                            !reqForm.model_url ||
                            !reqForm.model_hotspots.length ||
                            reqForm.model_hotspots.some(
                              (hotspot) => !hotspot.title?.trim() || !hotspot.description?.trim()
                            )
                          }
                          onClick={() => handleSave3dRequest("ready")}
                          className="w-full rounded-full border border-slate-900 px-5 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-slate-900 disabled:opacity-50 sm:flex-1"
                        >
                          Mark Ready & Publish
                        </button>
                      </div>
                    </form>
                    </div>
                  </div>
                )}
                {hotspotEditorOpen && reqForm.model_url && (
                  <HotspotEditor
                    model3d={reqForm.model_url}
                    hotspots={reqForm.model_hotspots}
                    productSummary={selectedReq.product_summary || ""}
                    onClose={() => {
                      setHotspotEditorOpen(false);
                      showToast("3D feature edits discarded.", "info");
                    }}
                    onSave={(model_hotspots) => {
                      setReqForm((current) => ({ ...current, model_hotspots }));
                      setHotspotEditorOpen(false);
                      showToast(
                        "3D features saved to the request form. Save the request or publish it to persist these changes.",
                        "success"
                      );
                    }}
                  />
                )}
            </div>
          )}

          {/* ORDERS */}
          {section === "orders" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="admin-search-wrapper relative w-full max-w-[320px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search orders by ID or customer..."
                    className="admin-search-control w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
                  <HorizontalTableScroll title="Orders">
                    <table className="w-full min-w-[1120px] text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">S.N.</th>
                          <th className="px-4 py-3">Order</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Items / store</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Payment</th>
                          <th className="px-4 py-3">Total</th>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Time</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredOrders.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                              No matching orders.
                            </td>
                          </tr>
                        ) : (
                          filteredOrders.map((o, index) => (
                            <tr
                              key={o.id}
                              onClick={() => {
                                setSelectedOrder(o);
                              }}
                              className={`cursor-pointer hover:bg-[#fff8ef] ${
                                selectedOrder?.id === o.id ? "bg-[#fff1e0]" : ""
                              }`}
                            >
                              <td className="px-4 py-3 text-xs text-slate-500">{index + 1}</td>
                              <td className="px-4 py-3 font-semibold text-slate-900">#{o.id}</td>
                              <td className="px-4 py-3 text-slate-700">{o.customer_name || o.ship_receiver_name}</td>
                              <td className="max-w-[260px] px-4 py-3 text-xs text-slate-600">
                                {(o.items || []).map((item) => `${item.product_name} · ${item.seller_name}`).join(", ") || "—"}
                              </td>
                              <td className="min-w-[160px] px-4 py-3" onClick={(event) => event.stopPropagation()}>
                                {(() => {
                                  const options = getOrderStatusOptions(o);
                                  const key = `${o.id}:status`;
                                  return (
                                    <select
                                      aria-label={`Order #${o.id} status`}
                                      title={o.status === "cancelled" ? "Cancelled orders cannot be reopened." : undefined}
                                      value={o.status}
                                      disabled={Boolean(savingOrderFields[key]) || options.length < 2}
                                      onClick={(event) => event.stopPropagation()}
                                      onChange={(event) => updateOrderField(o, "status", event.target.value)}
                                      className={`admin-order-inline-select w-full ${getStatusToneClass(o.status)}`}
                                    >
                                      {options.map((option) => (
                                        <option key={option.value} value={option.value}>{option.label}</option>
                                      ))}
                                    </select>
                                  );
                                })()}
                              </td>
                              <td className="min-w-[150px] px-4 py-3" onClick={(event) => event.stopPropagation()}>
                                {o.payment_method === "cash_on_delivery" ? (
                                  (() => {
                                    const options = getCodPaymentOptions(o);
                                    const key = `${o.id}:payment_status`;
                                    return (
                                      <select
                                        aria-label={`Order #${o.id} COD payment status`}
                                        title={options.length < 2 && o.payment_status === "pending"
                                          ? o.status === "cancelled"
                                            ? "Payment status cannot be changed after an order is cancelled."
                                            : "COD is marked collected after delivery confirmation and PIN verification."
                                          : undefined}
                                        value={o.payment_status}
                                        disabled={Boolean(savingOrderFields[key]) || options.length < 2}
                                        onClick={(event) => event.stopPropagation()}
                                        onChange={(event) => updateOrderField(o, "payment_status", event.target.value)}
                                        className={`admin-order-inline-select w-full ${getStatusToneClass(o.payment_status)}`}
                                      >
                                        {options.map((option) => (
                                          <option key={option.value} value={option.value}>{option.label}</option>
                                        ))}
                                      </select>
                                    );
                                  })()
                                ) : (
                                  <StatusBadge value={o.payment_status} />
                                )}
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-900">{money(o.total)}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(o.created_at)}</td>
                              <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatTime(o.created_at)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </HorizontalTableScroll>
              </div>
              {selectedOrder && (
                <div
                  className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
                  onClick={() => setSelectedOrder(null)}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="admin-order-detail-title"
                    className="seller-add-modal portal-dialog-panel w-full max-w-[640px] p-4 sm:p-5"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="relative border-b border-slate-200 pb-4 text-center">
                      <span className="t-label">BuyWise</span>
                      <h3 id="admin-order-detail-title" className="mt-3 text-2xl font-light text-[#131921]">
                        Order #{selectedOrder.id}
                      </h3>
                      <p className="mt-1 text-sm text-slate-500">{formatDate(selectedOrder.created_at)}</p>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(null)}
                        aria-label="Close order detail"
                        className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Receiver</dt>
                        <dd className="mt-1 break-words text-[#131921]">{selectedOrder.ship_receiver_name || "—"}</dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Phone</dt>
                        <dd className="mt-1 break-words text-[#131921]">{selectedOrder.ship_phone || "—"}</dd>
                      </div>
                      <div className="min-w-0 sm:col-span-2">
                        <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Delivery address</dt>
                        <dd className="mt-1 break-words leading-6 text-[#131921]">{selectedOrder.ship_address || "—"}</dd>
                      </div>
                    </dl>

                    <section className="mt-5 border-t border-slate-200 pt-4">
                      <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">Items</h4>
                      {(selectedOrder.items || []).length === 0 ? (
                        <p className="mt-3 text-sm text-slate-500">No items listed.</p>
                      ) : (
                        <ul className="mt-2 divide-y divide-slate-200">
                          {(selectedOrder.items || []).map((item, index) => (
                            <li
                              key={item.id || item.product_id || `${selectedOrder.id}-${index}`}
                              className="flex min-w-0 items-start justify-between gap-4 py-3 text-sm"
                            >
                              <div className="min-w-0">
                                <p className="break-words font-medium text-[#131921]">{item.product_name || "Product"}</p>
                                <p className="mt-1 break-words text-xs text-slate-500">{item.seller_name || "BuyWise"}</p>
                              </div>
                              <span className="shrink-0 text-right text-slate-700">Qty {item.quantity ?? 0}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                      <div className="flex justify-between border-t border-slate-200 pt-3 text-sm">
                        <span className="font-medium text-slate-600">Total</span>
                        <span className="font-semibold text-[#131921]">{money(selectedOrder.total)}</span>
                      </div>
                    </section>

                    <section className="mt-5 border-t border-slate-200 pt-4">
                      <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">Order activity and tracking history</h4>
                      {(selectedOrder.status_history || []).length === 0 ? (
                        <p className="mt-2 text-sm text-slate-500">No status updates recorded.</p>
                      ) : (
                        <ol className="mt-2 space-y-2">
                          {[...selectedOrder.status_history].reverse().map((event) => (
                            <li key={event.id} className="rounded-lg border border-slate-200 bg-white p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <StatusBadge value={event.status} />
                                <time className="text-xs text-slate-500">{formatDateTime(event.created_at)}</time>
                              </div>
                              {event.product_name && <p className="mt-2 text-xs text-slate-600">Item: {event.product_name}</p>}
                              {event.note && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{event.note}</p>}
                              {event.changed_by && <p className="mt-1 text-xs text-slate-500">Updated by {event.changed_by}</p>}
                            </li>
                          ))}
                        </ol>
                      )}
                    </section>

                    {selectedOrder.payment_method === "cash_on_delivery" && (
                      <section className="mt-5 border-t border-slate-200 pt-4">
                        <h4 className="text-xs font-medium uppercase tracking-wide text-slate-500">COD handoff checks</h4>
                        <ul className="mt-2 divide-y divide-slate-200">
                          {(selectedOrder.items || []).map((item) => (
                            <li key={item.id} className="py-3 text-sm">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="font-medium text-[#131921]">{item.product_name}</p>
                                <div className="flex flex-wrap items-center justify-end gap-2">
                                  <StatusBadge value={item.status} />
                                  {Number(item.cod_failed_attempts) >= 3 && <StatusBadge value="cod_pin_attempts_exhausted" />}
                                </div>
                              </div>
                              <div className="mt-2 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
                                <p>Delivery PIN verified: {formatDateTime(item.cod_driver_confirmed_at)}</p>
                                <p>Delivery staff ID: {item.cod_driver_confirmed_by || "—"}</p>
                                <p>PIN expiry: {formatDateTime(item.cod_code_expires_at)}</p>
                                <p>Incorrect PIN attempts: {item.cod_failed_attempts ?? "—"}</p>
                              </div>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-xs text-slate-500">
                          PIN values are not visible to admins. Delivery confirmation records the driver’s handoff and cash-collection attestation; it does not prove courier remittance to the seller.
                        </p>
                      </section>
                    )}

                  </div>
                </div>
              )}
            </div>
          )}

          {section === "receipts" && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-2xl font-light text-[#131921]">COD receipt ledger</h2>
                  <p className="mt-1 text-sm text-slate-500">All COD items, delivery staff IDs, timestamps, and failed attempts. PIN values are never displayed.</p>
                </div>
                <button type="button" onClick={loadCodReceipts} className="rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold text-[#131921] hover:bg-slate-50">Refresh receipts</button>
              </div>
              {codReceiptsError && <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{codReceiptsError}</p>}
              {codReceipts.length === 0 && !codReceiptsError ? (
                <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No COD receipts found.</p>
              ) : (
                <div className="space-y-3">
                  {codReceipts.map((receipt) => (
                    <article key={receipt.order_item_id} className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-semibold text-[#131921]">Order #{receipt.order_id} · {receipt.product_name}</p>
                          <p className="mt-1 text-xs text-slate-500">{receipt.customer_name} · {receipt.customer_email} · Seller: {receipt.seller_name}</p>
                          <p className="mt-1 text-xs text-slate-500">Order placed {formatDateTime(receipt.order_created_at)} · item delivered/status: {String(receipt.item_status || "unknown").replace(/_/g, " ")}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-[#131921]">{money(receipt.line_total)}</p>
                          <StatusBadge value={receipt.payment_status} />
                        </div>
                      </div>
                      <div className="mt-4 grid gap-2 border-t border-slate-100 pt-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                        <p className="text-slate-600">PIN expiry: <strong>{formatDateTime(receipt.code_expires_at)}</strong></p>
                        <p className="text-slate-600">PIN issued: <strong>{formatDateTime(receipt.code_issued_at)}</strong></p>
                        <p className="text-slate-600">Failed PIN attempts: <strong>{receipt.failed_attempts ?? "—"}</strong></p>
                        <p className="text-slate-600">Delivery PIN verified: <strong>{formatDateTime(receipt.driver_confirmed_at)}</strong></p>
                        <p className="text-slate-600">Confirmed by delivery staff: <strong>{receipt.driver_confirmed_by || "—"}</strong></p>
                        <p className="text-slate-600">Order total: <strong>{money(receipt.order_total)}</strong></p>
                      </div>
                      {Number(receipt.failed_attempts) >= 3 && (
                        <div className="mt-3"><StatusBadge value="cod_pin_attempts_exhausted" /></div>
                      )}
                      {receipt.handoff_history?.length > 0 && (
                        <ol className="mt-3 space-y-1 border-t border-slate-100 pt-3">
                          {receipt.handoff_history.map((event, index) => (
                            <li key={`${event.status}-${event.created_at}-${index}`} className="flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                              <span><strong className="font-medium text-slate-700">{String(event.status).replace(/_/g, " ")}</strong> · {event.note}{event.actor ? ` · ${event.actor}` : ""}</span>
                              <time>{formatDateTime(event.created_at)}</time>
                            </li>
                          ))}
                        </ol>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {section === "reports" && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {[
                  { label: "Open", count: reports.filter((item) => item.status === "open").length, detail: "Awaiting review" },
                  { label: "Investigating", count: reports.filter((item) => item.status === "investigating").length, detail: "Under review" },
                  { label: "Closed", count: reports.filter((item) => ["resolved", "dismissed"].includes(item.status)).length, detail: "Resolved or dismissed" },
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
                  {adminExportOptions.map((option) => (
                    <div key={option.label} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#eaf7f5] text-[#15988f]"><Download size={17} /></span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#30475a]">{option.label}</p>
                        <p className="text-xs text-slate-500">{option.detail}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => exportRowsCsv(`buywise-admin-${option.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`, option.columns, option.rows)}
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
                <HorizontalTableScroll title="Seller applications awaiting review">
                  <table className="w-full min-w-[880px] text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-4 py-3">S.N.</th>
                        <th className="px-4 py-3">Applicant</th>
                        <th className="px-4 py-3">Store</th>
                        <th className="px-4 py-3">Contact</th>
                        <th className="px-4 py-3">Submitted</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Request</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sellerApplications.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-4 py-7 text-center text-slate-500">
                            No seller applications need review.
                          </td>
                        </tr>
                      ) : sellerApplications.map((application, index) => (
                        <tr
                          key={application.id}
                          className="cursor-pointer hover:bg-[#fff8ef]"
                          onClick={() => setSelectedSellerApplication(application)}
                        >
                          <td className="px-4 py-3 text-xs text-slate-500">{index + 1}</td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-800">{application.applicant_name || application.username}</p>
                            <p className="text-xs text-slate-500">{application.user_email || "No email provided"}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-700">{application.store_name}</td>
                          <td className="px-4 py-3 text-xs text-slate-600">
                            {application.contact_email || "—"}
                            <br />
                            {application.contact_phone || "—"}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(application.created_at)}</td>
                          <td className="px-4 py-3"><StatusBadge value={application.status} /></td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setSelectedSellerApplication(application);
                              }}
                              className="rounded-full border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#131921] hover:bg-slate-50"
                            >
                              Review
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </HorizontalTableScroll>
              </section>

              {reportsError && <p className="rounded-md border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{reportsError}</p>}
              <section className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                  <div className="admin-search-wrapper relative w-full max-w-[320px]">
                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                    <input
                      type="search"
                      value={reportSearch}
                      onChange={(event) => setReportSearch(event.target.value)}
                      aria-label="Search reports"
                      placeholder="Search reports by reporter, order, or issue..."
                      className="admin-search-control w-full rounded-lg border border-slate-200 py-1.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={loadReports}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Refresh reports
                  </button>
              </section>
              <section className="overflow-hidden rounded-md border border-slate-200 bg-white">
              <HorizontalTableScroll title="Reports and order issues">
                <table className="w-full min-w-[1400px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                       <th className="px-4 py-2.5">S.N.</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Time</th>
                      <th className="px-4 py-2.5">Reported by</th>
                      <th className="px-4 py-2.5">Order / target</th>
                      <th className="px-4 py-2.5">Reason</th>
                      <th className="px-4 py-2.5">Message</th>
                      <th className="px-4 py-2.5">Order status</th>
                      <th className="px-4 py-2.5">Report status</th>
                      <th className="px-4 py-2.5">Contact</th>
                      <th className="px-4 py-2.5">Admin action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredReports.length === 0 ? (
                      <tr><td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                        {reports.length === 0 ? "No reports received." : "No reports match your search."}
                      </td></tr>
                    ) : filteredReports.map((report, index) => {
                      const reportStatus = reportStatuses[report.id] || report.status || "open";
                      const resolutionNote = reportResolutionNotes[report.id] ?? report.resolution_note ?? "";
                      const isCancellationRequest =
                        report.reason === "Order cancellation request" && report.target_type === "order";
                      const cancellationRequestClosed =
                        isCancellationRequest && ["resolved", "dismissed"].includes(report.status);
                      const closingNeedsNote = ["resolved", "dismissed"].includes(reportStatus);
                      return (
                      <tr key={report.id} className="align-top hover:bg-[#fff8ef]">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{index + 1}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(report.created_at)}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatTime(report.created_at)}</td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-800">
                            {report.source === "system" ? "BuyWise delivery monitor" : report.reporter_name || report.reporter_username || "Anonymous"}
                          </p>
                          <p className="text-xs text-slate-500">{report.reporter_email || "No email provided"}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <p>{report.target_type === "order" ? `Order #${report.target_id}` : report.title || report.target_type}</p>
                          <p className="text-xs text-slate-500">{report.target_type}{report.target_id ? ` #${report.target_id}` : ""}</p>
                          {report.order_products && <p className="mt-1 text-xs text-slate-500">{report.order_products}</p>}
                        </td>
                        <td className="px-4 py-3 text-slate-700">{report.reason || "—"}</td>
                        <td className="max-w-[360px] whitespace-normal px-4 py-3 text-slate-600">{report.description || report.reason || "—"}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {report.order_status ? <StatusBadge value={report.order_status} /> : "—"}
                        </td>
                        <td className="px-4 py-3">
                          <StatusBadge value={report.status || "open"} />
                          {report.resolution_note && <p className="mt-1 max-w-[220px] whitespace-normal text-xs text-slate-500">{report.resolution_note}</p>}
                        </td>
                        <td className="px-4 py-3">
                          {report.reporter_email ? (
                            <a
                              href={`mailto:${encodeURIComponent(report.reporter_email)}?subject=${encodeURIComponent(`BuyWise report ${report.id}`)}`}
                              className="inline-flex items-center gap-1.5 rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-[#131921] hover:bg-slate-50"
                            >
                              <Mail size={13} /> Email
                            </a>
                          ) : "—"}
                        </td>
                        <td className="min-w-[260px] px-4 py-3">
                          <select
                            value={reportStatus}
                            aria-label={`Set status for report ${report.id}`}
                            disabled={cancellationRequestClosed}
                            onChange={(event) => setReportStatuses((current) => ({ ...current, [report.id]: event.target.value }))}
                            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-700"
                          >
                            {isCancellationRequest ? (
                              <>
                                <option value="open">Awaiting review</option>
                                <option value="investigating">Investigating</option>
                                <option value="resolved">Approve cancellation</option>
                                <option value="dismissed">Decline request</option>
                              </>
                            ) : (
                              <>
                                <option value="open">Open</option>
                                <option value="investigating">Investigating</option>
                                <option value="resolved">Resolved</option>
                                <option value="dismissed">Dismissed</option>
                              </>
                            )}
                          </select>
                          <input
                            value={resolutionNote}
                            maxLength={500}
                            aria-label={`Resolution note for report ${report.id}`}
                            onChange={(event) => setReportResolutionNotes((current) => ({ ...current, [report.id]: event.target.value }))}
                            placeholder={closingNeedsNote ? (isCancellationRequest ? "Required decision note" : "Required to close") : "Optional admin note"}
                            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={cancellationRequestClosed || reportSavingId === report.id || (closingNeedsNote && !String(resolutionNote).trim())}
                            onClick={() => updateReport(report)}
                            className="mt-1 rounded-full bg-[#131921] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            {reportSavingId === report.id
                              ? "Saving..."
                              : isCancellationRequest && reportStatus === "resolved"
                                ? "Approve request"
                                : isCancellationRequest && reportStatus === "dismissed"
                                  ? "Decline request"
                                  : "Save action"}
                          </button>
                        </td>
                      </tr>
                    );})}
                  </tbody>
                </table>
              </HorizontalTableScroll>
              </section>
              {selectedSellerApplication && (
                <div
                  className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
                  onClick={() => setSelectedSellerApplication(null)}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="seller-application-title"
                    className="portal-dialog-panel w-full max-w-3xl overflow-y-auto p-5 sm:p-7"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                      <div>
                        <span className="t-label">BuyWise</span>
                        <h3 id="seller-application-title" className="mt-2 text-2xl font-light text-[#131921]">
                          Seller application
                        </h3>
                        <p className="mt-1 text-sm text-slate-500">{sellerApplicationDetails.store_name}</p>
                      </div>
                      <button
                        type="button"
                        aria-label="Close seller application"
                        onClick={() => setSelectedSellerApplication(null)}
                        className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
                      >
                        <X size={18} />
                      </button>
                    </div>
                    <div className="grid gap-x-8 gap-y-5 py-5 text-sm sm:grid-cols-2">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Applicant</p>
                        <p className="mt-1 font-medium text-[#131921]">{sellerApplicationDetails.applicant_name || sellerApplicationDetails.username}</p>
                        <p className="mt-1 break-all text-slate-600">{sellerApplicationDetails.user_email || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Phone</p>
                        <p className="mt-1 text-[#131921]">{sellerApplicationDetails.applicant_phone || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Store name</p>
                        <p className="mt-1 text-[#131921]">{sellerApplicationDetails.store_name}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Application date</p>
                        <p className="mt-1 text-[#131921]">{formatDateTime(sellerApplicationDetails.created_at)}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Store contact</p>
                        <p className="mt-1 break-all text-[#131921]">{sellerApplicationDetails.contact_email || "—"}</p>
                        <p className="mt-1 text-[#131921]">{sellerApplicationDetails.contact_phone || "—"}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Business address</p>
                        <p className="mt-1 whitespace-pre-wrap text-[#131921]">{sellerApplicationDetails.business_address || "—"}</p>
                      </div>
                      {sellerApplicationDetails.store_description && (
                        <div className="sm:col-span-2">
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Store description</p>
                          <p className="mt-1 whitespace-pre-wrap text-[#131921]">{sellerApplicationDetails.store_description}</p>
                        </div>
                      )}
                    </div>
                    <div className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => reviewSellerApplication(selectedSellerApplication, "approve")}
                        className="dashboard-action-button w-full"
                      >
                        Approve seller
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSellerApplication(null);
                          setConfirmState({
                            title: `Reject seller application for ${selectedSellerApplication.store_name}?`,
                            requireReason: true,
                            onConfirm: (reason) => reviewSellerApplication(selectedSellerApplication, "reject", reason),
                          });
                        }}
                        className="w-full rounded-full border border-red-300 bg-transparent px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#FFA41C]"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {activityReportOpen && (
        <div
          className="portal-dialog-backdrop fixed inset-0 z-[75] flex items-center justify-center overflow-y-auto p-3 sm:p-5"
          onClick={() => setActivityReportOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="activity-report-title"
            className="seller-add-modal portal-dialog-panel portal-dialog-panel--form my-auto w-full max-w-[1100px] overflow-y-auto p-5 sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative flex items-center gap-4 border-b border-slate-200 pb-5 pr-10">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f2e8d8] text-[#131921]">
                <FileText size={21} strokeWidth={1.8} />
              </span>
              <div>
                <span className="t-label">Log</span>
                <h2 id="activity-report-title" className="mt-1 text-xl font-semibold text-[#131921]">
                  Activity report
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setActivityReportOpen(false)}
                aria-label="Close activity report"
                className="absolute right-0 top-0 rounded-full p-2 text-slate-500 transition-colors hover:bg-black/5 hover:text-[#131921]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <div className="admin-search-wrapper relative w-full sm:max-w-[300px]">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  type="search"
                  value={activityReportSearch}
                  onChange={(event) => setActivityReportSearch(event.target.value)}
                  aria-label="Search activity report"
                  placeholder="Search by user, action, item, or details..."
                  className="w-full rounded-full border border-slate-300 bg-white py-2 pl-9 pr-4 text-sm outline-none focus:border-[#FFA41C]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={filteredActivityReportRows.length === 0}
                  onClick={() => downloadActivityReport("txt")}
                  className="inline-flex items-center gap-2 rounded-full border border-slate-300 px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#131921] hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download size={14} />
                  Download TXT
                </button>
                <button
                  type="button"
                  disabled={filteredActivityReportRows.length === 0}
                  onClick={() => downloadActivityReport("pdf")}
                  className="inline-flex items-center gap-2 rounded-full bg-[#131921] px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-white hover:bg-[#263342] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FileText size={14} />
                  Save as PDF
                </button>
              </div>
              <p className="ml-auto whitespace-nowrap text-sm text-slate-500" aria-live="polite">
                {filteredActivityReportRows.length} {filteredActivityReportRows.length === 1 ? "record" : "records"}
              </p>
            </div>

            <div className="activity-history-scroll mt-4 max-h-[55vh] overflow-auto rounded-lg border border-slate-200">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">S.N.</th>
                    <th className="px-4 py-3">Date / time</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredActivityReportRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                        {activityRows.length === 0 ? "No activity recorded yet." : "No activity matches your search."}
                      </td>
                    </tr>
                  ) : filteredActivityReportRows.map((item, index) => (
                    <tr key={item.id} className="align-top odd:bg-white even:bg-slate-50/50">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{index + 1}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatDateTime(item.createdAt)}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{item.actor}</p>
                        <p className="mt-0.5 text-xs capitalize text-slate-500">{item.actorRole}</p>
                      </td>
                      <td className="px-4 py-3 font-medium capitalize text-slate-800">{formatStatusLabel(item.action)}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {item.entityType ? `${item.entityType}${item.entityId ? ` #${item.entityId}` : ""}` : "—"}
                        {item.reason && <p className="mt-1 text-xs text-slate-500">Reason: {item.reason}</p>}
                      </td>
                      <td className="max-w-[300px] whitespace-normal break-words px-4 py-3 text-slate-600">
                        {item.details ? formatActivityDetailValue(item.details) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        </div>
      )}

      {activityHistoryActor && (
        <div
          className="portal-dialog-backdrop fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto p-3 sm:p-5"
          onClick={() => setActivityHistoryActor("")}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Activity log for ${activityHistoryActor}`}
            className="seller-add-modal portal-dialog-panel portal-dialog-panel--form my-auto w-full max-w-[820px] overflow-y-auto p-5 sm:p-7"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative flex items-center gap-4 border-b border-slate-200 pb-5 pr-10 text-left">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f2e8d8] text-[#131921]">
                <UserRound size={21} strokeWidth={1.8} />
              </span>
              <div className="min-w-0">
                <span className="t-label">Log</span>
                <p className="mt-1 truncate text-xl font-semibold text-[#131921]">{activityHistoryActor}</p>
              </div>
              <button
                type="button"
                onClick={() => setActivityHistoryActor("")}
                aria-label="Close activity history"
                className="absolute right-0 top-0 rounded-full p-2 text-slate-500 transition-colors hover:bg-black/5 hover:text-[#131921]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="activity-history-scroll mt-6 max-h-[70vh] space-y-5 overflow-y-auto pr-1">
              {actorHistoryRows.length === 0 ? (
                <p className="py-8 text-center text-base text-slate-500">No history is available for this account.</p>
              ) : actorHistoryRows.map((item) => (
                <article key={item.id} className="grid gap-5 rounded-xl border border-slate-200 bg-white p-5 sm:p-6 md:grid-cols-[minmax(0,1fr)_220px] md:gap-7">
                  <div className="min-w-0">
                    <p className="text-sm font-medium uppercase tracking-wide text-slate-500">{item.source} · {item.actorRole}</p>
                    <p className="mt-3 text-lg font-semibold capitalize text-[#131921]">
                      {String(item.action || "Activity").replaceAll("_", " ")}
                    </p>
                    <p className="mt-2 text-base text-slate-600">
                      {item.entityType ? `${item.entityType}${item.entityId ? ` #${item.entityId}` : ""}` : "No related item"}
                    </p>
                    {item.reason && <p className="mt-3 break-words text-base text-slate-700"><span className="font-semibold">Reason:</span> {item.reason}</p>}
                    {item.details && (
                      <dl className="mt-4 grid gap-x-6 gap-y-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-2">
                        {(typeof item.details === "object" && !Array.isArray(item.details)
                          ? Object.entries(item.details)
                          : [["Details", item.details]]
                        ).map(([key, value]) => (
                          <div key={key} className="min-w-0">
                            <dt className="font-semibold text-slate-600">{formatStatusLabel(key)}</dt>
                            <dd className="mt-1 break-words text-slate-700">{formatActivityDetailValue(value)}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-sm md:grid-cols-1 md:content-start md:gap-5 md:border-l md:border-t-0 md:pl-6 md:pt-1">
                    <div>
                      <p className="font-semibold text-slate-600">Date</p>
                      <p className="mt-1 text-slate-500">{formatDate(item.createdAt)}</p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-600">Time</p>
                      <p className="mt-1 text-slate-500">{formatTime(item.createdAt)}</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}

      {accountDialog && (
        <div
          className="portal-dialog-backdrop fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto p-3 sm:p-5"
          onClick={closeAccountDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-account-dialog-title"
            className="seller-add-modal portal-dialog-panel portal-dialog-panel--form my-auto w-full max-w-[480px] overflow-y-auto p-4 sm:p-5"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="relative border-b border-slate-200 pb-4 text-center">
              <span className="t-label">BuyWise</span>
              <h3 id="admin-account-dialog-title" className="mt-3 text-2xl font-light text-[#131921]">
                {accountDialog === "reset"
                  ? "Update account password"
                  : `Create ${formatStatusLabel(accountDialog)} account`}
              </h3>
              <button
                type="button"
                onClick={closeAccountDialog}
                disabled={accountSaving || resetSaving || resetSearching}
                aria-label="Close account dialog"
                className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            {accountDialog === "reset" ? (
              <div className="mt-5 space-y-5">
                <p className="text-sm leading-6 text-slate-600">
                  Search using the account&apos;s exact email address or phone number. Enter either one.
                </p>
                <form onSubmit={handlePasswordResetSearch} className="space-y-4">
                  <label className="text-sm font-medium text-slate-700">
                    Email or phone number
                    <input
                      type="text"
                      value={resetLookup}
                      onChange={(event) => {
                        setResetLookup(event.target.value);
                        setResetUser(null);
                        setAccountError("");
                      }}
                      autoCapitalize="none"
                      placeholder="you@example.com or 98XXXXXXXX"
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                    />
                  </label>
                  <div className="flex justify-center">
                    <button type="submit" className="dashboard-action-button w-full max-w-[240px] min-h-0 py-1.5 text-xs" disabled={resetSearching}>
                      {resetSearching ? "Searching..." : "Search"}
                    </button>
                  </div>
                </form>

                {resetUser && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                    <p className="font-semibold text-[#131921]">{resetUser.name} <span className="font-normal text-slate-500">({resetUser.username})</span></p>
                    <p className="mt-1 text-slate-600">{formatStatusLabel(resetUser.role)} · {resetUser.email || resetUser.phone || "No contact details"}</p>
                  </div>
                )}

                {resetUser && (
                  <form onSubmit={handlePasswordResetSubmit} className="space-y-4">
                    <div className="space-y-4">
                      <label className="text-sm font-medium text-slate-700">
                        New password
                        <div className="relative mt-1">
                          <input
                            type={showResetPassword ? "text" : "password"}
                            required
                            minLength={resetUser.role === "delivery" ? 12 : 8}
                            maxLength={128}
                            autoComplete="new-password"
                            value={resetForm.password}
                            onChange={(event) => setResetForm((form) => ({ ...form, password: event.target.value }))}
                            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm outline-none focus:border-[#FFA41C]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetPassword((visible) => !visible)}
                            aria-label={showResetPassword ? "Hide password" : "Show password"}
                            aria-pressed={showResetPassword}
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:bg-slate-100"
                          >
                            {showResetPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                          </button>
                        </div>
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        Confirm password
                        <div className="relative mt-1">
                          <input
                            type={showResetConfirmPassword ? "text" : "password"}
                            required
                            minLength={resetUser.role === "delivery" ? 12 : 8}
                            maxLength={128}
                            autoComplete="new-password"
                            value={resetForm.confirmPassword}
                            onChange={(event) => setResetForm((form) => ({ ...form, confirmPassword: event.target.value }))}
                            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm outline-none focus:border-[#FFA41C]"
                          />
                          <button
                            type="button"
                            onClick={() => setShowResetConfirmPassword((visible) => !visible)}
                            aria-label={showResetConfirmPassword ? "Hide password confirmation" : "Show password confirmation"}
                            aria-pressed={showResetConfirmPassword}
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:bg-slate-100"
                          >
                            {showResetConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                          </button>
                        </div>
                      </label>
                    </div>
                    <label className="block text-sm font-medium text-slate-700">
                      Reason for reset
                      <textarea
                        required
                        minLength={5}
                        maxLength={500}
                        rows={2}
                        value={resetForm.reason}
                        onChange={(event) => setResetForm((form) => ({ ...form, reason: event.target.value }))}
                        className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                      />
                    </label>
                    <p className="text-xs leading-5 text-slate-500">
                      The reset is recorded in the admin audit log. The account owner will be notified; their new password is never emailed.
                    </p>
                    <div className="flex flex-col items-center gap-2 pt-1">
                      <button type="submit" className="dashboard-action-button w-full max-w-[240px] min-h-0 py-1.5 text-xs" disabled={resetSaving}>
                        {resetSaving ? "Updating password..." : "Reset password"}
                      </button>
                      <button type="button" onClick={closeAccountDialog} className="btn-outline h-9 w-full max-w-[240px] px-4 text-xs" disabled={resetSaving}>
                        Close
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ) : (
              <form onSubmit={handleCreateAccountSubmit} className="mt-5 space-y-4">
                <p className="text-sm leading-6 text-slate-600">
                  {accountDialog === "seller"
                    ? "The Seller ID and password are used to sign in. The store stays pending until admin review."
                    : accountDialog === "delivery"
                      ? "Delivery staff use their Delivery ID and password in the delivery portal. Share the password securely."
                      : accountDialog === "admin"
                        ? "Admins sign in with their email and password. The Admin ID is an internal account identifier."
                        : "Create a customer account. The customer will sign in with their email address."}
                </p>
                <div className="space-y-4">
                  <label className="text-sm font-medium text-slate-700">
                    Full name
                    <input
                      required
                      minLength={2}
                      maxLength={100}
                      value={accountForm.name}
                      onChange={(event) => setAccountForm((form) => ({ ...form, name: event.target.value }))}
                      autoComplete="name"
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                    />
                  </label>
                  {accountDialog !== "customer" && (
                    <label className="text-sm font-medium text-slate-700">
                      {accountDialog === "admin" ? "Admin ID (internal)" : `${formatStatusLabel(accountDialog)} ID`}
                      <input
                        required
                        minLength={3}
                        maxLength={30}
                        pattern="[a-z0-9_]+"
                        autoCapitalize="none"
                        autoComplete="username"
                        value={accountForm.username}
                        onChange={(event) => setAccountForm((form) => ({ ...form, username: event.target.value.toLowerCase() }))}
                        placeholder={accountDialog === "delivery" ? "demodeliv1" : "account_id"}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                      />
                    </label>
                  )}
                  <label className="text-sm font-medium text-slate-700">
                    Email address
                    <input
                      required
                      type="email"
                      maxLength={254}
                      value={accountForm.email}
                      onChange={(event) => setAccountForm((form) => ({ ...form, email: event.target.value }))}
                      autoComplete="email"
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                    />
                  </label>
                  <label className="text-sm font-medium text-slate-700">
                    Phone number{accountDialog === "seller" ? " (required)" : " (optional)"}
                    <input
                      type="tel"
                      required={accountDialog === "seller"}
                      pattern="[0-9+() -]{7,20}"
                      value={accountForm.phone}
                      onChange={(event) => setAccountForm((form) => ({ ...form, phone: event.target.value }))}
                      autoComplete="tel"
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                    />
                  </label>
                  {accountDialog === "seller" && (
                    <>
                      <label className="text-sm font-medium text-slate-700">
                        Store name
                        <input
                          required
                          minLength={3}
                          maxLength={120}
                          value={accountForm.store_name}
                          onChange={(event) => setAccountForm((form) => ({ ...form, store_name: event.target.value }))}
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                        />
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        Business address
                        <input
                          required
                          minLength={5}
                          maxLength={250}
                          value={accountForm.business_address}
                          onChange={(event) => setAccountForm((form) => ({ ...form, business_address: event.target.value }))}
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#FFA41C]"
                        />
                      </label>
                    </>
                  )}
                  <label className="text-sm font-medium text-slate-700">
                    Set password
                    <div className="relative mt-1">
                      <input
                        required
                        type={showAccountPassword ? "text" : "password"}
                        minLength={accountDialog === "delivery" ? 12 : 8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={accountForm.password}
                        onChange={(event) => setAccountForm((form) => ({ ...form, password: event.target.value }))}
                        className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm outline-none focus:border-[#FFA41C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAccountPassword((visible) => !visible)}
                        aria-label={showAccountPassword ? "Hide password" : "Show password"}
                        aria-pressed={showAccountPassword}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:bg-slate-100"
                      >
                        {showAccountPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                    <span className="mt-1 block text-xs font-normal text-slate-500">
                      This is the password the account will use to sign in.
                    </span>
                  </label>
                  <label className="text-sm font-medium text-slate-700">
                    Confirm password
                    <div className="relative mt-1">
                      <input
                        required
                        type={showAccountConfirmPassword ? "text" : "password"}
                        minLength={accountDialog === "delivery" ? 12 : 8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={accountForm.confirmPassword}
                        onChange={(event) => setAccountForm((form) => ({ ...form, confirmPassword: event.target.value }))}
                        className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 pr-10 text-sm outline-none focus:border-[#FFA41C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAccountConfirmPassword((visible) => !visible)}
                        aria-label={showAccountConfirmPassword ? "Hide password confirmation" : "Show password confirmation"}
                        aria-pressed={showAccountConfirmPassword}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-500 hover:bg-slate-100"
                      >
                        {showAccountConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                      </button>
                    </div>
                  </label>
                </div>
                {accountError && <p role="alert" className="text-sm text-red-700">{accountError}</p>}
                <div className="flex flex-col items-center gap-2 pt-2">
                  <button type="submit" className="dashboard-action-button w-full max-w-[240px] min-h-0 py-1.5 text-xs" disabled={accountSaving}>
                    {accountSaving ? "Creating account..." : `Create ${formatStatusLabel(accountDialog)} account`}
                  </button>
                  <button type="button" onClick={closeAccountDialog} className="btn-outline h-9 w-full max-w-[240px] px-4 text-xs" disabled={accountSaving}>
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {accountDialog === "reset" && accountError && (
              <p role="alert" className="mt-4 text-sm text-red-700">{accountError}</p>
            )}
            {accountDialog === "reset" && !resetUser && (
              <div className="mt-4 flex justify-center">
                <button type="button" onClick={closeAccountDialog} className="btn-outline h-9 w-full max-w-[240px] px-4 text-xs" disabled={resetSaving || resetSearching}>
                  Close
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmState && (
        <div
          className="portal-dialog-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setConfirmState(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className="auth-modal-panel auth-bubble-dialog portal-dialog-panel portal-dialog-panel--form w-full max-w-[420px] p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative text-center">
              <span className="t-label">BuyWise</span>
              <h3 className="mt-3 text-xl font-light leading-tight tracking-tight text-slate-900">
                {confirmState.title}
              </h3>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => {
                  setConfirmState(null);
                  setConfirmReason("");
                }}
                aria-label="Close confirmation"
                className="absolute right-0 top-0 rounded-full p-1 text-slate-500 hover:bg-black/5 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                runConfirmedAction();
              }}
              className="mt-5 space-y-4"
            >
              {confirmState.requireReason && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Reason</label>
                  <textarea
                    rows={3}
                    value={confirmReason}
                    onChange={(e) => setConfirmReason(e.target.value)}
                    placeholder="Enter a reason to send to this user..."
                    required
                    className="auth-bubble-textarea mt-2"
                  />
                </div>
              )}
              <div className="flex flex-col-reverse gap-3 pt-3">
                <button
                  type="button"
                  disabled={confirmBusy}
                  onClick={() => {
                    setConfirmState(null);
                    setConfirmReason("");
                  }}
                  className="btn-outline w-full"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={confirmBusy}
                  className="dashboard-action-button w-full"
                >
                  {confirmBusy ? <><Loader2 size={14} className="mr-2 inline animate-spin" />Working...</> : "Confirm"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
