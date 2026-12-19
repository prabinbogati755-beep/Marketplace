import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CircleDollarSign,
  LayoutDashboard,
  MessageSquareText,
  Package,
  ScrollText,
  Settings,
  ShoppingCart,
  Store,
  Users,
} from "lucide-react";

import DashboardShell from "../components/dashboard/DashboardShell";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "approvals", label: "Approvals", icon: Store },
  { id: "users", label: "Users", icon: Users },
  { id: "products", label: "Products", icon: Package },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "reports", label: "Reports", icon: MessageSquareText },
  { id: "categories", label: "Categories", icon: Settings },
  { id: "payouts", label: "Payouts", icon: CircleDollarSign },
  { id: "logs", label: "Activity log", icon: ScrollText },
];

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;

function StatusBadge({ value }) {
  const status = String(value || "").toLowerCase();
  const classes =
    status === "approved" || status === "active" || status === "completed" || status === "delivered"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "pending" || status === "requested" || status === "open"
        ? "border-amber-200 bg-amber-50 text-amber-700"
        : status === "rejected" || status === "suspended" || status === "cancelled"
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-slate-200 bg-slate-100 text-slate-700";
  return (
    <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${classes}`}>
      {value || "Unknown"}
    </span>
  );
}

function Skeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((id) => (
          <div key={id} className="h-24 animate-pulse rounded-md border border-slate-200 bg-slate-100" />
        ))}
      </div>
      <div className="h-72 animate-pulse rounded-md border border-slate-200 bg-slate-100" />
    </div>
  );
}

function StateMessage({ type = "empty", message, onRetry }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-5 py-10 text-center">
      <p className="font-medium text-slate-800">{message}</p>
      {type === "error" ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#FFA41C]"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

function DataTable({ columns, rows, emptyMessage = "No records.", onRowClick }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState({ key: columns[0]?.key, direction: "asc" });
  const [page, setPage] = useState(1);
  const pageSize = 8;
  const statusOptions = useMemo(
    () =>
      [...new Set(rows.map((row) => String(row.status || "").toLower).filter(Boolean))].sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let result = [...rows];
    if (needle) {
      result = result.filter((row) =>
        columns.some((column) =>
          String(row[column.key] ?? "").toLowerCase().includes(needle)
        )
      );
    }
    if (status !== "all") {
      result = result.filter((row) => String(row.status || "").toLowerCase() === status);
    }
    const key = sort.key;
    return result.sort((a, b) => {
      const av = a[key] ?? "";
      const bv = b[key] ?? "";
      const comparison =
        typeof av === "number" && typeof bv === "number"
          ? av - bv
          : String(av).localeCompare(String(bv), undefined, { numeric: true });
      return sort.direction === "asc" ? comparison : -comparison;
    });
  }, [columns, query, rows, sort, status]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  function changeSort(key) {
    setPage(1);
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: "asc" }
    );
  }

  return (
    <div>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          placeholder="Search"
          className="h-9 rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-[#FFA41C] focus:ring-2 focus:ring-[#FFA41C]/30"
        />
        {statusOptions.length ? (
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="all">All statuses</option>
            {statusOptions.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
        ) : null}
        <p className="text-xs text-slate-500 sm:ml-auto">{filtered.length} records</p>
      </div>
      {visible.length === 0 ? (
        <StateMessage message={emptyMessage} />
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                {columns.map((column) => (
                  <th key={column.key} className="border-b border-slate-200 px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => changeSort(column.key)}
                      className="font-semibold hover:text-slate-900"
                    >
                      {column.label}
                      {sort.key === column.key ? (sort.direction === "asc" ? " ↑" : " ↓") : ""}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row, index) => (
                <tr
                  key={row.id ?? index}
                  onClick={() => onRowClick?.(row)}
                  className={`${onRowClick ? "cursor-pointer" : ""} border-b border-slate-100 hover:bg-slate-50`}
                >
                  {columns.map((column) => (
                    <td key={column.key} className="px-3 py-3 text-slate-700">
                      {column.render ? column.render(row[column.key], row) : String(row[column.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered.length > pageSize ? (
        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={safePage === 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-xs text-slate-500">{safePage} / {pageCount}</span>
          <button
            type="button"
            disabled={safePage === pageCount}
            onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ConfirmDialog({ open, title, message, confirmLabel = "Confirm", onCancel, onConfirm }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="w-full max-w-md rounded-md bg-white p-5">
        <h2 id="confirm-title" className="text-lg font-semibold text-slate-900">{title}</h2>
        <p className="mt-2 text-sm text-slate-600">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          <button type="button" onClick={onConfirm} className="rounded-md bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-300">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPortal() {
  const { token, user } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState("overview");
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(null);
  const [drawer, setDrawer] = useState(null);
  const [approvalTab, setApprovalTab] = useState("sellers");
  const [salesFrom, setSalesFrom] = useState("");
  const [salesTo, setSalesTo] = useState("");

  async function downloadCsv(path, filename) {
    try {
      const response = await fetch(path, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Could not export CSV.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      toast("CSV export downloaded.", "success");
    } catch (err) {
      toast(err.message || "Could not export CSV.", "error");
    }
  }

  const api = useCallback(
    async (path, options = {}) => {
      const response = await fetch(path, {
        ...options,
        headers: {
          ...(options.body ? { "Content-Type": "application/json" } : {}),
          Authorization: `Bearer ${token}`,
          ...(options.headers || {}),
        },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "Request failed.");
      return body;
    },
    [token]
  );

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const endpoints = {
        overview: "/api/admin/overview",
        users: "/api/admin/users",
        sellers: "/api/admin/sellers",
        products: "/api/admin/products",
        orders: "/api/admin/orders",
        returns: "/api/admin/returns",
        reports: "/api/admin/reports",
        reviews: "/api/admin/reviews",
        settings: "/api/admin/settings",
        payouts: "/api/admin/payouts",
        logs: "/api/admin/logs",
      };
      const [overview, users, sellers, products, orders, returns, reports, reviews, settings, payouts, logs] =
        await Promise.all(Object.values(endpoints).map((endpoint) => api(endpoint)));
      setData({ overview, users, sellers, products, orders, returns, reports, reviews, settings, payouts, logs });
    } catch (err) {
      setError(err.message || "Could not load admin data.");
    } finally {
      setLoading(false);
    }
  }, [api, token]);

  useEffect(() => {
    if (token) Promise.resolve().then(load);
  }, [load, token]);

  async function runAction(action) {
    try {
      await action();
      toast("Change saved.", "success");
      await load();
    } catch (err) {
      toast(err.message || "Could not save change.", "error");
    } finally {
      setConfirm(null);
    }
  }

  if (!user) return <main className="min-h-screen bg-slate-100 p-8">Please sign in.</main>;
  if (user.role !== "admin") {
    return <main className="min-h-screen bg-slate-100 p-8">Administrator access required.</main>;
  }

  const overview = data.overview || {};
  const usersRows = Array.isArray(data.users) ? data.users : [];
  const sellerRows = Array.isArray(data.sellers) ? data.sellers : [];
  const productRows = Array.isArray(data.products) ? data.products : [];
  const orderRows = Array.isArray(data.orders) ? data.orders : [];
  const reportRows = Array.isArray(data.reports) ? data.reports : [];
  const payoutRows = Array.isArray(data.payouts) ? data.payouts : [];
  const logRows = Array.isArray(data.logs) ? data.logs : [];

  const overviewCards = [
    ["Customers", overview.users?.total],
    ["Sellers", overview.sellers?.approved],
    ["Products", overview.products?.total],
    ["Orders", overview.orders?.total],
  ];

  const userColumns = [
    { key: "id", label: "ID" },
    { key: "name", label: "Customer" },
    { key: "email", label: "Email" },
    { key: "role", label: "Role" },
    { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
  ];
  const sellerColumns = [
    { key: "id", label: "ID" },
    { key: "store_name", label: "Store" },
    { key: "user_email", label: "Email" },
    { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
  ];
  const productColumns = [
    { key: "id", label: "ID" },
    { key: "name", label: "Product" },
    { key: "category", label: "Category" },
    { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
  ];
  const orderColumns = [
    { key: "id", label: "Order" },
    { key: "username", label: "Customer" },
    { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
    { key: "total", label: "Total", render: (value) => money(value) },
  ];

  return (
    <DashboardShell
      title={NAV_ITEMS.find((item) => item.id === tab)?.label || "Admin"}
      subtitle="Admin"
      items={NAV_ITEMS}
      active={tab}
      onChange={setTab}
    >
      {loading ? (
        <Skeleton />
      ) : error ? (
        <StateMessage type="error" message={error} onRetry={load} />
      ) : (
        <>
          {tab === "overview" ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold text-slate-900">Overview</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <input type="date" value={salesFrom} onChange={(e) => setSalesFrom(e.target.value)} aria-label="Sales from" className="h-9 rounded border border-slate-300 px-2 text-sm" />
                  <input type="date" value={salesTo} onChange={(e) => setSalesTo(e.target.value)} aria-label="Sales to" className="h-9 rounded border border-slate-300 px-2 text-sm" />
                  <button type="button" onClick={() => downloadCsv(`/api/admin/exports/sales.csv?from=${encodeURIComponent(salesFrom)}&to=${encodeURIComponent(salesTo)}`, "sales-report.csv")} className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm font-semibold hover:bg-slate-50">
                    Sales report
                  </button>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {overviewCards.map(([label, value]) => (
                  <div key={label} className="rounded-md border border-slate-200 bg-white p-4">
                    <p className="text-sm text-slate-500">{label}</p>
                    <p className="mt-1 text-2xl font-semibold text-slate-900">{String(value ?? "0")}</p>
                  </div>
                ))}
              </div>
              <section className="rounded-md border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-4 py-3">
                  <h2 className="font-semibold text-slate-900">Recent activity</h2>
                </div>
                {logRows.length ? (
                  <div className="divide-y divide-slate-100">
                    {logRows.slice(0, 8).map((log) => (
                      <div key={log.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                        <span className="text-slate-700">{log.action}</span>
                        <span className="shrink-0 text-xs text-slate-500">
                          {log.created_at ? new Date(log.created_at).toLocaleString() : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 text-sm text-slate-500">No recent activity.</div>
                )}
              </section>
            </div>
          ) : null}

          {tab === "users" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">Users</h2>
                <button type="button" onClick={() => downloadCsv("/api/admin/exports/users.csv", "users.csv")} className="h-9 rounded-md border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50">Export CSV</button>
              </div>
              <DataTable
                columns={userColumns}
                rows={usersRows}
                emptyMessage="No customers."
                onRowClick={(row) => setDrawer({ type: "user", row })}
              />
            </section>
          ) : null}

          {tab === "approvals" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="mb-3 font-semibold text-slate-900">Approvals</h2>
              <div className="mb-3 flex gap-2 border-b border-slate-200">
                <button type="button" onClick={() => setApprovalTab("sellers")} className={`px-3 py-2 text-sm ${approvalTab === "sellers" ? "border-b-2 border-[#FFA41C] font-semibold" : "text-slate-600"}`}>Seller applications</button>
                <button type="button" onClick={() => setApprovalTab("products")} className={`px-3 py-2 text-sm ${approvalTab === "products" ? "border-b-2 border-[#FFA41C] font-semibold" : "text-slate-600"}`}>Pending products</button>
              </div>
              {approvalTab === "products" ? (
                <DataTable
                  columns={productColumns}
                  rows={productRows.filter((row) => row.status === "pending")}
                  emptyMessage="No pending products."
                />
              ) : (
              <DataTable
                columns={[
                  ...sellerColumns,
                  {
                    key: "actions",
                    label: "Actions",
                    render: (_, row) => (
                      <div className="flex gap-2">
                        {row.status !== "approved" ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirm({
                                title: "Approve seller",
                                message: `Approve ${row.store_name}?`,
                                confirmLabel: "Approve",
                                action: () =>
                                  api(`/api/admin/sellers/${row.id}/review`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ action: "approve" }),
                                  }),
                              });
                            }}
                            className="rounded border border-emerald-300 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                          >
                            Approve
                          </button>
                        ) : null}
                        {row.status === "approved" ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirm({
                                title: "Suspend seller",
                                message: `Suspend ${row.store_name}?`,
                                confirmLabel: "Suspend",
                                action: () =>
                                  api(`/api/admin/sellers/${row.id}/review`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ action: "suspend" }),
                                  }),
                              });
                            }}
                            className="rounded border border-red-300 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Suspend
                          </button>
                        ) : null}
                      </div>
                    ),
                  },
                ]}
                rows={sellerRows}
                emptyMessage="No sellers."
                onRowClick={(row) => setDrawer({ type: "seller", row })}
              />
              )}
            </section>
          ) : null}

          {tab === "products" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">Products</h2>
                <button type="button" onClick={() => downloadCsv("/api/admin/exports/products.csv", "products.csv")} className="h-9 rounded-md border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50">Export CSV</button>
              </div>
              <DataTable
                columns={[
                  ...productColumns,
                  {
                    key: "actions",
                    label: "Actions",
                    render: (_, row) =>
                      row.status === "pending" ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirm({
                                title: "Approve product",
                                message: `Approve ${row.name}?`,
                                confirmLabel: "Approve",
                                action: () =>
                                  api(`/api/admin/products/${row.id}/moderate`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ action: "approve" }),
                                  }),
                              });
                            }}
                            className="rounded border border-emerald-300 px-2 py-1 text-xs font-semibold text-emerald-700"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setConfirm({
                                title: "Reject product",
                                message: `Reject ${row.name}?`,
                                confirmLabel: "Reject",
                                action: () =>
                                  api(`/api/admin/products/${row.id}/moderate`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ action: "reject", reason: "Rejected from admin panel" }),
                                  }),
                              });
                            }}
                            className="rounded border border-red-300 px-2 py-1 text-xs font-semibold text-red-700"
                          >
                            Reject
                          </button>
                        </div>
                      ) : null,
                  },
                ]}
                rows={productRows}
                emptyMessage="No products."
                onRowClick={(row) => setDrawer({ type: "product", row })}
              />
            </section>
          ) : null}

          {tab === "orders" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">Orders</h2>
                <button type="button" onClick={() => downloadCsv("/api/admin/exports/orders.csv", "orders.csv")} className="h-9 rounded-md border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50">Export CSV</button>
              </div>
              <DataTable
                columns={orderColumns}
                rows={orderRows}
                emptyMessage="No orders."
                onRowClick={(row) => setDrawer({ type: "order", row })}
              />
            </section>
          ) : null}

          {["reports", "payouts", "logs"].includes(tab) ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">
                  {NAV_ITEMS.find((item) => item.id === tab)?.label}
                </h2>
                {tab === "payouts" ? <button type="button" onClick={() => downloadCsv("/api/admin/exports/payouts.csv", "payouts.csv")} className="h-9 rounded-md border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50">Export CSV</button> : null}
                {tab === "logs" ? <button type="button" onClick={() => downloadCsv("/api/admin/exports/activity.csv", "activity.csv")} className="h-9 rounded-md border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50">Export CSV</button> : null}
              </div>
              <DataTable
                columns={[
                  { key: "id", label: "ID" },
                  { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
                  { key: "created_at", label: "Date" },
                ]}
                rows={
                  tab === "reports"
                    ? reportRows
                    : tab === "payouts"
                      ? payoutRows
                      : logRows
                }
                emptyMessage={`No ${tab}.`}
              />
            </section>
          ) : null}

          {tab === "categories" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="font-semibold text-slate-900">Platform settings</h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {Object.entries(data.settings || {}).map(([key, value]) => (
                  <label key={key} className="text-sm font-medium text-slate-700">
                    {key.replace(/_/g, " ")}
                    <input
                      defaultValue={value}
                      disabled
                      className="mt-1 h-10 w-full rounded-md border border-slate-300 bg-slate-50 px-3"
                    />
                  </label>
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}

      {drawer ? (
        <div className="fixed inset-y-0 right-0 z-40 w-full max-w-md overflow-y-auto bg-white p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{drawer.type} details</h2>
            <button type="button" onClick={() => setDrawer(null)} className="rounded border border-slate-300 px-3 py-1.5 text-sm">
              Close
            </button>
          </div>
          <dl className="mt-5 space-y-3 text-sm">
            {Object.entries(drawer.row).slice(0, 20).map(([key, value]) => (
              <div key={key} className="grid grid-cols-[140px_1fr] gap-3 border-b border-slate-100 pb-2">
                <dt className="font-medium text-slate-500">{key}</dt>
                <dd className="break-words text-slate-800">{String(value ?? "—")}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title}
        message={confirm?.message}
        confirmLabel={confirm?.confirmLabel}
        onCancel={() => setConfirm(null)}
        onConfirm={() => runAction(confirm.action)}
      />
    </DashboardShell>
  );
}
