import { useState, type ReactNode } from "react";
import { Menu } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { CourtHeader } from "./CourtHeader";
import { isFullPage } from "./nav";
import { useRouter } from "../../lib/router";

export function AppShell({ children }: { children: ReactNode }) {
  const { path } = useRouter();
  const [open, setOpen] = useState(false);
  const full = isFullPage(path);
  return (
    <div className="flex h-screen w-screen overflow-hidden bg-canvas">
      <Sidebar open={open} onClose={() => setOpen(false)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="bru flex items-center gap-2 border-b border-ink bg-panel px-3 py-2 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-full border border-ink bg-card p-1.5"><Menu className="h-4 w-4" /></button>
          <span className="text-lg font-bold tracking-tighter">NYAYA</span>
        </div>
        {!full && <CourtHeader />}
        <main className={`min-h-0 flex-1 ${full ? "overflow-hidden" : "bru overflow-y-auto"}`}>{children}</main>
      </div>
    </div>
  );
}
