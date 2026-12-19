import { useState } from "react";
import { Menu, X } from "lucide-react";

export default function DashboardShell({
  title,
  subtitle,
  items,
  active,
  onChange,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  function selectItem(id) {
    onChange(id);
    setMobileOpen(false);
  }

  return (
    <main className="min-h-[calc(100vh-120px)] bg-slate-100">
      <div className="flex">
        <aside
          className={`${mobileOpen ? "translate-x-0" : "-translate-x-full"} fixed inset-y-0 left-0 z-40 w-64 bg-[#131921] text-white transition-transform md:sticky md:top-0 md:h-screen md:translate-x-0`}
        >
          <div className="flex h-16 items-center justify-between border-b border-slate-700 px-4">
            <div>
              <p className="text-sm font-bold">BuyWise</p>
              <p className="text-xs text-slate-400">{subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded p-1 text-slate-300 hover:bg-slate-800 md:hidden"
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          </div>
          <nav className="space-y-1 p-3">
            {items.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => selectItem(id)}
                className={`flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm ${
                  active === id
                    ? "bg-[#FFA41C] text-[#131921]"
                    : "text-slate-200 hover:bg-[#232F3E]"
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
          <header className="flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-4 md:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded border border-slate-300 p-2 text-slate-700 hover:bg-slate-50 md:hidden"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
          </header>
          <div className="p-4 md:p-6">{children}</div>
        </div>
      </div>
    </main>
  );
}
