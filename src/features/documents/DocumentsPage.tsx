import { useEffect, useMemo, useState } from "react";
import { Download, FileSearch, FileText, History, Lock, PenLine, RefreshCw, ScrollText, Search, ShieldCheck, Stamp, Upload } from "lucide-react";
import { useCourtApi } from "../../lib/court/useCourt";
import { useAsync } from "../../lib/useAsync";
import { Link, useRouter } from "../../lib/router";
import { usePrincipal } from "../../lib/court/principal";
import { NEUTRAL_404 } from "../../lib/court/permissions";
import { isVideoFile, validateCourtFile, validateVideoCaseNumber, validateVideoFile } from "../../lib/court/files";
import { uploadVideo } from "../../lib/api/videorag";
import type { AttestationOut, Classification, DocText, DocumentDetail, IntegrityReport, VersionOut } from "../../lib/court/types";
import { ApiErrorView, Btn, Chip, ConfirmDialog, Dialog, Drawer, EmptyBlock, Field, KV, Notice, Panel, PanelHead, SelectInput, Skeleton, Tag, TextArea, TextInput, useToast, type Tone } from "../../components/bru/ui";
import { fmtDateTime, humanize, shortHash } from "../../lib/courtFormat";
import { humanSize } from "../../lib/court/files";
import { checkFolder, isImage, screenImage, screenInBackground, useImageFlags } from "../../lib/court/imageCheck";
import { useSettings } from "../../lib/settings";
import type { DetectionResult } from "../../lib/api/cernpix";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { uploadWithRagDirect } from "../../lib/api/ragDirect";

const CLS_TONE: Record<Classification, Tone> = { public: "ok", restricted: "warn", sealed: "bad" };

export function DocumentsPage() {
  const api = useCourtApi();
  const { principal } = usePrincipal();
  const { hasPermission } = useAuth();
  const { path, search, navigate } = useRouter();
  const selected = path.startsWith("/documents/") ? decodeURIComponent(path.slice(11)) : null;
  const [q, setQ] = useState(search.get("q") ?? "");
  const [caseNo, setCaseNo] = useState(search.get("case") ?? "");
  const [type, setType] = useState("");
  const [cls, setCls] = useState<"" | Classification>("");
  const [upload, setUpload] = useState(false);
  const activeQ = search.get("q") ?? "";

  useEffect(() => { setQ(search.get("q") ?? ""); setCaseNo(search.get("case") ?? ""); }, [search]);

  // Data lives only in component state (re-fetched per principal): nothing about restricted docs is cached.
  const list = useAsync(async (s) => {
    if (activeQ) {
      const hits = await api.searchDocuments(activeQ, s);
      return hits.map((h) => ({ document_id: h.document_id, title: h.title, case_number: h.case_number, doc_type: h.doc_type, classification: h.classification, jurisdiction: h.jurisdiction, meta: `v${h.version_no} · match`, excerpt: h.excerpt }));
    }
    const docs = await api.listDocuments({ case_number: caseNo || undefined, doc_type: type || undefined, limit: 200 }, s);
    return docs.map((d) => ({ document_id: d.document_id, title: d.title, case_number: d.case_number, doc_type: d.doc_type, classification: d.classification, jurisdiction: d.jurisdiction, meta: `${d.version_count} version(s)`, excerpt: "" }));
  }, [api, activeQ, caseNo, type]);

  const flags = useImageFlags(list.data?.length);
  const rows = useMemo(() => (list.data ?? []).filter((r) => !cls || r.classification === cls), [list.data, cls]);
  const types = useMemo(() => [...new Set((list.data ?? []).map((r) => r.doc_type))], [list.data]);

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const u = new URLSearchParams(); if (q.trim()) u.set("q", q.trim()); if (caseNo.trim()) u.set("case", caseNo.trim());
    navigate(`/documents${u.toString() ? `?${u}` : ""}`);
  };

  return (
    <div className="space-y-4 p-3 sm:p-5">
      <Panel tone="panel">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight"><Lock className="h-5 w-5" />Documents</h1>
          <Btn variant="primary" onClick={() => setUpload(true)} disabled={!hasPermission("documents:upload")} why="Your account may not upload documents"><Upload className="h-4 w-4" />Upload document</Btn>
        </div>
        <form onSubmit={apply} className="flex flex-wrap items-end gap-2 border-t border-ink px-4 py-2.5">
          <div className="relative min-w-[12rem] flex-1"><Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-ink-soft" />
            <TextInput aria-label="Full-text search" placeholder="Search extracted text…" value={q} onChange={(e) => setQ(e.target.value)} className="!rounded-full !pl-8" /></div>
          <TextInput aria-label="Case number" placeholder="Case number" value={caseNo} onChange={(e) => setCaseNo(e.target.value)} className="!w-40 !rounded-full" />
          <SelectInput aria-label="Document type" value={type} onChange={(e) => setType(e.target.value)} className="!w-auto !rounded-full"><option value="">All types</option>{types.map((t) => <option key={t} value={t}>{humanize(t)}</option>)}</SelectInput>
          <Btn type="submit">Apply</Btn>
          <div className="flex gap-1" role="group" aria-label="Classification">{(["", "public", "restricted", "sealed"] as const).map((c) => <Chip key={c || "all"} active={cls === c} onClick={() => setCls(c)}>{c || "All"}</Chip>)}</div>
        </form>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Panel>
          <PanelHead title={activeQ ? `Search: "${activeQ}"` : "Registry"} right={<Tag>{rows.length}</Tag>} />
          <div className="max-h-[70vh] overflow-y-auto p-2">
            {list.loading && <Skeleton lines={5} className="p-2" />}
            {list.error && <ApiErrorView error={list.error} onRetry={list.reload} />}
            {!list.loading && !list.error && rows.length === 0 && <EmptyBlock title="No documents" text="Nothing matches." />}
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.document_id}>
                  <Link to={`/documents/${r.document_id}${search.toString() ? `?${search}` : ""}`} aria-current={selected === r.document_id ? "true" : undefined}
                    className={`block border border-ink p-2.5 text-sm transition hover:bg-olive-soft ${selected === r.document_id ? "bg-olive-soft shadow-hard-sm" : "bg-card"}`}>
                    <p className="flex items-start justify-between gap-2 font-semibold"><span className="min-w-0 break-words">{r.title}</span><span className="flex shrink-0 gap-1">{[...flags.entries()].some(([f, d]) => d.flagged && f.startsWith(`doc-${r.document_id}-`)) && <Tag tone="bad"><AlertTriangle className="h-3 w-3" />Screening indicator</Tag>}<Tag tone={CLS_TONE[r.classification]}>{r.classification}</Tag></span></p>
                    <p className="text-xs text-ink-soft">{humanize(r.doc_type)} · {r.case_number ?? "no case"} · {r.jurisdiction} · {r.meta}</p>
                    {r.excerpt && <p className="mt-1 text-xs italic text-ink-soft">…{r.excerpt.replace(/<[^>]+>/g, "")}…</p>}
                  </Link>
                </li>))}
            </ul>
          </div>
        </Panel>
        {selected ? <DocDetail key={selected + principal.jurisdiction} id={selected} /> : <EmptyBlock title="Select a document" text="Versions, attestations, extracted text and integrity checks appear here." />}
      </div>
      {upload && <UploadDialog onClose={() => setUpload(false)} onDone={(id) => { setUpload(false); list.reload(); navigate(`/documents/${id}`); }} />}
    </div>
  );
}

/* ---- tri-state attestation condition: never collapse null to false ---- */
export function Check3({ label, value, hint }: { label: string; value: boolean | null; hint: string }) {
  const [tone, text]: [Tone, string] = value === true ? ["ok", "Verified"] : value === false ? ["bad", "Invalid"] : ["neutral", "Not checked"];
  return (
    <div className="flex items-center justify-between gap-2 border border-line bg-white px-2 py-1 text-xs" title={hint}>
      <code>{label}</code><Tag tone={tone} dot>{text}</Tag>
    </div>
  );
}

function ExtractionTag({ v }: { v: VersionOut }) {
  const map: Record<string, [Tone, string]> = { extracted: ["ok", "Extracted"], pending: ["neutral", "Pending"], skipped: ["warn", "Extraction skipped"], failed: ["bad", "Extraction failed"] };
  const [t, l] = map[v.extraction_status] ?? ["neutral", v.extraction_status];
  return <Tag tone={t} dot>{l}</Tag>;
}

function DocDetail({ id }: { id: string }) {
  const api = useCourtApi();
  const { principal } = usePrincipal();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const doc = useAsync((s) => api.getDocument(id, s), [api, id]);
  const [integrity, setIntegrity] = useState<IntegrityReport>();
  const [busy, setBusy] = useState<string>();
  const [text, setText] = useState<{ n: number; t?: DocText; e?: Error }>();
  const [attest, setAttest] = useState<{ kind: "sign" | "seal"; n: number }>();
  const [audit, setAudit] = useState(false);
  const [newVer, setNewVer] = useState(false);

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast({ tone: "ok", title: ok }); doc.reload(); } catch (e) { toast({ tone: "bad", title: "Action failed", text: (e as Error).message }); } finally { setBusy(undefined); }
  };
  const verify = async () => { setBusy("integrity"); try { setIntegrity(await api.integrity(id)); } catch (e) { toast({ tone: "bad", title: "Integrity check failed", text: (e as Error).message }); } finally { setBusy(undefined); } };
  const original = async (v: VersionOut) => {
    setBusy(`dl${v.version_no}`);
    try {
      const blob = await api.docContent(id, v.version_no);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a"); a.href = url; a.download = v.filename.replace(/[^\w.\- ]/g, "_"); a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) { toast({ tone: "bad", title: "Could not fetch original", text: (e as Error).message }); } finally { setBusy(undefined); }
  };
  const viewText = async (n: number) => {
    setText({ n });
    try { setText({ n, t: await api.docText(id, n) }); } catch (e) { setText({ n, e: e as Error }); }
  };

  if (doc.loading && !doc.data) return <Panel className="p-4"><Skeleton lines={6} /></Panel>;
  if (doc.error) return <ApiErrorView error={doc.error} onRetry={doc.reload} neutral404={NEUTRAL_404} />;
  const d = doc.data as DocumentDetail;
  const versions = [...d.versions].sort((a, b) => b.version_no - a.version_no);
  const latest = versions[0];

  return (
    <div className="space-y-4">
      <Panel>
        <PanelHead title={d.title} right={<Tag tone={CLS_TONE[d.classification]}>{d.classification}</Tag>} icon={<FileText className="h-4 w-4" />} />
        <div className="grid gap-4 p-4 md:grid-cols-2">
          <dl><KV k="Document type" v={humanize(d.doc_type)} /><KV k="Case" v={d.case_number ?? "—"} /><KV k="Jurisdiction" v={d.jurisdiction} /><KV k="Created" v={`${fmtDateTime(d.created_at)} by ${d.created_by}`} /><KV k="Versions" v={d.versions.length} /></dl>
          <div className="flex flex-wrap content-start gap-2">
            <Btn onClick={verify} busy={busy === "integrity"}><ShieldCheck className="h-4 w-4" />Verify integrity</Btn>
            <Btn onClick={() => setNewVer(true)} disabled={!hasPermission("documents:upload")} why="Your account may not upload documents"><Upload className="h-4 w-4" />New version</Btn>
            <Btn onClick={() => setAudit(true)} disabled={!hasPermission("documents:audit")} why="Your account may not read the access audit"><ScrollText className="h-4 w-4" />Access audit</Btn>
          </div>
        </div>
        <p className="px-4 pb-3 text-xs text-ink-soft">Signatures and seals are server-side HMAC attestations, not PKI e-signatures.</p>
      </Panel>

      <Panel>
        <PanelHead title="Version history (immutable)" icon={<History className="h-4 w-4" />}  />
        <ol className="space-y-3 p-4">
          {versions.map((v) => {
            const ir = integrity?.versions.find((x) => x.version_no === v.version_no);
            return (
              <li key={v.version_id} className="relative border border-ink bg-well p-3">
                <div className="flex flex-wrap items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full border border-ink bg-ink text-xs font-bold text-olive-soft">v{v.version_no}</span>
                  <b className="break-all">{v.filename}</b>{v.version_no === latest.version_no && <Tag tone="olive">current</Tag>}{/*<ExtractionTag v={v} />*/}</div>
                <dl className="mt-2 grid gap-x-6 sm:grid-cols-2"><KV k="Uploaded" v={`${fmtDateTime(v.uploaded_at)} · ${v.uploaded_by}`} /><KV k="Size" v={`${humanSize(v.size_bytes)}${v.media_type ? ` · ${v.media_type}` : ""}`} />
                  <KV k="SHA-256" v={<code title={v.content_hash}>{shortHash(v.content_hash)}</code>} />{v.note && <KV k="Note" v={v.note} />}
                  {v.page_count != null && <KV k="Pages / elements" v={`${v.page_count} / ${v.element_count ?? "—"}`} />}</dl>
                {isImage(v.media_type, v.filename) && <ImageCheck docId={id} v={v} />}
                {/* {(v.extraction_status === "skipped" || v.extraction_status === "failed") && (
                  <Notice tone={v.extraction_status === "failed" ? "bad" : "warn"} title={v.extraction_status === "failed" ? "Extraction failed" : "Extraction skipped"}>{v.extraction_error ?? "No reason given."}</Notice>)} */}
                {v.fields && Object.keys(v.fields).length > 0 && (
                  <details className="mt-2"><summary className="label-sm cursor-pointer text-ink-soft">Extracted metadata</summary>
                    <dl className="mt-1">{Object.entries(v.fields).map(([k, val]) => <KV key={k} k={humanize(k)} v={Array.isArray(val) ? val.join(", ") || "—" : String(val ?? "—")} />)}</dl></details>)}

                <div className="mt-2 space-y-2">
                  <h4 className="label-sm text-ink-soft">Attestations ({v.attestations.length})</h4>
                  {v.attestations.length === 0 && <p className="text-xs text-ink-soft">Not signed or sealed.</p>}
                  {v.attestations.map((a) => <Attestation key={a.id} a={a} fresh={ir?.attestations.find((x) => x.kind === a.kind && x.seal_number === a.seal_number)} />)}
                </div>
                {ir && (
                  <div className={`mt-2 border p-2 text-xs ${ir.bytes_match_hash && ir.blob_present ? "border-ok bg-ok-bg" : "border-bad bg-bad-bg"}`}>
                    <b>Integrity:</b> blob {ir.blob_present ? "present" : "MISSING"} · bytes {ir.bytes_match_hash ? "match the recorded hash" : "DO NOT match the recorded hash"}
                  </div>)}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Btn onClick={() => original(v)} busy={busy === `dl${v.version_no}`}><Download className="h-3.5 w-3.5" />Original</Btn>
                  <Btn onClick={() => viewText(v.version_no)}><FileSearch className="h-3.5 w-3.5" />Extracted text</Btn>
                  <Btn onClick={() => run(`re${v.version_no}`, () => api.reextract(id, v.version_no), `Re-extraction requested for v${v.version_no}`)} busy={busy === `re${v.version_no}`}><RefreshCw className="h-3.5 w-3.5" />Re-extract</Btn>
                  <Btn onClick={() => setAttest({ kind: "sign", n: v.version_no })} disabled={!hasPermission("documents:sign")} why="Your account may not sign documents"><PenLine className="h-3.5 w-3.5" />Sign</Btn>
                  <Btn onClick={() => setAttest({ kind: "seal", n: v.version_no })} disabled={!hasPermission("documents:seal")} why="Your account may not seal documents"><Stamp className="h-3.5 w-3.5" />Seal</Btn>
                </div>
              </li>);
          })}
        </ol>
      </Panel>

      {text && (
        <Drawer title={`Extracted text — v${text.n}`} onClose={() => setText(undefined)}>
          {!text.t && !text.e && <Skeleton lines={8} />}
          {text.e && <ApiErrorView error={text.e} neutral404={NEUTRAL_404} />}
          {text.t && (text.t.markdown ? <SafeMarkdown md={text.t.markdown} /> : <EmptyBlock title="No extracted text" text={text.t.extraction_error ?? `Status: ${text.t.extraction_status}`} />)}
        </Drawer>)}
      {attest && (
        <AttestDialog kind={attest.kind} n={attest.n} onClose={() => setAttest(undefined)}
          onConfirm={(reason) => run(attest.kind + attest.n, () => (attest.kind === "sign" ? api.sign(id, attest.n, reason) : api.seal(id, attest.n, reason)), `${attest.kind === "sign" ? "Signed" : "Sealed"} v${attest.n}`).then(() => setAttest(undefined))} busy={!!busy} />)}
      {audit && <AuditDrawer id={id} onClose={() => setAudit(false)} />}
      {newVer && <VersionDialog id={id} onClose={() => setNewVer(false)} onDone={() => { setNewVer(false); doc.reload(); }} />}
    </div>
  );
}

export function Attestation({ a, fresh }: { a: AttestationOut; fresh?: { blob_verified: boolean | null; valid: boolean; signature_valid: boolean; covers_current_content: boolean } }) {
  const blob = fresh ? fresh.blob_verified : a.blob_verified;       // null on plain reads = not checked, NOT false
  const valid = fresh ? fresh.valid : a.valid;
  const overall: [Tone, string] = blob === null && a.signature_valid && a.covers_current_content ? ["neutral", "Pending blob check"] : valid ? ["ok", "Valid"] : ["bad", "Invalid"];
  return (
    <div className="border border-ink bg-card p-2">
      <p className="flex flex-wrap items-center gap-2 text-sm"><Tag tone="ink">{a.kind}</Tag>{a.seal_number && <code className="text-xs">{a.seal_number}</code>}<span className="text-xs text-ink-soft">{a.actor_id} ({a.actor_role}) · {fmtDateTime(a.created_at)}</span><Tag tone={overall[0]}>{overall[1]}</Tag></p>
      {a.reason && <p className="text-xs text-ink-soft">Reason: {a.reason}</p>}
      <div className="mt-1.5 grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-1">
        <Check3 label="signature_valid" value={fresh ? fresh.signature_valid : a.signature_valid} hint="The HMAC matches" />
        <Check3 label="covers_current_content" value={fresh ? fresh.covers_current_content : a.covers_current_content} hint="The signed hash is still this version's hash" />
        <Check3 label="blob_verified" value={blob} hint="Stored bytes still hash to the signed hash. Only populated by the integrity check." />
      </div>
      {blob === false && a.signature_valid && <p className="mt-1 text-xs font-semibold text-bad">The signature maths is fine, but the file changed underneath it.</p>}
    </div>
  );
}

/** Renders model/extracted text without ever touching innerHTML. */
function SafeMarkdown({ md }: { md: string }) {
  return (
    <div className="space-y-1 text-sm">
      {md.split("\n").map((l, i) => {
        const h = /^(#{1,4})\s+(.*)$/.exec(l);
        if (h) return <p key={i} className="pt-2 font-bold">{h[2]}</p>;
        if (!l.trim()) return <div key={i} className="h-1" />;
        return <p key={i} className="whitespace-pre-wrap break-words">{l}</p>;
      })}
    </div>
  );
}

function AttestDialog({ kind, n, onClose, onConfirm, busy }: { kind: "sign" | "seal"; n: number; onClose: () => void; onConfirm: (reason: string) => void; busy: boolean }) {
  const [reason, setReason] = useState("");
  return (
    <ConfirmDialog title={`${kind === "sign" ? "Sign" : "Seal"} version ${n}`} confirmLabel={kind === "sign" ? "Sign" : "Seal"} busy={busy} onClose={onClose} onConfirm={() => onConfirm(reason.trim())}
      body={<div className="space-y-2"><p>This is recorded permanently and cannot be undone.</p>
        <Field label="Reason (optional)">{(id) => <TextArea id={id} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field></div>} />
  );
}

function AuditDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const api = useCourtApi();
  const a = useAsync((s) => api.audit(id, s), [api, id]);
  return (
    <Drawer title="Document access audit" onClose={onClose}>
      <div>{a.loading && <Skeleton />}{a.error && <ApiErrorView error={a.error} onRetry={a.reload} />}
        {a.data && (a.data.entries.length === 0 ? <EmptyBlock title="No entries" /> : (
          <ul className="space-y-1.5">{a.data.entries.map((e, i) => (
            <li key={i} className="border border-ink bg-card p-2 text-sm"><p className="flex flex-wrap items-center gap-2"><Tag tone={e.allowed ? "ok" : "bad"}>{e.allowed ? "allowed" : "refused"}</Tag><b>{e.action}</b><span className="text-xs text-ink-soft">{fmtDateTime(e.at)}</span></p>
              <p className="text-xs text-ink-soft">{e.actor_id} ({e.actor_role}) · {e.jurisdiction}{e.detail ? ` · ${e.detail}` : ""}</p></li>))}</ul>))}</div>
    </Drawer>
  );
}

/** Trial direct-to-RAG upload: the case a case number belongs to, among those the user can see. */
async function findCaseByNumber(api: ReturnType<typeof useCourtApi>, caseNumber: string) {
  const { cases } = await api.listCases(200);
  return cases.find((c) => c.case_number === caseNumber);
}

function VersionDialog({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const api = useCourtApi(); const toast = useToast(); const { settings } = useSettings();
  const [file, setFile] = useState<File>(); const [note, setNote] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!file) return setErr("Choose a file.");
    const bad = validateCourtFile(file); if (bad) return setErr(bad);
    setBusy(true);
    try { const fd = new FormData(); fd.set("file", file); if (note) fd.set("note", note); const { doc: nv, ragNote } = await uploadWithRagDirect(settings.legalrag, file, () => api.addVersion(id, fd), (n) => findCaseByNumber(api, n)); screenInBackground(settings.cernpix, id, Math.max(...nv.versions.map((x) => x.version_no)), file); toast({ tone: "ok", title: "New version stored" }); if (ragNote) toast({ tone: "bad", title: "Legal RAG", text: ragNote }); onDone(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="Upload new version" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" busy={busy} onClick={go}>Upload</Btn></>}>
      <div className="space-y-3">
        <Field label="File">{(i) => <input id={i} type="file" onChange={(e) => { setFile(e.target.files?.[0]); setErr(""); }} />}</Field>
        <Field label="Note" error={err}>{(i) => <TextInput id={i} value={note} onChange={(e) => setNote(e.target.value)} />}</Field></div>
    </Dialog>
  );
}

function UploadDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const api = useCourtApi(); const { settings } = useSettings(); const { principal } = usePrincipal(); const toast = useToast();
  const { navigate } = useRouter();
  const [f, setF] = useState({ title: "", case_number: "", classification: "restricted", note: "" });
  const [file, setFile] = useState<File>(); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const video = !!file && isVideoFile(file);

  // Videos go to VideoRAG /execute, which stores the file under its case number and registers it with the
  // court through POST /api/documents/videos ({ case_number, title, filename, doc_type }).
  const goVideo = async (file: File) => {
    const caseNo = f.case_number.trim();
    const bad = validateVideoFile(file) ?? validateVideoCaseNumber(caseNo); if (bad) return setErr(bad);
    setBusy(true); setProgress(0);
    try {
      const res = await uploadVideo(settings.videorag, file, caseNo, setProgress, { title: f.title.trim(), docType: "video" });
      if (res.registration_status === "registered") toast({ tone: "ok", title: "Video filed under " + res.case_number, text: "Indexing has started in Video evidence." });
      else toast({ tone: "bad", title: "Video stored, not registered with the court", text: res.registration_error ?? undefined });
      onClose();
      navigate(`/video?case=${encodeURIComponent(res.case_number)}`);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); setProgress(null); }
  };

  const go = async () => {
    if (!file) return setErr("Choose a file.");
    if (!f.title.trim()) return setErr("Title is required.");
    if (video) return goVideo(file);
    const bad = validateCourtFile(file); if (bad) return setErr(bad);
    setBusy(true);
    try {
      const fd = new FormData(); fd.set("file", file); fd.set("title", f.title.trim()); fd.set("jurisdiction", principal.jurisdiction);
      fd.set("classification", f.classification);
      if (f.case_number.trim()) fd.set("case_number", f.case_number.trim()); if (f.note.trim()) fd.set("note", f.note.trim());
      const { doc: d, ragNote } = await uploadWithRagDirect(settings.legalrag, file, () => api.uploadDocument(fd), (n) => findCaseByNumber(api, n)); if (ragNote) toast({ tone: "bad", title: "Legal RAG", text: ragNote }); screenInBackground(settings.cernpix, d.document_id, 1, file); toast({ tone: "ok", title: "Document stored", text: d.versions[0]?.extraction_status === "extracted" ? "Text extracted." : `Extraction ${d.versions[0]?.extraction_status}.` }); onDone(d.document_id);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Dialog title="Upload document" onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" busy={busy} onClick={go}>Upload</Btn></>}>
      <div className="space-y-3">
        <Field label="File" hint="PDF, images, DOCX · max 50 MB, or a video (MP4, MOV, MKV, AVI, WebM, WMV) for Video evidence">{(i) => <input id={i} type="file" onChange={(e) => { setFile(e.target.files?.[0]); setErr(""); }} />}</Field>
        <Field label="Title">{(i) => <TextInput id={i} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
        <Field label={video ? "Case number (required for videos)" : "Case number"}>{(i) => <TextInput id={i} value={f.case_number} onChange={(e) => setF({ ...f, case_number: e.target.value })} placeholder="FC 1/2026" />}</Field>
        {video ? (
          <>
            <Notice tone="info">Videos are filed in <b>Video evidence</b> under their case number and registered with the court as restricted records in jurisdiction {principal.jurisdiction}.</Notice>
            {progress !== null && <p className="text-xs text-ink-soft" aria-live="polite">Uploading… {Math.round(progress * 100)}%</p>}
            {err && <p className="text-sm text-bad" role="alert">{err}</p>}
          </>
        ) : (
          <>
            <Field label="Classification" hint={`Stored in jurisdiction ${principal.jurisdiction}.`}>{(i) => <SelectInput id={i} value={f.classification} onChange={(e) => setF({ ...f, classification: e.target.value })}><option value="public">public</option><option value="restricted">restricted</option><option value="sealed">sealed</option></SelectInput>}</Field>
            <Field label="Note" error={err}>{(i) => <TextInput id={i} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />}</Field>
          </>
        )}
      </div>
    </Dialog>
  );
}

function ImageCheck({ docId, v }: { docId: string; v: VersionOut }) {
  const api = useCourtApi();
  const { settings } = useSettings();
  const [res, setRes] = useState<DetectionResult>();
  const [err, setErr] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setErr(false); setRes(undefined);
    (async () => {
      const blob = await api.docContent(docId, v.version_no);
      return screenImage(settings.cernpix, checkFolder(docId, v.version_no), new File([blob], v.filename, { type: v.media_type ?? "image/png" }));
    })().then((r) => { if (live) { if (r && !r.error) setRes(r); else setErr(true); } }, () => live && setErr(true));
    return () => { live = false; };
  }, [api, docId, v.version_no, v.filename, v.media_type, settings.cernpix, tick]);

  if (err) return <div className="mt-2 flex items-center gap-2 border border-ink bg-well p-2 text-sm"><AlertTriangle className="h-4 w-4" />Image check unavailable.<Btn onClick={() => setTick((t) => t + 1)}>Retry</Btn></div>;
  if (!res) return <div className="mt-2 flex items-center gap-2 border border-ink bg-well p-2 text-sm"><Loader2 className="h-4 w-4 animate-spin" />Running optional image screening…</div>;
  return res.flagged ? (
    <div className="mt-2 border border-bad bg-bad-bg p-2.5 text-sm" role="alert">
      <p className="flex flex-wrap items-center gap-2 font-semibold text-bad"><AlertTriangle className="h-4 w-4" />Screening indicator<Tag tone="bad">{Math.round(res.score * 100)}%</Tag></p>
      <p className="mt-1"><b>{res.detector_display_name}:</b> {res.reason}</p>
      <p className="mt-1 text-xs text-ink-soft">Technical screening only; this result does not determine authenticity or admissibility.</p>
    </div>
  ) : (
    <div className="mt-2 flex flex-wrap items-center gap-2 border border-ok bg-ok-bg p-2 text-sm text-ok"><CheckCircle2 className="h-4 w-4" /><b>No automated screening indicator</b><span className="text-ink-soft">{res.detector_display_name} · {Math.round(res.score * 100)}%</span><span className="w-full text-xs text-ink-soft">Technical screening only; it does not establish authenticity or admissibility.</span></div>
  );
}
