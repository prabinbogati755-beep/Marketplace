import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";

export default function DashboardShell({
  title,
  items,
  active,
  onChange,
  children,
  sellerStyle = false,
  className = "",
  accountName = "",
  accountRole = "",
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [active]);

  function selectItem(id) {
    onChange(id);
    setMobileOpen(false);
    window.scrollTo(0, 0);
  }

  function toggleSidebarFromEmptyArea(event) {
    if (window.innerWidth < 768) return;
    const target = event.target;
    if (target instanceof Element && target.closest("button, a")) return;
    setCollapsed((current) => !current);
  }

  return (
    <main className={`${className} min-h-[calc(100vh-120px)] bg-page`}>
      <div className="flex">
        <aside
          className={`${collapsed ? "md:w-[76px]" : "md:w-64"} fixed left-0 z-40 top-[100px] bottom-0 w-64 border-r border-[#203b4b] bg-[#172d3d] text-white ${mobileOpen ? "translate-x-0" : "-translate-x-full"} overflow-visible transition-all md:sticky md:top-0 md:h-screen md:translate-x-0`}
          onClick={toggleSidebarFromEmptyArea}
        >
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-md bg-white/10 text-slate-300 md:hidden"
            aria-label="Close menu"
          >
            <X size={17} />
          </button>
          {!collapsed && <p className="mx-5 mb-2 mt-4 text-[10px] font-bold uppercase tracking-[0.16em] text-[#8ea3ae]">Workspace</p>}
          <nav className={`space-y-1 ${collapsed ? "md:px-2" : "px-3"}`}>
            {items.map(({ id, label, icon: Icon, badgeCount = 0 }) => (
              <button
                key={id}
                type="button"
                onClick={() => selectItem(id)}
                aria-label={badgeCount > 0 ? `${label}, ${badgeCount} actions needed` : label}
                title={collapsed ? label : undefined}
                className={`admin-sidebar-item flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-sm ${collapsed ? "md:justify-center md:px-0" : ""} ${
                  active === id
                    ? "bg-[#FFA41C] text-[#131921]"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon size={18} />
                <span className={collapsed ? "md:hidden" : ""}>{label}</span>
                {badgeCount > 0 && (
                  <span
                    aria-hidden="true"
                    className={`ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white ${collapsed ? "md:hidden" : ""}`}
                  >
                    {badgeCount > 99 ? "99+" : badgeCount}
                  </span>
                )}
              </button>
            ))}
          </nav>
          <div className={`absolute bottom-0 left-0 right-0 border-t border-white/10 p-3 ${collapsed ? "md:px-2" : ""}`}>
            <div className={`flex items-center gap-3 rounded-md px-2 py-2 ${collapsed ? "md:justify-center" : ""}`}>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#FFA41C] text-sm font-bold text-[#131921]">
                {(accountName || "B").slice(0, 1).toUpperCase()}
              </span>
                <div className={`min-w-0 ${collapsed ? "md:hidden" : ""}`}>
                  <p className="truncate text-sm font-semibold text-white">{accountName || "BuyWise account"}</p>
                  <p className="text-[10px] uppercase tracking-[0.12em] text-slate-400">{accountRole || "Portal"}</p>
                </div>
            </div>
          </div>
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
