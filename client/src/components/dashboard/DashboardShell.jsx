import { useEffect, useState } from "react";
import { Menu } from "lucide-react";

export default function DashboardShell({
  title,
  items,
  active,
  onChange,
  children,
  sellerStyle = false,
  className = "",
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [active]);

  function selectItem(id) {
    onChange(id);
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }

  return (
    <main className={`${className} min-h-[calc(100vh-120px)] bg-page`}>
      <div className="flex">
        <aside
          className={`${sellerStyle ? "w-[240px] border-r border-slate-200 bg-white text-slate-800" : "w-64 bg-[#131921] text-white"} fixed left-0 z-40 ${sellerStyle ? "top-[100px] bottom-0" : "inset-y-0"} ${mobileOpen ? "translate-x-0" : "-translate-x-full"} overflow-hidden transition-transform md:sticky md:top-0 md:h-[calc(100vh-100px)] md:translate-x-0`}
        >
          <nav className="space-y-1 p-3">
            {items.map(({ id, label, icon: Icon, badgeCount = 0 }) => (
              <button
                key={id}
                type="button"
                onClick={() => selectItem(id)}
                aria-label={badgeCount > 0 ? `${label}, ${badgeCount} actions needed` : label}
                className={`admin-sidebar-item flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm ${
                  active === id
                    ? sellerStyle ? "bg-[#fff1e0] text-[#c96a00]" : "bg-[#FFA41C] text-[#131921]"
                    : sellerStyle ? "text-slate-600 hover:bg-slate-100" : "text-slate-200 hover:bg-[#232F3E]"
                }`}
              >
                <Icon size={18} />
                <span>{label}</span>
                {badgeCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                  >
                    {badgeCount > 99 ? "99+" : badgeCount}
                  </span>
                )}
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
          <header className={`${sellerStyle ? "h-14 md:h-0" : "h-16 border-b border-line"} flex items-center gap-3 bg-page px-4 md:px-6`}>
            {sellerStyle ? (
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="admin-menu-trigger rounded-full border border-slate-300 p-2 text-slate-700 hover:bg-white md:hidden"
                aria-label="Open menu"
              >
                <Menu size={20} />
              </button>
            ) : (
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
          <div className="p-3 md:p-4">{children}</div>
        </div>
      </div>
    </main>
  );
}
