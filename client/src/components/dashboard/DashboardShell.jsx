import { useState } from "react";
import { Menu } from "lucide-react";

export default function DashboardShell({
  title,
  subtitle,
  items,
  active,
  onChange,
  children,
  sellerStyle = false,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  function selectItem(id) {
    onChange(id);
    setMobileOpen(false);
  }

  return (
    <main className="min-h-[calc(100vh-120px)] bg-page">
      <div className="flex">
        <aside
          className={`${sellerStyle ? "w-[240px] border-r border-slate-200 bg-white text-slate-800" : (mobileOpen ? "translate-x-0 w-64" : "-translate-x-full w-64")} fixed left-0 z-40 ${sellerStyle ? "top-[100px] bottom-0" : "inset-y-0"} ${sellerStyle ? "" : "bg-[#111111] text-white"} overflow-hidden md:sticky md:top-[100px] md:h-[calc(100vh-100px)]`}
        >
          <div className="flex h-16 items-center border-b border-slate-200 px-4">
            <div>
              <p className="text-sm font-bold">BuyWise</p>
              <p className="text-xs text-slate-400">{subtitle}</p>
            </div>
          </div>
          <nav className="space-y-1 p-3">
            {items.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => selectItem(id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm ${
                  active === id
                    ? sellerStyle ? "bg-[#fff1e0] text-[#c96a00]" : "bg-[#FFA41C] text-[#131921]"
                    : sellerStyle ? "text-slate-600 hover:bg-slate-100" : "text-slate-200 hover:bg-[#232F3E]"
                }`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {mobileOpen ? (
          <button
            type="button"
            aria-label="Close menu overlay"
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 z-30 bg-black/40 md:hidden"
          />
        ) : null}

        <div className="min-w-0 flex-1">
          <header className={`${sellerStyle ? "h-0" : "h-16 border-b border-line"} flex items-center gap-3 bg-page px-4 md:px-6`}>
            {!sellerStyle && (
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded border border-line p-2 text-ink hover:bg-surface"
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
            )}
            {!sellerStyle && <h1 className="t-h3">{title}</h1>}
          </header>
          <div className="p-4 md:p-6">{children}</div>
        </div>
      </div>
    </main>
  );
}
