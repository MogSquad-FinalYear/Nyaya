import { Scale, Clapperboard, LayoutDashboard, FilePlus2, Vault, CalendarClock } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { AuthUser } from "../../lib/auth";

export interface NavItem { to: string; label: string; icon: LucideIcon; show: (u: AuthUser) => boolean; full?: boolean }
const has = (u: AuthUser, p: string) => u.permissions.includes(p);

export const NAV: NavItem[] = [
  { to: "/cases", label: "Cases", icon: LayoutDashboard, show: () => true },
  { to: "/filing", label: "File a case", icon: FilePlus2, show: (u) => has(u, "filing:submit") },
  { to: "/documents", label: "Documents", icon: Vault, show: (u) => has(u, "documents:read") },
  { to: "/schedule", label: "Hearings", icon: CalendarClock, show: (u) => has(u, "scheduling:write") },
  { to: "/law", label: "Legal assistant", icon: Scale, show: () => true, full: true },
  { to: "/video", label: "Video evidence", icon: Clapperboard, show: () => true, full: true },
];
/** Pages that own their full-height layout (chat). */
export const isFullPage = (p: string) => NAV.some((n) => n.full && (p === n.to || p.startsWith(n.to + "/")));
