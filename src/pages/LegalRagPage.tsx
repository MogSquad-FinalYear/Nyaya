import { useCallback, useEffect, useRef, useState } from "react";
import { useSettings } from "../lib/settings";
import * as api from "../lib/api/legalrag";
import {
  type ChatMessage,
  type Conversation,
  deriveTitle,
  clearLocalConversations,
  uid,
  upsertConversation,
} from "../lib/legalragHistory";
import { useToasts, ToastStack } from "../lib/toast";
import { LegalRagSidebar } from "../components/legalrag/Sidebar";
import { EmptyState } from "../components/legalrag/EmptyState";
import { MessageRow } from "../components/legalrag/MessageRow";
import { Composer } from "../components/legalrag/Composer";
import { HealthPill } from "../components/legalrag/HealthPill";

export function LegalRagPage() {
  const { settings } = useSettings();
  const base = settings.legalrag;
  const { toasts, push: pushToast, dismiss } = useToasts();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  // Conversations and party documents must not remain in browser storage.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        clearLocalConversations();
        const server = await api.listConversations(base);
        if (!cancelled) setConversations(server);
      } catch {
        /* backend not reachable yet — HealthPill reflects this */
      } finally {
        if (!cancelled) setHistoryLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [base]);

  // The user's Court-system cases (and each case's documents), as decided by
  // the backend from their role — see backend/app/my_cases.py.
  const [cases, setCases] = useState<api.MyCase[]>([]);
  const [casesLoading, setCasesLoading] = useState(true);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const casesRequest = useRef(0);

  const refreshCases = useCallback(async () => {
    const id = ++casesRequest.current;
    setCasesLoading(true);
    try {
      const mine = await api.listMyCases(base);
      if (id !== casesRequest.current) return;
      setCases(mine);
      setCasesError(null);
    } catch (e) {
      if (id !== casesRequest.current) return;
      setCasesError(e instanceof Error ? e.message : String(e));
    } finally {
      if (id === casesRequest.current) setCasesLoading(false);
    }
  }, [base]);

  useEffect(() => {
    refreshCases();
  }, [refreshCases]);

  const activeCase = cases.find((c) => c.case_id === activeCaseId) ?? null;

  // A reopened chat may point at a case the user is no longer connected to.
  useEffect(() => {
    if (activeCaseId && !casesLoading && !casesError && !activeCase) setActiveCaseId(null);
  }, [activeCaseId, activeCase, casesLoading, casesError]);

  // Documents just uploaded in Court-system are indexed in the background:
  // keep the list fresh until none are still in progress.
  const indexing = cases.some((c) =>
    c.documents.some((d) => d.index_status === "queued" || d.index_status === "indexing"),
  );
  useEffect(() => {
    if (!indexing) return;
    const timer = setInterval(refreshCases, 5000);
    return () => clearInterval(timer);
  }, [indexing, refreshCases]);

  const caseLabelOf = useCallback(
    (caseId: string) => cases.find((c) => c.case_id === caseId)?.case_number,
    [cases],
  );

  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const convIdRef = useRef(uid());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  function handleNewChat() {
    convIdRef.current = uid();
    setActiveConversationId(null);
    setMessages([]);
  }

  function handleSelectConversation(id: string) {
    const conv = conversations.find((c) => c.id === id);
    if (!conv) return;
    convIdRef.current = conv.id;
    setActiveConversationId(conv.id);
    setMessages(conv.messages);
    setActiveCaseId(conv.caseId);
  }

  function handleDeleteConversation(id: string) {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    api.deleteConversation(base, id).catch((e) =>
      pushToast({ tone: "error", title: "Couldn't delete chat", description: String(e?.message ?? e) }),
    );
    if (id === activeConversationId) handleNewChat();
  }

  function persist(nextMessages: ChatMessage[], caseId: string | null) {
    const firstUser = nextMessages.find((m) => m.role === "user");
    if (!firstUser || firstUser.role !== "user") return;
    const conv: Conversation = {
      id: convIdRef.current,
      title: deriveTitle(firstUser.text),
      messages: nextMessages,
      caseId,
      updatedAt: Date.now(),
    };
    setConversations((prev) => upsertConversation(prev, conv));
    api.saveConversation(base, conv).catch(() => {
      /* retried on the next message */
    });
    setActiveConversationId(conv.id);
  }

  async function send(query: string) {
    const text = query.trim();
    if (!text || sending) return;
    setInput("");
    const withUser: ChatMessage[] = [
      ...messages,
      { id: uid(), role: "user", text, caseId: activeCaseId },
      { id: "pending", role: "pending" },
    ];
    setMessages(withUser);
    persist(withUser, activeCaseId);
    setSending(true);
    try {
      const answer = await api.postQuery(base, text, activeCaseId);
      const next: ChatMessage[] = [
        ...withUser.filter((m) => m.id !== "pending"),
        { id: uid(), role: "assistant", answer },
      ];
      setMessages(next);
      persist(next, activeCaseId);
    } catch (e) {
      const next: ChatMessage[] = [
        ...withUser.filter((m) => m.id !== "pending"),
        { id: uid(), role: "error", text: e instanceof Error ? e.message : String(e) },
      ];
      setMessages(next);
      persist(next, activeCaseId);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="theme-legalrag flex h-full flex-col">
      <div className="border-b border-[var(--lr-border)] bg-[var(--lr-bg-elevated)] px-4 py-2 text-xs text-[var(--lr-text-muted)]">
        Decision support only. Citations and generated answers are not judicial decisions and must be verified by an authorized court user.
      </div>
      <div className="relative flex min-h-0 flex-1">
        <LegalRagSidebar
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onDeleteConversation={handleDeleteConversation}
          onNewChat={handleNewChat}
          cases={cases}
          casesLoading={casesLoading}
          casesError={casesError}
          onRetryCases={refreshCases}
          activeCaseId={activeCaseId}
          onSelectCase={setActiveCaseId}
        />

        <div className="flex min-w-0 flex-1 flex-col bg-[var(--lr-bg)]">
          {messages.length === 0 ? (
            <div className="flex-1 overflow-y-auto py-10">
              <EmptyState onPick={send} />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6">
                {messages.map((m) => (
                  <MessageRow key={m.id} message={m} caseLabelOf={caseLabelOf} />
                ))}
                <div ref={bottomRef} />
              </div>
            </div>
          )}

          <Composer
            value={input}
            onChange={setInput}
            onSend={() => send(input)}
            disabled={sending}
            caseLabel={activeCase?.case_number ?? null}
          />
        </div>
      </div>

      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </div>
  );
}
