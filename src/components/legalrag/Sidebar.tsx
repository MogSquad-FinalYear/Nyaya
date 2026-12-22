import { useEffect, useMemo, useState } from "react";
import {
  ChevronRight,
  FileText,
  Loader2,
  MessagesSquare,
  RotateCw,
  Search,
  SquarePen,
  Trash2,
} from "lucide-react";
import type { CaseRelation, MyCase, MyCaseDocument } from "../../lib/api/legalrag";
import type { Conversation } from "../../lib/legalragHistory";
import { groupByRecency } from "../../lib/legalragHistory";
import { DocumentPreview } from "./DocumentPreview";
import { LrBadge } from "./ui";

const RELATION_LABEL: Record<CaseRelation, string> = {
  registrar: "Registrar access",
  jurisdiction: "Your jurisdiction",
  assigned_judge: "Assigned to you",
  filed: "Filed by you",
  advocate: "Advocate on record",
  in_custody: "Party in custody",
};

/** Whether questions about the case can draw on this document yet. */
function IndexBadge({ doc }: { doc: MyCaseDocument }) {
  switch (doc.index_status) {
    case "indexed":
      return <LrBadge tone="success">Indexed</LrBadge>;
    case "queued":
    case "indexing":
      return <LrBadge tone="info">Indexing…</LrBadge>;
    case "failed":
      return (
        <span title={doc.index_error ?? "Indexing failed"}>
          <LrBadge tone="danger">Failed</LrBadge>
        </span>
      );
    default:
      return null;
  }
}

/** Show a filter box once the list gets long (registrars and clerks see many cases). */
const FILTER_THRESHOLD = 6;

export function LegalRagSidebar({
  conversations,
  activeConversationId,
  onSelectConversation,
  onDeleteConversation,
  onNewChat,
  cases,
  casesLoading,
  casesError,
  onRetryCases,
  activeCaseId,
  onSelectCase,
}: {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onNewChat: () => void;
  cases: MyCase[];
  casesLoading: boolean;
  casesError: string | null;
  onRetryCases: () => void;
  activeCaseId: string | null;
  onSelectCase: (id: string | null) => void;
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [filter, setFilter] = useState("");
  const [preview, setPreview] = useState<{ caseInfo: MyCase; doc: MyCaseDocument } | null>(null);
  const grouped = groupByRecency(conversations);

  // The active case (e.g. from a reopened chat) is always shown open.
  useEffect(() => {
    if (activeCaseId) setExpanded((prev) => (prev.has(activeCaseId) ? prev : new Set(prev).add(activeCaseId)));
  }, [activeCaseId]);

  const visibleCases = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return cases;
    return cases.filter(
      (c) => c.case_number.toLowerCase().includes(q) || c.title.toLowerCase().includes(q),
    );
  }, [cases, filter]);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <aside className="hidden w-72 shrink-0 flex-col gap-5 overflow-y-auto border-r border-[var(--lr-border)] bg-[var(--lr-bg-elevated)] px-4 py-5 lg:flex">
      <button
        onClick={onNewChat}
        className="flex w-full items-center gap-2 rounded-lg border border-[var(--lr-border)] px-3 py-2 text-left text-sm font-medium text-[var(--lr-text)] hover:bg-[var(--lr-bg-subtle)]"
      >
        <SquarePen className="h-4 w-4 text-[var(--lr-text-faint)]" />
        New chat
      </button>

      <div>
        <p className="mb-1.5 px-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--lr-text-faint)]">
          History
        </p>
        {grouped.length === 0 ? (
          <p className="px-0.5 text-xs text-[var(--lr-text-faint)]">
            Your past questions will show up here once you ask one.
          </p>
        ) : (
          <div className="space-y-3">
            {grouped.map(([bucket, items]) => (
              <div key={bucket}>
                <p className="mb-1 px-0.5 text-[10px] font-medium uppercase tracking-wide text-[var(--lr-text-faint)]">
                  {bucket}
                </p>
                <div className="space-y-0.5">
                  {items.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => onSelectConversation(c.id)}
                      className={`group flex w-full items-center gap-2 rounded-md border border-l-[3px] border-transparent px-2.5 py-1.5 text-left text-[13px] ${
                        c.id === activeConversationId
                          ? "border-l-[var(--lr-accent)] bg-[var(--lr-brand-soft)] text-[var(--lr-brand)]"
                          : "text-[var(--lr-text-muted)] hover:bg-[var(--lr-bg-subtle)]"
                      }`}
                    >
                      <MessagesSquare className="h-3.5 w-3.5 shrink-0 opacity-70" />
                      <span className="min-w-0 flex-1 truncate">{c.title}</span>
                      <Trash2
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteConversation(c.id);
                        }}
                        className="h-3.5 w-3.5 shrink-0 opacity-0 hover:text-[var(--lr-danger)] group-hover:opacity-100"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="mb-1.5 px-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--lr-text-faint)]">
          Consultation
        </p>
        <button
          onClick={() => onSelectCase(null)}
          className={`flex w-full items-center gap-2 rounded-md border border-l-[3px] border-transparent px-2.5 py-1.5 text-left text-[13px] ${
            activeCaseId === null
              ? "border-l-[var(--lr-accent)] bg-[var(--lr-brand-soft)] text-[var(--lr-brand)]"
              : "text-[var(--lr-text-muted)] hover:bg-[var(--lr-bg-subtle)]"
          }`}
        >
          <MessagesSquare className="h-3.5 w-3.5" />
          General question
        </button>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between px-0.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--lr-text-faint)]">
            My cases
          </p>
          <button
            onClick={onRetryCases}
            disabled={casesLoading}
            title="Refresh cases"
            aria-label="Refresh cases"
            className="rounded p-0.5 text-[var(--lr-text-faint)] hover:bg-[var(--lr-bg-subtle)] hover:text-[var(--lr-text-muted)] disabled:opacity-40"
          >
            <RotateCw className={`h-3 w-3 ${casesLoading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {cases.length > FILTER_THRESHOLD && (
          <div className="mb-2 flex items-center gap-1.5 rounded-md border border-[var(--lr-border)] bg-[var(--lr-bg)] px-2 focus-within:border-[var(--lr-accent)]">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--lr-text-faint)]" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filter by case number or title"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-xs text-[var(--lr-text)] outline-none"
            />
          </div>
        )}

        {casesLoading && cases.length === 0 ? (
          <p className="flex items-center gap-2 px-0.5 text-xs text-[var(--lr-text-faint)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading your cases…
          </p>
        ) : casesError && cases.length === 0 ? (
          <div className="px-0.5 text-xs">
            <p className="text-[var(--lr-danger)]">{casesError}</p>
            <button
              onClick={onRetryCases}
              className="mt-1 text-[var(--lr-text-muted)] underline hover:text-[var(--lr-text)]"
            >
              Try again
            </button>
          </div>
        ) : cases.length === 0 ? (
          <p className="px-0.5 text-xs leading-relaxed text-[var(--lr-text-faint)]">
            No cases are linked to your account. Cases you're connected to in the
            court system show up here, with the documents uploaded for them on
            the Documents page.
          </p>
        ) : visibleCases.length === 0 ? (
          <p className="px-0.5 text-xs text-[var(--lr-text-faint)]">No cases match “{filter}”.</p>
        ) : (
          <div className="space-y-1">
            {visibleCases.map((c) => {
              const active = activeCaseId === c.case_id;
              const open = expanded.has(c.case_id);
              return (
                <div key={c.case_id}>
                  <div
                    className={`flex items-stretch rounded-md border border-l-[3px] border-transparent ${
                      active
                        ? "border-l-[var(--lr-accent)] bg-[var(--lr-brand-soft)]"
                        : "hover:bg-[var(--lr-bg-subtle)]"
                    }`}
                  >
                    <button
                      onClick={() => toggle(c.case_id)}
                      aria-label={open ? `Hide documents of ${c.case_number}` : `Show documents of ${c.case_number}`}
                      aria-expanded={open}
                      className="flex shrink-0 items-center px-1 text-[var(--lr-text-faint)] hover:text-[var(--lr-text-muted)]"
                    >
                      <ChevronRight className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-90" : ""}`} />
                    </button>
                    <button
                      onClick={() => {
                        onSelectCase(c.case_id);
                        if (!open) toggle(c.case_id);
                      }}
                      title={`Ask about ${c.case_number}`}
                      className="min-w-0 flex-1 py-1.5 pr-2 text-left"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`min-w-0 flex-1 truncate text-[13px] font-medium ${
                            active ? "text-[var(--lr-brand)]" : "text-[var(--lr-text)]"
                          }`}
                        >
                          {c.case_number}
                        </span>
                        <span className="shrink-0 text-[11px] text-[var(--lr-text-faint)]">
                          {c.documents.length}
                        </span>
                      </div>
                      <p className="truncate text-[11px] text-[var(--lr-text-muted)]">{c.title}</p>
                      <p className="truncate text-[10.5px] text-[var(--lr-text-faint)]">
                        {RELATION_LABEL[c.relation] ?? c.relation}
                        {c.status ? ` · ${c.status}` : ""}
                      </p>
                    </button>
                  </div>

                  {open && (
                    <div className="ml-4 mt-1 space-y-1 border-l border-[var(--lr-border)] pl-2">
                      {c.documents.length === 0 ? (
                        <p className="py-1 text-[11px] leading-relaxed text-[var(--lr-text-faint)]">
                          No documents yet. Upload them on the Documents page with
                          case number {c.case_number}.
                        </p>
                      ) : (
                        c.documents.map((d) => (
                          <button
                            key={d.document_id}
                            onClick={() => setPreview({ caseInfo: c, doc: d })}
                            title="Click to preview"
                            className="flex w-full items-start gap-1.5 rounded-md border border-[var(--lr-border)] bg-[var(--lr-bg)] px-2 py-1.5 text-left hover:border-[var(--lr-accent)] hover:bg-[var(--lr-bg-subtle)]"
                          >
                            <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--lr-text-faint)]" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-medium text-[var(--lr-text)]">
                                {d.title}
                              </span>
                              <span className="flex items-center gap-1.5">
                                <span className="min-w-0 truncate text-[10.5px] text-[var(--lr-text-faint)]">
                                  {d.doc_type} · v{d.version_no}
                                </span>
                                <IndexBadge doc={d} />
                              </span>
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {preview && (
        <DocumentPreview
          caseInfo={preview.caseInfo}
          doc={preview.doc}
          onClose={() => setPreview(null)}
        />
      )}
    </aside>
  );
}
