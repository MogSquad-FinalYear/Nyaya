import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, FolderOpen, MessagesSquare, Pencil, Trash2 } from "lucide-react";
import type { Conversation } from "../../lib/api/videorag";

function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (days < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { day: "numeric", month: "short" });
}

/** Saved VideoRAG chats, grouped under the case number each was asked in. */
export function ConversationHistory({
  conversations,
  loading,
  activeId,
  focusCaseId,
  onOpen,
  onRename,
  onDelete,
}: {
  conversations: Conversation[];
  loading: boolean;
  activeId: string | null;
  /** Case to keep expanded (the case currently in scope). */
  focusCaseId: string | null;
  onOpen: (c: Conversation) => void;
  onRename: (c: Conversation, title: string) => Promise<void>;
  onDelete: (c: Conversation) => Promise<void>;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Newest activity first inside each case; cases ordered by their latest chat; "No case" last.
  const groups = useMemo(() => {
    const by = new Map<string, Conversation[]>();
    for (const c of conversations) by.set(c.case_id ?? "", [...(by.get(c.case_id ?? "") ?? []), c]);
    for (const list of by.values()) list.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    return [...by.entries()].sort(([a, la], [b, lb]) =>
      !a ? 1 : !b ? -1 : lb[0].updated_at.localeCompare(la[0].updated_at));
  }, [conversations]);

  useEffect(() => {
    if (focusCaseId) setCollapsed((c) => { const n = new Set(c); n.delete(focusCaseId); return n; });
  }, [focusCaseId]);
  useEffect(() => { if (editing) inputRef.current?.select(); }, [editing]);

  const toggle = (key: string) =>
    setCollapsed((c) => { const n = new Set(c); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  async function commitRename(c: Conversation) {
    const title = draft.trim();
    setEditing(null);
    if (!title || title === c.title) return;
    setBusyId(c.id);
    try { await onRename(c, title); } catch { window.alert("Could not rename the conversation."); } finally { setBusyId(null); }
  }

  async function remove(c: Conversation) {
    if (!window.confirm(`Delete "${c.title}" and its messages?`)) return;
    setBusyId(c.id);
    try { await onDelete(c); } catch { window.alert("Could not delete the conversation."); } finally { setBusyId(null); }
  }

  return (
    <div>
      <p className="mb-1.5 flex items-center justify-between px-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--lr-text-faint)]">
        History
        <span className="font-medium tracking-normal">{conversations.length}</span>
      </p>
      {loading && conversations.length === 0 ? (
        <p className="px-0.5 text-xs text-[var(--lr-text-faint)]">Loading conversations…</p>
      ) : conversations.length === 0 ? (
        <p className="px-0.5 text-xs leading-relaxed text-[var(--lr-text-faint)]">
          Your questions are saved here, grouped by case number, once you ask one.
        </p>
      ) : (
        <div className="space-y-2">
          {groups.map(([caseKey, list]) => {
            const open = !collapsed.has(caseKey);
            return (
              <section key={caseKey || "__none"} aria-label={caseKey ? `Conversations for case ${caseKey}` : "Conversations with no case"}>
                <button
                  onClick={() => toggle(caseKey)}
                  aria-expanded={open}
                  className={`flex w-full items-center gap-1.5 rounded-md px-1 py-1 text-left text-[12px] font-semibold text-[var(--lr-text)] ${
                    caseKey && caseKey === focusCaseId ? "bg-[var(--lr-accent-soft)]" : ""
                  }`}
                >
                  {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--lr-accent)]" />
                  <span className="truncate" title={caseKey || "No case number"}>{caseKey || "No case number"}</span>
                  <span className="ml-auto shrink-0 font-medium text-[var(--lr-text-faint)]">{list.length}</span>
                </button>
                {open && (
                  <ul className="ml-2 space-y-0.5 border-l border-[var(--lr-border)] pl-1.5">
                    {list.map((c) => {
                      const active = c.id === activeId;
                      return (
                        <li key={c.id}>
                          {editing === c.id ? (
                            <input
                              ref={inputRef}
                              aria-label="Conversation title"
                              value={draft}
                              maxLength={200}
                              onChange={(e) => setDraft(e.target.value)}
                              onBlur={() => commitRename(c)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") commitRename(c);
                                if (e.key === "Escape") setEditing(null);
                              }}
                              className="w-full rounded-md border border-[var(--lr-border)] bg-[var(--lr-bg)] px-2 py-1 text-[13px] text-[var(--lr-text)]"
                            />
                          ) : (
                            <div
                              className={`group flex items-center gap-1.5 rounded-md border border-l-[3px] border-transparent px-2 py-1.5 ${
                                active ? "border-l-[var(--lr-accent)] bg-[var(--lr-brand-soft)]" : "hover:bg-[var(--lr-bg-subtle)]"
                              }`}
                            >
                              <button
                                onClick={() => onOpen(c)}
                                aria-current={active ? "true" : undefined}
                                className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                              >
                                <MessagesSquare className="h-3.5 w-3.5 shrink-0 text-[var(--lr-text-faint)]" />
                                <span className={`min-w-0 flex-1 truncate text-[13px] ${active ? "font-medium text-[var(--lr-brand)]" : "text-[var(--lr-text)]"}`} title={c.title}>
                                  {c.title}
                                </span>
                                <span className="shrink-0 text-[10.5px] text-[var(--lr-text-faint)]">{when(c.updated_at)}</span>
                              </button>
                              {busyId === c.id ? (
                                <span className="shrink-0 text-xs text-[var(--lr-text-faint)]">…</span>
                              ) : (
                                <span className="flex shrink-0 gap-0.5 opacity-0 focus-within:opacity-100 group-hover:opacity-100">
                                  <button onClick={() => { setDraft(c.title); setEditing(c.id); }} title="Rename" aria-label={`Rename ${c.title}`}
                                    className="rounded p-0.5 text-[var(--lr-text-faint)] hover:bg-[var(--lr-bg-subtle)] hover:text-[var(--lr-text)]">
                                    <Pencil className="h-3 w-3" />
                                  </button>
                                  <button onClick={() => remove(c)} title="Delete" aria-label={`Delete ${c.title}`}
                                    className="rounded p-0.5 text-[var(--lr-text-faint)] hover:bg-[var(--lr-danger-soft)] hover:text-[var(--lr-danger)]">
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </span>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
