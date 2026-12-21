import { LogOut, X } from "lucide-react";
import { Link, useRouter } from "../../lib/router";
import { useAuth } from "../../lib/auth";
import { NAV } from "./nav";

export function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { path } = useRouter();
  const {
    user,
    logout,
    activeRole,
    activeJurisdiction,
    setActiveRole,
    setActiveJurisdiction,
  } = useAuth();
  const items = user ? NAV.filter((n) => n.show(user)) : [];
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-ink/40 lg:hidden" onClick={onClose} aria-hidden />}
      <aside aria-label="Primary" className={`bru fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-ink bg-panel shadow-hard transition-transform lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex items-center justify-between px-4 pb-3 pt-4">
          <p className="text-2xl font-bold leading-none tracking-tighter">NYAYA</p>
          <button onClick={onClose} aria-label="Close menu" className="rounded-full border border-ink p-1 lg:hidden"><X className="h-4 w-4" /></button>
        </div>
        <nav className="min-h-0 flex-1 px-3 py-2">
          <ul className="space-y-1.5">
            {items.map((n) => {
              const active = path === n.to || path.startsWith(n.to + "/");
              const Icon = n.icon;
              return (
                <li key={n.to}>
                  <Link to={n.to} onClick={onClose} aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-2.5 rounded-[2px] border px-3 py-2 text-[14px] font-semibold transition ${active ? "border-ink bg-ink text-olive-soft shadow-hard-sm" : "border-transparent hover:border-ink hover:bg-olive-soft"}`}>
                    <Icon className="h-4 w-4 shrink-0" />{n.label}
                  </Link>
                </li>);
            })}
          </ul>
        </nav>
        {user && (
          <div className="m-3 flex items-center gap-2 border border-ink bg-card p-2.5">
            <div className="min-w-0 flex-1 space-y-1 text-sm">
              <p className="truncate font-semibold">{user.display_name || user.id}</p>
              {user.roles.length > 1 ? (
                <select
                  aria-label="Active role context"
                  value={activeRole ?? user.roles[0]}
                  onChange={(event) => setActiveRole(event.target.value)}
                  className="w-full rounded border border-ink bg-card px-1 py-0.5 text-xs"
                >
                  {user.roles.map((role) => <option key={role} value={role}>{role}</option>)}
                </select>
              ) : <p className="label-sm truncate text-ink-soft">{user.roles.join(", ")}</p>}
              {user.jurisdictions.length > 1 ? (
                <select
                  aria-label="Active jurisdiction"
                  value={activeJurisdiction ?? user.jurisdictions[0]}
                  onChange={(event) => setActiveJurisdiction(event.target.value)}
                  className="w-full rounded border border-ink bg-card px-1 py-0.5 text-xs"
                >
                  {user.jurisdictions.map((jurisdiction) => <option key={jurisdiction} value={jurisdiction}>{jurisdiction}</option>)}
                </select>
              ) : <p className="label-sm truncate text-ink-soft">{user.jurisdictions.join(", ")}</p>}
            </div>
            <button onClick={() => logout()} aria-label="Sign out" title="Sign out" className="rounded-full border border-ink p-1.5 hover:bg-olive-soft"><LogOut className="h-4 w-4" /></button>
          </div>)}
      </aside>
    </>
  );
}
