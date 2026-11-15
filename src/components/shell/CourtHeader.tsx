import { useState } from "react";
import { Plus, Search } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useRouter } from "../../lib/router";
import { Btn, SelectInput, TextInput } from "../bru/ui";

export function CourtHeader() {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [q, setQ] = useState("");
  const canDocs = user?.permissions.includes("documents:read");
  const [scope, setScope] = useState<"cases" | "documents">("cases");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = q.trim(); if (!t) return;
    navigate(scope === "cases" || !canDocs ? `/cases?q=${encodeURIComponent(t)}` : `/documents?q=${encodeURIComponent(t)}`);
  };
  return (
    <div className="bru border-b border-ink bg-panel px-3 py-2 sm:px-5">
      <div className="flex items-center gap-2">
        <form onSubmit={submit} role="search" className="flex min-w-0 flex-1 items-center gap-1.5">
          {canDocs && <SelectInput aria-label="Search in" value={scope} onChange={(e) => setScope(e.target.value as "cases" | "documents")} className="!w-auto !rounded-full"><option value="cases">Cases</option><option value="documents">Documents</option></SelectInput>}
          <div className="relative min-w-0 flex-1 sm:max-w-md"><Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-ink-soft" />
            <TextInput aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="!rounded-full !pl-8" /></div>
        </form>
        {user?.permissions.includes("filing:submit") && <Btn variant="primary" onClick={() => navigate("/filing")}><Plus className="h-4 w-4" />File a case</Btn>}
      </div>
    </div>
  );
}
