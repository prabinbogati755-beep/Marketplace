import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Box,
  Download,
  LayoutDashboard,
  Loader2,
  Package,
  Search,
  ShoppingCart,
  Upload,
  Users,
  X,
} from "lucide-react";

import DashboardShell from "../components/dashboard/DashboardShell";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const NAV_ITEMS = [
  { id: "overview", label: "Dashboard", icon: LayoutDashboard },
  { id: "users", label: "Users", icon: Users },
  { id: "products", label: "Products", icon: Package },
  { id: "requests3d", label: "3D Requests", icon: Box },
  { id: "orders", label: "Orders", icon: ShoppingCart },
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

function StatusBadge({ value, className = "" }) {
  const status = String(value || "").toLowerCase();
  const label = status ? status.replace(/_/g, " ") : "Unknown";
  const classes =
    status === "approved" || status === "active" || status === "ready" || status === "delivered" || status === "paid"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "pending" || status === "requested" || status === "in_review" || status === "in_progress" || status === "placed" || status === "processing"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : status === "rejected" || status === "suspended" || status === "declined" || status === "cancelled" || status === "failed"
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

export default function AdminPortal() {
  const { token, user } = useAuth();
  const { showToast } = useToast();

  const [section, setSection] = useState("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Data collections
  const [overview, setOverview] = useState(null);
  const [sellers, setSellers] = useState([]);
  const [usersData, setUsersData] = useState({ users: [], total: 0, page: 1, limit: 10 });
  const [products, setProducts] = useState([]);
  const [requests3d, setRequests3d] = useState([]);
  const [orders, setOrders] = useState([]);

  // Filters & selection
  const [userSearch, setUserSearch] = useState("");
  const [userRole, setUserRole] = useState("all");
  const [userPage, setUserPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  const [productSearch, setProductSearch] = useState("");
  const [productStatus, setProductStatus] = useState("all");
  const [selectedProduct, setSelectedProduct] = useState(null);

  const [reqSearch, setReqSearch] = useState("");
  const [reqStatus, setReqStatus] = useState("all");
  const [selectedReq, setSelectedReq] = useState(null);
  const [reqForm, setReqForm] = useState({ status: "requested", admin_note: "", model_url: "", model_object_key: "" });
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [savingReq, setSavingReq] = useState(false);

  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Confirmation modal for destructive/reasoned actions
  const [confirmState, setConfirmState] = useState(null);
  const [confirmReason, setConfirmReason] = useState("");
  const [confirmBusy, setConfirmBusy] = useState(false);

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
      const [ov, sel, prods, reqs, ords] = await Promise.all([
        api("/api/admin/overview"),
        api("/api/admin/sellers"),
        api("/api/admin/products"),
        api("/api/admin/3d-requests"),
        api("/api/admin/orders"),
      ]);
      setOverview(ov);
      setSellers(Array.isArray(sel) ? sel : []);
      setProducts(Array.isArray(prods) ? prods : []);
      setRequests3d(Array.isArray(reqs) ? reqs : []);
      setOrders(Array.isArray(ords) ? ords : []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [api, token]);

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
    Promise.resolve().then(() => {
      loadCore();
    });
  }, [loadCore]);

  useEffect(() => {
    Promise.resolve().then(() => {
      loadUsers();
    });
  }, [loadUsers]);

  function selectRequest(r) {
    setSelectedReq(r);
    if (r) {
      setReqForm({
        status: r.status || "requested",
        admin_note: r.admin_note || "",
        model_url: r.model_url || "",
        model_object_key: r.model_object_key || "",
      });
    }
  }

  async function handleExportUsersCsv() {
    setExportingCsv(true);
    try {
      const params = new URLSearchParams();
      if (userSearch.trim()) params.set("search", userSearch.trim());
      if (userRole !== "all") params.set("role", userRole);
      const qs = params.toString();
      const res = await fetch(`/api/admin/users/export.csv${qs ? `?${qs}` : ""}`, {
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
      link.download = `buywise-users-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast("Users CSV exported.", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setExportingCsv(false);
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
      const dataUrl = await fileToDataUrl(file);
      const uploaded = await api("/api/uploads/file", {
        method: "POST",
        body: JSON.stringify({
          kind: "model_3d",
          productId: selectedReq.product_id,
          fileName: file.name,
          mimeType: "model/gltf-binary",
          data: dataUrl,
        }),
      });
      setReqForm((prev) => ({
        ...prev,
        model_url: uploaded.url,
        model_object_key: uploaded.objectKey,
      }));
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
    setSavingReq(true);
    try {
      const updated = await api(`/api/admin/3d-requests/${selectedReq.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          status: nextStatus,
          admin_note: reqForm.admin_note,
          model_url: reqForm.model_url,
          model_object_key: reqForm.model_object_key,
        }),
      });
      showToast(`3D request updated to ${nextStatus.replace(/_/g, " ")}.`, "success");
      await loadCore();
      setSelectedReq((prev) => (prev ? { ...prev, ...updated } : null));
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

  const filteredProducts = useMemo(() => {
    const needle = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productStatus !== "all" && String(p.status || "").toLowerCase() !== productStatus) return false;
      if (!needle) return true;
      return (
        String(p.name || "").toLowerCase().includes(needle) ||
        String(p.seller_name || "").toLowerCase().includes(needle) ||
        String(p.category || "").toLowerCase().includes(needle)
      );
    });
  }, [products, productSearch, productStatus]);

  const filteredRequests = useMemo(() => {
    const needle = reqSearch.trim().toLowerCase();
    return requests3d.filter((r) => {
      if (reqStatus !== "all" && String(r.status || "").toLowerCase() !== reqStatus) return false;
      if (!needle) return true;
      return (
        String(r.product_name || "").toLowerCase().includes(needle) ||
        String(r.seller_name || "").toLowerCase().includes(needle) ||
        String(r.seller_email || "").toLowerCase().includes(needle)
      );
    });
  }, [requests3d, reqSearch, reqStatus]);

  const filteredOrders = useMemo(() => {
    const needle = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatus !== "all" && String(o.status || "").toLowerCase() !== orderStatus) return false;
      if (!needle) return true;
      return (
        String(o.id).includes(needle) ||
        String(o.customer_name || "").toLowerCase().includes(needle) ||
        String(o.customer_email || "").toLowerCase().includes(needle)
      );
    });
  }, [orders, orderSearch, orderStatus]);

  const userTotalPages = Math.max(1, Math.ceil((usersData.total || 0) / (usersData.limit || 10)));

  return (
    <DashboardShell
      title={NAV_ITEMS.find((i) => i.id === section)?.label || "Dashboard"}
      subtitle={user?.name || "Admin"}
      items={NAV_ITEMS}
      active={section}
      onChange={setSection}
    >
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
          {/* DASHBOARD OVERVIEW */}
          {section === "overview" && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase text-slate-500">Registered Users</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{overview?.users?.total ?? 0}</p>
                  <p className="mt-1 text-xs text-slate-500">{overview?.users?.active ?? 0} active accounts</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase text-slate-500">Products</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{overview?.products?.total ?? 0}</p>
                  <p className="mt-1 text-xs text-slate-500">{overview?.products?.pending ?? 0} pending review</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase text-slate-500">3D Model Requests</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{requests3d.length}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {requests3d.filter((r) => ["requested", "in_review", "in_progress"].includes(r.status)).length} open
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold uppercase text-slate-500">Orders & Revenue</p>
                  <p className="mt-2 text-2xl font-bold text-slate-900">{money(overview?.orders?.gross_revenue)}</p>
                  <p className="mt-1 text-xs text-slate-500">{overview?.orders?.total ?? 0} total orders</p>
                </div>
              </div>

              {/* Seller Applications Queue */}
              <div className="rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Seller Applications</h2>
                    <p className="text-xs text-slate-500">Approve, reject, or suspend seller accounts.</p>
                  </div>
                </div>
                {sellers.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">No seller applications found.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Store</th>
                          <th className="px-4 py-3">Contact</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {sellers.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3">
                              <p className="font-semibold text-slate-900">{s.store_name}</p>
                              <p className="text-xs text-slate-500">{s.business_address || "—"}</p>
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-600">
                              <p>{s.contact_email || s.user_email}</p>
                              <p>{s.contact_phone || "—"}</p>
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge value={s.status} />
                            </td>
                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex gap-2">
                                {s.status !== "approved" && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const result = await api(`/api/admin/sellers/${s.id}/review`, {
                                          method: "PATCH",
                                          body: JSON.stringify({ action: "approve" }),
                                        });
                                        if (result.seller_login_id) {
                                          showToast(
                                            `Seller approved. Seller ID: ${result.seller_login_id}. The applicant can finish setup in their BuyWise account.`,
                                            "success"
                                          );
                                        } else {
                                          showToast("Seller status updated.", "success");
                                        }
                                        await loadCore();
                                      } catch (err) {
                                        showToast(err.message, "error");
                                      }
                                    }}
                                    className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                  >
                                    Approve
                                  </button>
                                )}
                                {s.status === "pending" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({
                                        title: `Reject ${s.store_name}?`,
                                        requireReason: true,
                                        onConfirm: async (reason) => {
                                          const result = await api(`/api/admin/sellers/${s.id}/review`, {
                                            method: "PATCH",
                                            body: JSON.stringify({ action: "reject", reason }),
                                          });
                                          showToast(
                                            result.email_notification?.sent
                                              ? "Seller rejected and email sent."
                                              : "Seller rejected, but the email was not delivered. Check SMTP configuration.",
                                            result.email_notification?.sent ? "success" : "error"
                                          );
                                          await loadCore();
                                        },
                                      })
                                    }
                                    className="rounded-md border border-red-200 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                                  >
                                    Reject
                                  </button>
                                )}
                                {s.status === "approved" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmState({
                                        title: `Suspend ${s.store_name}?`,
                                        requireReason: true,
                                        onConfirm: async (reason) => {
                                          await api(`/api/admin/sellers/${s.id}/review`, {
                                            method: "PATCH",
                                            body: JSON.stringify({ action: "suspend", reason }),
                                          });
                                          showToast("Seller suspended.", "success");
                                          await loadCore();
                                        },
                                      })
                                    }
                                    className="rounded-md border border-red-200 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                                  >
                                    Suspend
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* USERS DIRECTORY & CSV EXPORT */}
          {section === "users" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                  <div className="relative min-w-[200px] flex-1">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={userSearch}
                      onChange={(e) => {
                        setUserSearch(e.target.value);
                        setUserPage(1);
                      }}
                      placeholder="Search users by name, email, or phone..."
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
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
                  </select>
                </div>
                <button
                  type="button"
                  disabled={exportingCsv}
                  onClick={handleExportUsersCsv}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Download size={15} />
                  <span>{exportingCsv ? "Exporting..." : "Export CSV"}</span>
                </button>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className={`${selectedUser ? "lg:col-span-8" : "lg:col-span-12"} overflow-hidden rounded-[28px] border border-slate-200 bg-white`}>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left text-base">
                      <thead className="border-b border-slate-200 bg-slate-50 text-sm font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-6 py-4">User</th>
                          <th className="px-6 py-4">Phone</th>
                          <th className="px-6 py-4">Role</th>
                          <th className="px-6 py-4">Status</th>
                          <th className="px-6 py-4">Created</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {usersData.users.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                              No matching users found.
                            </td>
                          </tr>
                        ) : (
                          usersData.users.map((u) => (
                            <tr
                              key={u.id}
                              onClick={() => setSelectedUser(u)}
                              className={`cursor-pointer odd:bg-white even:bg-slate-50/50 hover:bg-[#fff8ef] ${
                                selectedUser?.id === u.id
                                  ? "bg-[#fff1e0] odd:bg-[#fff1e0] even:bg-[#fff1e0]"
                                  : ""
                              }`}
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-4">
                                  {u.avatar_url ? (
                                    <img
                                      src={u.avatar_url}
                                      alt={u.name}
                                      className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-base font-medium text-slate-600">
                                      {(u.name || "U").charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-slate-900">{u.name}</p>
                                    <p className="truncate text-sm text-slate-500">{u.email || "—"}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-6 py-4 text-slate-600">{u.phone || "—"}</td>
                              <td className="px-6 py-4 capitalize text-slate-700">{u.role}</td>
                              <td className="px-6 py-4">
                                <StatusBadge value={u.status} className="px-4 py-1 text-sm" />
                              </td>
                              <td className="px-6 py-4 text-sm text-slate-500">{formatDate(u.created_at)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4 text-sm text-slate-500">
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
                  <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-3">
                        {selectedUser.avatar_url ? (
                          <img
                            src={selectedUser.avatar_url}
                            alt={selectedUser.name}
                            className="h-12 w-12 rounded-full border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-600">
                            {(selectedUser.name || "U").charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h3 className="font-bold text-slate-900">{selectedUser.name}</h3>
                          <p className="text-xs text-slate-500">{selectedUser.email}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedUser(null)}
                        aria-label="Close user detail"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Role</span>
                        <span className="font-medium capitalize text-slate-900">{selectedUser.role}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Phone</span>
                        <span className="text-slate-900">{selectedUser.phone || "—"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Status</span>
                        <StatusBadge value={selectedUser.status} />
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Joined</span>
                        <span className="text-slate-900">{formatDate(selectedUser.created_at)}</span>
                      </div>
                    </div>

                    {selectedUser.id !== user?.id && (
                      <div className="mt-5 pt-4 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title:
                                selectedUser.status === "suspended"
                                  ? `Reactivate ${selectedUser.name}?`
                                  : `Suspend ${selectedUser.name}?`,
                              requireReason: selectedUser.status !== "suspended",
                              onConfirm: async (reason) => {
                                const nextStatus = selectedUser.status === "suspended" ? "active" : "suspended";
                                const updated = await api(`/api/admin/users/${selectedUser.id}/status`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ status: nextStatus, reason }),
                                });
                                showToast(`User ${nextStatus}.`, "success");
                                setSelectedUser((prev) => (prev ? { ...prev, ...updated } : null));
                                await loadUsers();
                              },
                            })
                          }
                          className={`w-full rounded-lg px-4 py-2 text-xs font-semibold ${
                            selectedUser.status === "suspended"
                              ? "bg-emerald-600 text-white hover:bg-emerald-700"
                              : "border border-red-200 text-red-600 hover:bg-red-50"
                          }`}
                        >
                          {selectedUser.status === "suspended" ? "Reactivate User" : "Suspend User"}
                        </button>
                      </div>
                    )}
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* PRODUCTS MODERATION */}
          {section === "products" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="relative min-w-[200px] flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search products by name, seller, or category..."
                    className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <select
                  value={productStatus}
                  onChange={(e) => setProductStatus(e.target.value)}
                  aria-label="Filter products by status"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className={`${selectedProduct ? "lg:col-span-8" : "lg:col-span-12"} overflow-hidden rounded-xl border border-slate-200 bg-white`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3">Seller</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Price</th>
                          <th className="px-4 py-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredProducts.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                              No matching products.
                            </td>
                          </tr>
                        ) : (
                          filteredProducts.map((p) => (
                            <tr
                              key={p.id}
                              onClick={() => setSelectedProduct(p)}
                              className={`cursor-pointer hover:bg-slate-50 ${
                                selectedProduct?.id === p.id ? "bg-blue-50/60" : ""
                              }`}
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                    {p.image ? (
                                      <img src={p.image} alt={p.name} className="h-full w-full object-cover" />
                                    ) : null}
                                  </div>
                                  <span className="font-semibold text-slate-900">{p.name}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3 text-slate-600">{p.seller_name || "BuyWise"}</td>
                              <td className="px-4 py-3 text-slate-600">{p.category || "—"}</td>
                              <td className="px-4 py-3 font-medium text-slate-900">{money(p.price)}</td>
                              <td className="px-4 py-3">
                                <StatusBadge value={p.status} />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selectedProduct && (
                  <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="font-bold text-slate-900">{selectedProduct.name}</h3>
                        <p className="text-xs text-slate-500">{selectedProduct.seller_name || "BuyWise"}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(null)}
                        aria-label="Close product detail"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    {selectedProduct.image && (
                      <img
                        src={selectedProduct.image}
                        alt={selectedProduct.name}
                        className="mt-4 h-40 w-full rounded-lg border border-slate-200 object-contain bg-slate-50"
                      />
                    )}

                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Category</span>
                        <span>{selectedProduct.category || "—"}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Price</span>
                        <span className="font-semibold">{money(selectedProduct.price)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Status</span>
                        <StatusBadge value={selectedProduct.status} />
                      </div>
                    </div>

                    {selectedProduct.short_description && (
                      <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                        {selectedProduct.short_description}
                      </p>
                    )}

                    <div className="mt-5 flex flex-col gap-2">
                      {selectedProduct.status !== "approved" && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const upd = await api(`/api/admin/products/${selectedProduct.id}/moderate`, {
                                method: "PATCH",
                                body: JSON.stringify({ action: "approve" }),
                              });
                              showToast("Product approved.", "success");
                              setSelectedProduct((prev) => (prev ? { ...prev, ...upd } : null));
                              await loadCore();
                            } catch (err) {
                              showToast(err.message, "error");
                            }
                          }}
                          className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Approve Product
                        </button>
                      )}
                      {selectedProduct.status !== "rejected" && (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmState({
                              title: `Reject ${selectedProduct.name}?`,
                              requireReason: true,
                              onConfirm: async (reason) => {
                                const upd = await api(`/api/admin/products/${selectedProduct.id}/moderate`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ action: "reject", reason }),
                                });
                                showToast("Product rejected.", "success");
                                setSelectedProduct((prev) => (prev ? { ...prev, ...upd } : null));
                                await loadCore();
                              },
                            })
                          }
                          className="w-full rounded-lg border border-red-200 px-4 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                        >
                          Reject Product
                        </button>
                      )}
                    </div>
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* 3D REQUESTS MANAGEMENT */}
          {section === "requests3d" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="relative min-w-[200px] flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Search 3D requests by product or seller..."
                    className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <select
                  value={reqStatus}
                  onChange={(e) => setReqStatus(e.target.value)}
                  aria-label="Filter 3D requests by status"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="all">All statuses</option>
                  <option value="requested">Requested</option>
                  <option value="in_review">In Review</option>
                  <option value="in_progress">In Progress</option>
                  <option value="ready">Ready</option>
                  <option value="declined">Declined</option>
                </select>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className={`${selectedReq ? "lg:col-span-7" : "lg:col-span-12"} overflow-hidden rounded-xl border border-slate-200 bg-white`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Product</th>
                          <th className="px-4 py-3">Seller</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Requested</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRequests.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-8 text-center text-slate-500">
                              No 3D model requests found.
                            </td>
                          </tr>
                        ) : (
                          filteredRequests.map((r) => (
                            <tr
                              key={r.id}
                              onClick={() => selectRequest(r)}
                              className={`cursor-pointer hover:bg-slate-50 ${
                                selectedReq?.id === r.id ? "bg-blue-50/60" : ""
                              }`}
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                                    {r.product_images?.[0] ? (
                                      <img
                                        src={r.product_images[0]}
                                        alt={r.product_name}
                                        className="h-full w-full object-cover"
                                      />
                                    ) : null}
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
                  </div>
                </div>

                {selectedReq && (
                  <aside className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="font-bold text-slate-900">{selectedReq.product_name}</h3>
                        <p className="text-xs text-slate-500">
                          Seller: {selectedReq.seller_name} ({selectedReq.seller_email})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedReq(null)}
                        aria-label="Close 3D request detail"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    {Array.isArray(selectedReq.product_images) && selectedReq.product_images.length > 0 && (
                      <div className="mt-4 grid grid-cols-3 gap-2">
                        {selectedReq.product_images.map((img, idx) => (
                          <img
                            key={idx}
                            src={img}
                            alt={`${selectedReq.product_name} ${idx + 1}`}
                            className="h-20 w-full rounded-lg border border-slate-200 object-cover"
                          />
                        ))}
                      </div>
                    )}

                    {selectedReq.seller_note && (
                      <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                        <span className="font-semibold">Seller note:</span> {selectedReq.seller_note}
                      </div>
                    )}

                    <div className="mt-4 space-y-3">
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
                        <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs font-medium text-slate-700 hover:border-blue-400">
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
                          <p className="mt-1 truncate text-xs text-emerald-700">
                            Attached: {reqForm.model_url}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Admin Note</label>
                        <textarea
                          rows={2}
                          value={reqForm.admin_note}
                          onChange={(e) => setReqForm({ ...reqForm, admin_note: e.target.value })}
                          placeholder="Notes for seller or reason if declined..."
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-blue-500"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2">
                        <button
                          type="button"
                          disabled={savingReq}
                          onClick={() => handleSave3dRequest()}
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                        >
                          {savingReq ? "Saving..." : "Save Update"}
                        </button>
                        <button
                          type="button"
                          disabled={savingReq || !reqForm.model_url}
                          onClick={() => handleSave3dRequest("ready")}
                          className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                        >
                          Mark Ready & Publish
                        </button>
                      </div>
                    </div>
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* ORDERS */}
          {section === "orders" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="relative min-w-[200px] flex-1">
                  <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search orders by ID or customer..."
                    className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <select
                  value={orderStatus}
                  onChange={(e) => setOrderStatus(e.target.value)}
                  aria-label="Filter orders by status"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-500"
                >
                  <option value="all">All statuses</option>
                  <option value="pending">Pending</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="processing">Processing</option>
                  <option value="shipped">Shipped</option>
                  <option value="delivered">Delivered</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className={`${selectedOrder ? "lg:col-span-8" : "lg:col-span-12"} overflow-hidden rounded-xl border border-slate-200 bg-white`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Order</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Payment</th>
                          <th className="px-4 py-3">Total</th>
                          <th className="px-4 py-3">Date</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredOrders.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                              No matching orders.
                            </td>
                          </tr>
                        ) : (
                          filteredOrders.map((o) => (
                            <tr
                              key={o.id}
                              onClick={() => setSelectedOrder(o)}
                              className={`cursor-pointer hover:bg-slate-50 ${
                                selectedOrder?.id === o.id ? "bg-blue-50/60" : ""
                              }`}
                            >
                              <td className="px-4 py-3 font-semibold text-slate-900">#{o.id}</td>
                              <td className="px-4 py-3 text-slate-700">{o.customer_name || o.ship_receiver_name}</td>
                              <td className="px-4 py-3">
                                <StatusBadge value={o.status} />
                              </td>
                              <td className="px-4 py-3">
                                <StatusBadge value={o.payment_status} />
                              </td>
                              <td className="px-4 py-3 font-medium text-slate-900">{money(o.total)}</td>
                              <td className="px-4 py-3 text-xs text-slate-500">{formatDate(o.created_at)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selectedOrder && (
                  <aside className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="font-bold text-slate-900">Order #{selectedOrder.id}</h3>
                        <p className="text-xs text-slate-500">{formatDate(selectedOrder.created_at)}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedOrder(null)}
                        aria-label="Close order detail"
                        className="rounded p-1 text-slate-400 hover:bg-slate-100"
                      >
                        <X size={16} />
                      </button>
                    </div>

                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Receiver</span>
                        <span>{selectedOrder.ship_receiver_name}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Phone</span>
                        <span>{selectedOrder.ship_phone}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Total</span>
                        <span className="font-semibold">{money(selectedOrder.total)}</span>
                      </div>
                    </div>

                    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Order Status</label>
                        <select
                          value={selectedOrder.status}
                          onChange={async (e) => {
                            const status = e.target.value;
                            try {
                              await api(`/api/admin/orders/${selectedOrder.id}/status`, {
                                method: "PATCH",
                                body: JSON.stringify({ status }),
                              });
                              showToast("Order status updated.", "success");
                              setSelectedOrder((prev) => (prev ? { ...prev, status } : null));
                              await loadCore();
                            } catch (err) {
                              showToast(err.message, "error");
                            }
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                        >
                          <option value="pending">Pending</option>
                          <option value="confirmed">Confirmed</option>
                          <option value="processing">Processing</option>
                          <option value="shipped">Shipped</option>
                          <option value="delivered">Delivered</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">Payment Status</label>
                        <select
                          value={selectedOrder.payment_status}
                          onChange={async (e) => {
                            const payment_status = e.target.value;
                            try {
                              await api(`/api/admin/orders/${selectedOrder.id}/payment-status`, {
                                method: "PATCH",
                                body: JSON.stringify({ payment_status }),
                              });
                              showToast("Payment status updated.", "success");
                              setSelectedOrder((prev) => (prev ? { ...prev, payment_status } : null));
                              await loadCore();
                            } catch (err) {
                              showToast(err.message, "error");
                            }
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
                        >
                          <option value="pending">Pending</option>
                          <option value="paid">Paid</option>
                          <option value="failed">Failed</option>
                        </select>
                      </div>
                    </div>
                  </aside>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Confirmation Dialog */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmState(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">{confirmState.title}</h3>
            {confirmState.requireReason && (
              <textarea
                rows={3}
                value={confirmReason}
                onChange={(e) => setConfirmReason(e.target.value)}
                placeholder="Enter reason..."
                className="mt-3 w-full rounded-lg border border-slate-300 p-2.5 text-sm outline-none focus:border-blue-500"
              />
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmState(null);
                  setConfirmReason("");
                }}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={runConfirmedAction}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {confirmBusy ? "Working..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
