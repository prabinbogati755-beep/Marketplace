import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../hooks/useAuth";

export default function SellerPortal() {
  const { token, user, seller } = useAuth();
  const [tab, setTab] = useState("overview");
  const [profile, setProfile] = useState(seller);
  const [data, setData] = useState({});
  const [message, setMessage] = useState("");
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

  const api = useCallback(async (path, options = {}) => {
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
  }, [token]);

  const load = useCallback(async () => {
    setMessage("");
    try {
      if (!profile) {
        const response = await api("/api/seller/me").catch(() => ({ seller: null }));
        setProfile(response.seller || null);
      }
      if (profile?.status === "approved") {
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
      setMessage(err.message);
    }
  }, [api, profile]);

  useEffect(() => {
    if (token) Promise.resolve().then(load);
  }, [token, load]);

  async function apply(event) {
    event.preventDefault();
    try {
      setProfile(await api("/api/seller/apply", { method: "POST", body: JSON.stringify(application) }));
      setMessage("Application submitted.");
    } catch (err) {
      setMessage(err.message);
    }
  }

  async function createProduct(event) {
    event.preventDefault();
    try {
      await api("/api/seller/products", {
        method: "POST",
        body: JSON.stringify({
          ...product,
          category_id: Number(product.category_id),
          price: Number(product.price),
          stock: Number(product.stock),
          images: product.images.split(",").map((url) => url.trim()).filter(Boolean),
        }),
      });
      setMessage("Product submitted for moderation.");
      await load();
    } catch (err) {
      setMessage(err.message);
    }
  }

  if (!user) return <main className="min-h-screen bg-[#EAEDED] p-8">Please sign in.</main>;
  if (!profile) {
    return (
      <main className="min-h-screen bg-[#EAEDED] py-8">
        <form onSubmit={apply} className="mx-auto max-w-xl space-y-3 rounded-xl bg-white p-6">
          <h1 className="text-2xl font-bold">Apply to sell</h1>
          {[
            ["store_name", "Store name"],
            ["store_description", "Store description"],
            ["contact_email", "Contact email"],
            ["contact_phone", "Contact phone"],
            ["business_address", "Business address"],
          ].map(([key, label]) => (
            <input
              key={key}
              required
              className="w-full rounded-lg border p-2"
              placeholder={label}
              value={application[key]}
              onChange={(e) => setApplication((current) => ({ ...current, [key]: e.target.value }))}
            />
          ))}
          {message && <p className="text-sm text-blue-700">{message}</p>}
          <button className="rounded-lg bg-[#FFA41C] px-4 py-2 font-semibold">Submit application</button>
        </form>
      </main>
    );
  }

  if (profile.status !== "approved") {
    return (
      <main className="min-h-screen bg-[#EAEDED] p-8">
        <div className="mx-auto max-w-xl rounded-xl bg-white p-6">
          <h1 className="text-2xl font-bold">Seller application</h1>
          <p className="mt-3">Status: <strong>{profile.status}</strong></p>
          {profile.rejection_reason && <p className="mt-2 text-red-700">{profile.rejection_reason}</p>}
        </div>
      </main>
    );
  }

  const dashboard = data.dashboard || {};
  const products = Array.isArray(data.products) ? data.products : data.products?.products || [];

  return (
    <main className="min-h-screen bg-[#EAEDED] py-8">
      <div className="mx-auto max-w-6xl px-4">
        <h1 className="mb-5 text-2xl font-bold">Seller portal · {profile.store_name}</h1>
        {message && <p className="mb-4 rounded-lg bg-blue-50 p-3 text-sm">{message}</p>}
        <div className="grid gap-5 md:grid-cols-[220px_1fr]">
          <nav className="h-fit rounded-xl bg-white p-2">
            {["overview", "products", "orders", "inventory", "payouts"].map((item) => (
              <button key={item} type="button" onClick={() => setTab(item)} className={`block w-full rounded-lg px-3 py-2 text-left capitalize ${tab === item ? "bg-amber-100 font-semibold" : "hover:bg-slate-50"}`}>
                {item}
              </button>
            ))}
          </nav>
          <section className="rounded-xl bg-white p-5">
            {tab === "overview" && (
              <div className="space-y-5">
                <div>
                  <h2 className="mb-3 font-bold">Listings</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {Object.entries(dashboard.listings || {}).map(([key, value]) => (
                      <div key={key} className="rounded-lg border p-4">
                        <p className="text-sm text-slate-500 capitalize">{key.replace(/_/g, " ")}</p>
                        <p className="text-xl font-bold">{String(value)}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="mb-3 font-bold">Financials</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {Object.entries(dashboard.financials || {}).map(([key, value]) => (
                      <div key={key} className="rounded-lg border p-4">
                        <p className="text-sm text-slate-500 capitalize">{key.replace(/_/g, " ")}</p>
                        <p className="text-xl font-bold">{String(value)}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border p-4">
                  <p className="font-semibold">Low-stock items</p>
                  <p className="mt-1 text-sm text-slate-600">
                    {Array.isArray(dashboard.low_stock) ? dashboard.low_stock.length : 0}
                  </p>
                </div>
              </div>
            )}

            {tab === "products" && (
              <div className="grid gap-5 lg:grid-cols-2">
                <form onSubmit={createProduct} className="space-y-2">
                  {[
                    ["name", "Name"],
                    ["brand", "Brand"],
                    ["category_id", "Category ID"],
                    ["price", "Price"],
                    ["stock", "Stock"],
                    ["short_description", "Short description"],
                    ["model_3d", "3D GLB URL"],
                    ["images", "Image URLs (comma separated)"],
                  ].map(([key, label]) => (
                    <input key={key} required={["name", "brand", "category_id", "price", "stock", "images"].includes(key)} className="w-full rounded-lg border p-2" placeholder={label} value={product[key]} onChange={(e) => setProduct((current) => ({ ...current, [key]: e.target.value }))} />
                  ))}
                  <textarea className="w-full rounded-lg border p-2" placeholder="Description" value={product.description} onChange={(e) => setProduct((current) => ({ ...current, description: e.target.value }))} />
                  <button className="rounded-lg bg-[#FFA41C] px-4 py-2 font-semibold">Create product</button>
                </form>
                <div className="space-y-2">
                  {products.map((item) => (
                    <div key={item.id} className="rounded-lg border p-3 text-sm">
                      <strong>{item.name}</strong> · {item.status} · stock {item.stock}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {["orders", "inventory", "payouts"].includes(tab) && (
              <pre className="max-h-[560px] overflow-auto rounded-lg bg-slate-50 p-4 text-xs">{JSON.stringify(data[tab] || [], null, 2)}</pre>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
