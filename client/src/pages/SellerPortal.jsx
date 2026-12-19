import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard, Package, PlusSquare, ShoppingCart, WalletCards, Store,
} from "lucide-react";

import DashboardShell from "../components/dashboard/DashboardShell";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "products", label: "My products", icon: Package },
  { id: "add-product", label: "Add product", icon: PlusSquare },
  { id: "orders", label: "Orders", icon: ShoppingCart },
  { id: "payouts", label: "Earnings and payouts", icon: WalletCards },
  { id: "store", label: "Store profile", icon: Store },
];

const money = (value) =>
  `Rs. ${Number(value || 0).toLocaleString("en-US", {
    maximumFractionDigits: 2,
  })}`;

function StatusBadge({ value }) {
  const status = String(value || "").toLowerCase();
  const classes =
    status === "approved" || status === "delivered" || status === "completed"
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : status === "pending" || status === "requested" || status === "processing"
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : status === "rejected" || status === "cancelled" || status === "suspended"
          ? "bg-red-50 text-red-700 border-red-200"
          : "bg-slate-100 text-slate-700 border-slate-200";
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
      <div className="h-64 animate-pulse rounded-md border border-slate-200 bg-slate-100" />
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

function DataTable({ columns, rows, emptyMessage = "No records." }) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ key: columns[0]?.key, direction: "asc" });
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const result = needle
      ? rows.filter((row) =>
          columns.some((column) =>
            String(row[column.key] ?? "").toLowerCase().includes(needle)
          )
        )
      : [...rows];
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
  }, [columns, query, rows, sort]);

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
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          placeholder="Search"
          className="h-9 rounded-md border border-slate-300 px-3 text-sm outline-none focus:border-[#FFA41C] focus:ring-2 focus:ring-[#FFA41C]/30"
        />
        <p className="text-xs text-slate-500">{filtered.length} records</p>
      </div>
      {visible.length === 0 ? (
        <StateMessage message={emptyMessage} />
      ) : (
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full min-w-[720px] border-collapse text-sm">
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
                <tr key={row.id ?? index} className="border-b border-slate-100 hover:bg-slate-50">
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
          <span className="text-xs text-slate-500">
            {safePage} / {pageCount}
          </span>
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

export default function SellerPortal() {
  const { token, user, seller } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState("overview");
  const [profile, setProfile] = useState(seller);
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [application, setApplication] = useState({
    store_name: "",
    store_description: "",
    contact_email: user?.email || "",
    contact_phone: user?.phone || "",
    business_address: "",
  });
  const [product, setProduct] = useState({
    name: "",
    brand: "",
    category_id: "",
    price: "",
    stock: "",
    short_description: "",
    description: "",
    model_3d: "",
    images: "",
  });
  const [productErrors, setProductErrors] = useState({});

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
      let currentProfile = profile;
      if (!currentProfile) {
        const response = await api("/api/seller/me").catch(() => ({ seller: null }));
        currentProfile = response.seller || null;
        setProfile(currentProfile);
      }
      if (currentProfile?.status === "approved") {
        const [dashboard, products, orders, inventory, payouts] = await Promise.all([
          api("/api/seller/dashboard"),
          api("/api/seller/products"),
          api("/api/seller/orders"),
          api("/api/seller/inventory"),
          api("/api/seller/payouts"),
        ]);
        setData({ dashboard, products, orders, inventory, payouts });
      }
    } catch (err) {
      setError(err.message || "Could not load seller data.");
    } finally {
      setLoading(false);
    }
  }, [api, profile, token]);

  useEffect(() => {
    if (token) Promise.resolve().then(load);
  }, [load, token]);

  async function apply(event) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const result = await api("/api/seller/apply", {
        method: "POST",
        body: JSON.stringify(application),
      });
      setProfile(result);
      toast("Seller application submitted.", "success");
    } catch (err) {
      toast(err.message || "Could not submit application.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function createProduct(event) {
    event.preventDefault();
    const errors = {};
    if (!product.name.trim()) errors.name = "Product name is required.";
    if (!product.brand.trim()) errors.brand = "Brand is required.";
    if (!product.category_id) errors.category_id = "Category ID is required.";
    if (!Number(product.price) || Number(product.price) <= 0) errors.price = "Enter a valid price.";
    if (!String(product.images).trim()) errors.images = "Add at least one image URL.";
    setProductErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    try {
      await api("/api/seller/products", {
        method: "POST",
        body: JSON.stringify({
          ...product,
          category_id: Number(product.category_id),
          price: Number(product.price),
          stock: Number(product.stock || 0),
          images: product.images.split(",").map((url) => url.trim()).filter(Boolean),
        }),
      });
      toast("Product submitted for moderation.", "success");
      await load();
      setProduct({
        name: "",
        brand: "",
        category_id: "",
        price: "",
        stock: "",
        short_description: "",
        description: "",
        model_3d: "",
        images: "",
      });
    } catch (err) {
      toast(err.message || "Could not create product.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (!user) {
    return <main className="min-h-screen bg-slate-100 p-8">Please sign in.</main>;
  }

  if (!loading && !profile) {
    return (
      <main className="min-h-[calc(100vh-120px)] bg-slate-100 p-4 md:p-8">
        <form onSubmit={apply} className="mx-auto max-w-xl rounded-md border border-slate-200 bg-white p-5 md:p-6">
          <h1 className="text-xl font-semibold text-slate-900">Seller application</h1>
          <div className="mt-5 space-y-4">
            {[
              ["store_name", "Store name"],
              ["store_description", "Store description"],
              ["contact_email", "Contact email"],
              ["contact_phone", "Contact phone"],
              ["business_address", "Business address"],
            ].map(([key, label]) => (
              <label key={key} className="block text-sm font-medium text-slate-700">
                {label}
                <input
                  required
                  value={application[key]}
                  onChange={(event) =>
                    setApplication((current) => ({ ...current, [key]: event.target.value }))
                  }
                  className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#FFA41C] focus:ring-2 focus:ring-[#FFA41C]/30"
                />
              </label>
            ))}
          </div>
          {message ? <p className="mt-4 text-sm text-slate-600">{message}</p> : null}
          <button
            type="submit"
            disabled={saving}
            className="mt-5 h-10 rounded-md bg-[#FFA41C] px-4 text-sm font-semibold text-[#131921] hover:bg-[#F89912] disabled:opacity-60"
          >
            {saving ? "Submitting..." : "Submit application"}
          </button>
        </form>
      </main>
    );
  }

  if (profile && profile.status !== "approved") {
    return (
      <main className="min-h-[calc(100vh-120px)] bg-slate-100 p-4 md:p-8">
        <div className="mx-auto max-w-xl rounded-md border border-slate-200 bg-white p-5">
          <h1 className="text-xl font-semibold">Seller application</h1>
          <p className="mt-3 text-sm text-slate-600">
            Status: <StatusBadge value={profile.status} />
          </p>
          {profile.rejection_reason ? (
            <p className="mt-3 text-sm text-red-700">{profile.rejection_reason}</p>
          ) : null}
        </div>
      </main>
    );
  }

  const dashboard = data.dashboard || {};
  const products = Array.isArray(data.products) ? data.products : [];
  const orders = Array.isArray(data.orders) ? data.orders : [];
  const payouts = Array.isArray(data.payouts?.payouts) ? data.payouts.payouts : [];

  const productColumns = [
    { key: "name", label: "Product" },
    { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
    { key: "stock", label: "Stock" },
    { key: "price", label: "Price", render: (value) => money(value) },
  ];
  const orderColumns = [
    { key: "id", label: "Order" },
    { key: "product_name", label: "Product" },
    { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
    { key: "quantity", label: "Quantity" },
  ];

  return (
    <DashboardShell
      title={tab === "overview" ? "Seller overview" : NAV_ITEMS.find((item) => item.id === tab)?.label}
      subtitle="Seller Center"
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
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Object.entries(dashboard.listings || {}).slice(0, 4).map(([key, value]) => (
                  <div key={key} className="rounded-md border border-slate-200 bg-white p-4">
                    <p className="text-sm text-slate-500">{key.replace(/_/g, " ")}</p>
                    <p className="mt-1 text-2xl font-semibold text-slate-900">{String(value)}</p>
                  </div>
                ))}
                {Object.entries(dashboard.financials || {}).slice(0, 4).map(([key, value]) => (
                  <div key={key} className="rounded-md border border-slate-200 bg-white p-4">
                    <p className="text-sm text-slate-500">{key.replace(/_/g, " ")}</p>
                    <p className="mt-1 text-2xl font-semibold text-slate-900">
                      {["gross_sales", "net_earnings", "available_balance", "pending_settlement"].includes(key)
                        ? money(value)
                        : String(value)}
                    </p>
                  </div>
                ))}
              </div>
              <section className="rounded-md border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-4 py-3">
                  <h2 className="font-semibold text-slate-900">Low stock</h2>
                </div>
                {Array.isArray(dashboard.low_stock) && dashboard.low_stock.length ? (
                  <div className="divide-y divide-slate-100">
                    {dashboard.low_stock.slice(0, 8).map((item) => (
                      <div key={item.id} className="flex items-center justify-between px-4 py-3 text-sm">
                        <span className="text-slate-700">{item.name}</span>
                        <span className="font-medium text-red-700">{item.stock} left</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-4 text-sm text-slate-500">No low-stock items.</div>
                )}
              </section>
            </div>
          ) : null}

          {tab === "products" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="mb-3 font-semibold text-slate-900">My products</h2>
              <DataTable columns={productColumns} rows={products} emptyMessage="No products." />
            </section>
          ) : null}

          {tab === "add-product" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="font-semibold text-slate-900">Add product</h2>
              <div className="mt-3 flex gap-2">
                <button type="button" className="border-b-2 border-[#FFA41C] px-3 py-2 text-sm font-semibold">2D</button>
                <button type="button" className="px-3 py-2 text-sm text-slate-600">3D</button>
              </div>
              <form onSubmit={createProduct} className="mt-4 grid gap-3 md:grid-cols-2">
                  {[
                    ["name", "Product name", "text"],
                    ["brand", "Brand", "text"],
                    ["category_id", "Category ID", "number"],
                    ["price", "Price", "number"],
                    ["stock", "Stock", "number"],
                    ["short_description", "Short description", "text"],
                    ["model_3d", "3D GLB URL", "text"],
                    ["images", "Image URLs (comma separated)", "text"],
                  ].map(([key, label, type]) => (
                    <label key={key} className="text-sm font-medium text-slate-700">
                      {label}
                      <input
                        type={type}
                        value={product[key]}
                        onChange={(event) => setProduct((current) => ({ ...current, [key]: event.target.value }))}
                        className="mt-1 h-10 w-full rounded-md border border-slate-300 px-3 font-normal outline-none focus:border-[#FFA41C] focus:ring-2 focus:ring-[#FFA41C]/30"
                      />
                      {productErrors[key] ? (
                        <span className="mt-1 block text-xs text-red-600">{productErrors[key]}</span>
                      ) : null}
                    </label>
                  ))}
                  <label className="text-sm font-medium text-slate-700 md:col-span-2">
                    Description
                    <textarea
                      value={product.description}
                      onChange={(event) => setProduct((current) => ({ ...current, description: event.target.value }))}
                      className="mt-1 min-h-24 w-full rounded-md border border-slate-300 p-3 font-normal outline-none focus:border-[#FFA41C] focus:ring-2 focus:ring-[#FFA41C]/30"
                    />
                  </label>
                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-10 rounded-md bg-[#FFA41C] px-4 text-sm font-semibold text-[#131921] hover:bg-[#F89912] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {saving ? "Saving..." : "Create product"}
                    </button>
                  </div>
                </form>
            </section>
          ) : null}

          {tab === "orders" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="mb-3 font-semibold text-slate-900">Orders</h2>
              <DataTable columns={orderColumns} rows={orders} emptyMessage="No orders." />
            </section>
          ) : null}

          {tab === "payouts" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="mb-3 font-semibold text-slate-900">Payouts</h2>
              <DataTable
                columns={[
                  { key: "id", label: "Payout" },
                  { key: "amount", label: "Amount", render: (value) => money(value) },
                  { key: "status", label: "Status", render: (value) => <StatusBadge value={value} /> },
                  { key: "settlement_reference", label: "Reference" },
                ]}
                rows={payouts}
                emptyMessage="No payout records."
              />
            </section>
          ) : null}

          {tab === "store" ? (
            <section className="rounded-md border border-slate-200 bg-white p-4">
              <h2 className="mb-3 font-semibold text-slate-900">Store profile</h2>
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                {Object.entries(profile || {}).slice(0, 12).map(([key, value]) => (
                  <div key={key} className="border-b border-slate-100 pb-2">
                    <dt className="text-slate-500">{key}</dt>
                    <dd className="break-words text-slate-800">{String(value ?? "—")}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </>
      )}
    </DashboardShell>
  );
}
