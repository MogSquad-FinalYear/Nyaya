import { useEffect, useRef, useState } from "react";
import { useSettings } from "../lib/settings";
import { useRouter } from "../lib/router";
import * as api from "../lib/api/videorag";
import { VideoRagSidebar } from "../components/videorag/Sidebar";
import { EmptyState } from "../components/videorag/EmptyState";
import { Composer } from "../components/videorag/Composer";
import { UploadModal } from "../components/videorag/UploadModal";
import { CasePanel } from "../components/videorag/CasePanel";
import { ConversationHistory } from "../components/videorag/ConversationHistory";
import { VideoPlayerPanel } from "../components/videorag/VideoPlayerPanel";
import { MessageBubble, type VrChatMessage } from "../components/videorag/MessageBubble";

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function VideoRagPage() {
  const { settings } = useSettings();
  const base = settings.videorag;
  const { search } = useRouter();
  const focusCaseId = search.get("case");

  const [videos, setVideos] = useState<api.VideoInfo[]>([]);
  const [videosLoading, setVideosLoading] = useState(true);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const selectedVideo = videos.find((v) => v.video_id === selectedVideoId) ?? null;

  async function refreshVideos() {
    setVideosLoading(true);
    try {
      setVideos(await api.listVideos(base));
    } catch {
      /* sidebar just shows an empty library */
    } finally {
      setVideosLoading(false);
    }
  }
  useEffect(() => {
    refreshVideos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  // Arriving from a Documents upload (/video?case=...): scope to that case. A new upload has no metadata
  // until VideoRAG starts processing it, so refresh a few times until it appears in the library.
  useEffect(() => {
    if (!focusCaseId) return;
    setSelectedVideoId(null);
    setSelectedCaseId(focusCaseId);
    const timers = [3000, 8000, 15000].map((ms) => window.setTimeout(refreshVideos, ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusCaseId, base]);

  // ── Saved conversations (stored by VideoRAG, grouped by case in the sidebar) ──
  const [conversations, setConversations] = useState<api.Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(true);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const activeConversation = conversations.find((c) => c.id === conversationId) ?? null;

  async function refreshConversations() {
    try {
      setConversations((await api.listConversations(base)).conversations);
    } catch {
      /* history just stays as it was */
    } finally {
      setConversationsLoading(false);
    }
  }
  useEffect(() => {
    setConversationId(null);
    refreshConversations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  function onSelectVideo(videoId: string | null, caseId: string | null) {
    // A conversation belongs to one case: moving to a video in another case starts a new chat.
    if (conversationId && videoId && (activeConversation?.case_id ?? null) !== (caseId ?? null)) handleNewChat();
    setSelectedVideoId(videoId);
    setSelectedCaseId(caseId);
  }

  const [showUpload, setShowUpload] = useState(false);
  const [casePanel, setCasePanel] = useState<{ caseId: string; tab: "speakers" | "testimony" | "contradictions" } | null>(null);
  const [activeClip, setActiveClip] = useState<api.VideoClip | null>(null);

  const [messages, setMessages] = useState<VrChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [refImage, setRefImage] = useState<File | null>(null);
  const [refImageUrl, setRefImageUrl] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  function attachImage(file: File) {
    if (refImageUrl) URL.revokeObjectURL(refImageUrl);
    setRefImage(file);
    setRefImageUrl(URL.createObjectURL(file));
  }
  function clearImage() {
    if (refImageUrl) URL.revokeObjectURL(refImageUrl);
    setRefImage(null);
    setRefImageUrl(null);
  }

  function handleNewChat() {
    for (const m of messages) {
      if (m.role === "user" && m.imageUrl) URL.revokeObjectURL(m.imageUrl);
    }
    setMessages([]);
    setInput("");
    clearImage();
    setConversationId(null);
  }

  const [opening, setOpening] = useState<string | null>(null);
  async function openConversation(c: api.Conversation) {
    if (pending || c.id === conversationId) return;
    setOpening(c.id);
    try {
      const full = await api.getConversation(base, c.id);
      handleNewChat();
      setConversationId(full.id);
      setSelectedVideoId(full.video_id);
      setSelectedCaseId(full.case_id ?? c.case_id);
      setMessages(
        full.messages.map((m): VrChatMessage =>
          m.role === "user"
            ? { id: `s${m.id}`, role: "user", text: m.content, imageUrl: null, imageName: m.payload?.image_name }
            : {
                id: `s${m.id}`,
                role: "assistant",
                response: {
                  answer: m.content,
                  clips: m.payload?.clips ?? [],
                  sources: m.payload?.sources ?? [],
                  citations: m.payload?.citations ?? [],
                  contradictions: m.payload?.contradictions ?? [],
                  conversation_id: full.id,
                },
              },
        ),
      );
    } catch (e) {
      window.alert(`Could not open the conversation: ${e instanceof Error ? e.message : e}`);
      refreshConversations();
    } finally {
      setOpening(null);
    }
  }

  async function renameConversation(c: api.Conversation, title: string) {
    await api.renameConversation(base, c.id, title);
    await refreshConversations();
  }

  async function deleteConversation(c: api.Conversation) {
    await api.deleteConversation(base, c.id);
    if (c.id === conversationId) handleNewChat();
    await refreshConversations();
  }

  async function send(text: string) {
    const query = text.trim();
    if (pending || (!query && !refImage)) return;
    const attachedImage = refImage;
    const prompt = query || "Find frames similar to this image";
    setInput("");
    // Hand the attachment's object URL to the chat bubble rather than
    // revoking it — the bubble still needs to display the image.
    setRefImage(null);
    setRefImageUrl(null);
    setMessages((m) => [
      ...m,
      {
        id: uid(),
        role: "user",
        text: prompt,
        imageUrl: attachedImage ? refImageUrl : null,
        imageName: attachedImage?.name,
      },
      { id: "pending", role: "pending" },
    ]);
    setPending(true);
    try {
      const response = attachedImage
        ? await api.sendChatWithImage(base, prompt, attachedImage, selectedVideoId, selectedCaseId, conversationId)
        : await api.sendChat(base, query, selectedVideoId, selectedCaseId, conversationId);
      if (response.conversation_id) setConversationId(response.conversation_id);
      refreshConversations();
      setMessages((m) => [
        ...m.filter((x) => x.id !== "pending"),
        { id: uid(), role: "assistant", response },
      ]);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessages((m) => [
        ...m.filter((x) => x.id !== "pending"),
        {
          id: uid(),
          role: "assistant",
          response: {
            answer: `⚠️ Error: ${msg}. Make sure the backend is running.`,
            clips: [],
            sources: [],
            citations: [],
            contradictions: [],
          },
        },
      ]);
    } finally {
      setPending(false);
    }
  }

  async function handleDeleteVideo(videoId: string) {
    await api.deleteVideo(base, videoId);
    if (selectedVideoId === videoId) onSelectVideo(null, null);
    refreshVideos();
  }

  const placeholder = refImage
    ? "Describe what to look for (optional)…"
    : selectedVideo
      ? `Ask about ${api.videoLabel(selectedVideo)}…`
      : "Ask about objects, speech, or moments across your videos…";

  return (
    <div className="theme-videorag flex h-full flex-col">
      <div className="border-b border-[var(--lr-border)] bg-[var(--lr-bg-elevated)] px-4 py-2 text-xs text-[var(--lr-text-muted)]">
        AI evidence analysis is auxiliary only. Speaker matches, citations, and detected contradictions are not established facts or judicial findings.
      </div>
      <div className="relative flex min-h-0 flex-1">
        <VideoRagSidebar
          base={base}
          videos={videos}
          loading={videosLoading}
          selectedVideoId={selectedVideoId}
          onSelectVideo={onSelectVideo}
          onNewChat={handleNewChat}
          onOpenUpload={() => setShowUpload(true)}
          onOpenCasePanel={(caseId) => setCasePanel({ caseId, tab: "speakers" })}
          onDeleteVideo={handleDeleteVideo}
          focusCaseId={focusCaseId}
          history={
            <ConversationHistory
              conversations={conversations}
              loading={conversationsLoading || opening !== null}
              activeId={conversationId}
              focusCaseId={activeConversation?.case_id ?? selectedCaseId ?? focusCaseId}
              onOpen={openConversation}
              onRename={renameConversation}
              onDelete={deleteConversation}
            />
          }
        />

        <div
          className="flex min-w-0 flex-1 flex-col bg-[var(--lr-bg)]"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) {
              e.preventDefault();
              setDragging(true);
            }
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const file = [...e.dataTransfer.files].find((f) => f.type.startsWith("image/"));
            if (file) attachImage(file);
          }}
        >
          {messages.length === 0 ? (
            <div className="flex-1 overflow-y-auto py-10">
              <EmptyState onPick={send} onPickImage={() => imageInputRef.current?.click()} />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <div className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6 sm:px-6">
                {messages.map((m) => (
                  <MessageBubble key={m.id} message={m} base={base} onClipClick={setActiveClip} />
                ))}
                <div ref={bottomRef} />
              </div>
            </div>
          )}

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) attachImage(file);
              e.target.value = "";
            }}
          />
          <Composer
            value={input}
            onChange={setInput}
            onSend={() => send(input)}
            disabled={pending}
            placeholder={placeholder}
            refImage={refImage}
            refImageUrl={refImageUrl}
            onAttachImage={() => imageInputRef.current?.click()}
            onClearImage={clearImage}
            dragging={dragging}
          />
        </div>

        {activeClip && (
          <VideoPlayerPanel clip={activeClip} base={base} onClose={() => setActiveClip(null)} />
        )}
      </div>

      {showUpload && (
        <UploadModal
          base={base}
          onClose={() => setShowUpload(false)}
          onUploadComplete={(caseId, hasPendingMatches) => {
            setShowUpload(false);
            refreshVideos();
            setSelectedCaseId(caseId);
            if (hasPendingMatches && caseId) setCasePanel({ caseId, tab: "speakers" });
          }}
        />
      )}

      {casePanel && (
        <CasePanel
          base={base}
          caseId={casePanel.caseId}
          initialTab={casePanel.tab}
          onClose={() => setCasePanel(null)}
        />
      )}
    </div>
  );
}
