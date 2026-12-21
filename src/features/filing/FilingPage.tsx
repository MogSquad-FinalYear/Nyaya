import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, CheckCircle2, FilePlus2, Paperclip, Plus, Search, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { useCourtApi } from "../../lib/court/useCourt";
import { useAsync } from "../../lib/useAsync";
import { usePrincipal } from "../../lib/court/principal";
import { validateCourtFile } from "../../lib/court/files";
import type { AdvocateUser, FeeResult, FilingInput, FilingResult, Objection, PartyInput } from "../../lib/court/types";
import { ApiErrorView, Btn, Field, KV, Notice, Panel, PanelHead, SelectInput, Skeleton, Tag, TextInput, useToast } from "../../components/bru/ui";
import { addDays, humanize, inr, todayISO } from "../../lib/courtFormat";
import { Link } from "../../lib/router";
import { screenInBackground } from "../../lib/court/imageCheck";
import { useSettings } from "../../lib/settings";
import { useAuth } from "../../lib/auth";

const STEPS = ["Case type", "Parties", "Documents", "Fee", "Validate", "Submit"] as const;

interface Draft {
  step: number; caseType: string; title: string; claim: string; cause: string; filing: string; exemptions: string[];
  parties: PartyInput[]; docs: Record<string, { document_id: string; label: string }>;
}
const blank = (): Draft => ({
  step: 0, caseType: "", title: "", claim: "", cause: addDays(todayISO(), -7), filing: todayISO(), exemptions: [],
  parties: [{ side: "petitioner", name: "" }, { side: "respondent", name: "" }], docs: {},
});
// In-memory only: survives step/route navigation, never written to storage (party PII).
let DRAFT: Draft = blank();

export function FilingPage() {
  const api = useCourtApi();
  const { principal } = usePrincipal();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const [d, setD] = useState<Draft>(DRAFT);
  useEffect(() => { DRAFT = d; }, [d]);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));

  const types = useAsync((s) => api.caseTypes(s), [api]);
  const advocates = useAsync((s) => api.advocates(s), [api], hasPermission("filing:submit"));
  const info = types.data?.case_types.find((t) => t.case_type === d.caseType);

  const [fee, setFee] = useState<FeeResult>();
  const [feeErr, setFeeErr] = useState<Error>();
  const [feeBusy, setFeeBusy] = useState(false);
  const [objs, setObjs] = useState<{ clean: boolean; objections: Objection[] }>();
  const [valErr, setValErr] = useState<Error>();
  const [valBusy, setValBusy] = useState(false);
  const [result, setResult] = useState<FilingResult>();
  const [subErr, setSubErr] = useState<Error>();
  const [subBusy, setSubBusy] = useState(false);
  const submitting = useRef(false);

  // Anything the user changes invalidates earlier fee/validation results.
  const sig = JSON.stringify([d.caseType, d.title, d.claim, d.cause, d.filing, d.exemptions, d.parties, d.docs]);
  useEffect(() => { setFee(undefined); setObjs(undefined); }, [sig]);

  const payload = useMemo<FilingInput>(() => ({
    case_type: d.caseType, title: d.title.trim(), jurisdiction: principal.jurisdiction,
    claim_value: d.claim.trim() === "" ? null : Number(d.claim),
    cause_of_action_date: d.cause, filing_date: d.filing, exemptions: d.exemptions,
    parties: d.parties.filter((p) => p.name.trim()).map((p) => ({
      ...p,
      name: p.name.trim(),
      email: p.email?.trim() || undefined,
      phone: p.phone?.trim() || undefined,
      advocate: p.advocate?.trim() || undefined,
      advocate_bar_council_id: p.advocate_bar_council_id || undefined,
    })),
    documents: Object.entries(d.docs).map(([role, v]) => ({ document_id: v.document_id, role })),
  }), [d, principal.jurisdiction]);

  const stepError = (s: number): string | null => {
    if (s === 0) {
      if (!d.caseType) return "Choose a case type.";
      if (!d.title.trim()) return "Enter a case title.";
      if (d.claim.trim() !== "" && !(Number(d.claim) >= 0)) return "Claim value must be a non-negative number.";
      if (!d.cause || !d.filing) return "Both dates are required.";
      if (d.cause > d.filing) return "Cause-of-action date cannot be after the filing date.";
    }
    if (s === 1) {
      if (!d.parties.some((p) => p.side === "petitioner" && p.name.trim())) return "At least one named petitioner is required.";
      if (!d.parties.some((p) => p.side === "respondent" && p.name.trim())) return "At least one named respondent is required (the validator will also object).";
      if (d.parties.some((p) => p.advocate?.trim() && !p.advocate_bar_council_id)) {
        return "Select each advocate from the directory so their Bar Council ID is included.";
      }
    }
    return null;
  };
  const next = () => { const e = stepError(d.step); if (e) { toast({ tone: "bad", title: e }); return; } set({ step: Math.min(5, d.step + 1) }); };

  const calc = async () => {
    setFeeBusy(true); setFeeErr(undefined);
    try { setFee(await api.calcFee({ case_type: d.caseType, claim_value: payload.claim_value, filing_date: d.filing, exemptions: d.exemptions })); }
    catch (e) { setFeeErr(e as Error); } finally { setFeeBusy(false); }
  };
  const validate = async () => {
    setValBusy(true); setValErr(undefined);
    try { setObjs(await api.validate(payload)); } catch (e) { setValErr(e as Error); } finally { setValBusy(false); }
  };
  const submit = async () => {
    if (submitting.current) return;       // double-submit guard
    submitting.current = true; setSubBusy(true); setSubErr(undefined);
    try {
      const r = await api.submit(payload);
      setResult(r); types.reload();
      toast({ tone: r.status === "accepted" ? "ok" : "bad", title: r.status === "accepted" ? `Filing accepted: ${r.case_number}` : "Filing rejected", text: r.status === "rejected" ? "No case number was consumed." : undefined });
    } catch (e) { setSubErr(e as Error); } finally { submitting.current = false; setSubBusy(false); }
  };
  const restart = () => { DRAFT = blank(); setD(DRAFT); setResult(undefined); setObjs(undefined); setFee(undefined); };

  if (!hasPermission("filing:submit")) {
    return <div className="p-5"><Notice tone="warn" title="Filing unavailable for this account">Your authenticated account is not permitted to upload documents or file cases.</Notice></div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-3 sm:p-5">
      <Panel tone="panel">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight"><FilePlus2 className="h-5 w-5" />File a case</h1>
          {info && <Tag tone="ink">Next number {info.next_number}</Tag>}
        </div>
        <ol className="flex flex-wrap gap-1.5 border-t border-ink px-4 py-2.5" aria-label="Progress">
          {STEPS.map((s, i) => (
            <li key={s}>
              <button disabled={!!result || i > d.step} onClick={() => set({ step: i })} aria-current={i === d.step ? "step" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-full border border-ink px-3 py-1 text-[12px] font-semibold disabled:cursor-default ${i === d.step ? "bg-ink text-olive-soft" : i < d.step || result ? "bg-olive-soft" : "bg-card text-ink-soft"}`}>
                {i < d.step || result ? <Check className="h-3 w-3" /> : <span>{i + 1}</span>}{s}
              </button>
            </li>
          ))}
        </ol>
      </Panel>

      {types.error && <ApiErrorView error={types.error} onRetry={types.reload} />}

      {result ? <ResultView r={result} onRestart={restart} onEdit={() => { setResult(undefined); set({ step: 2 }); }} next={info?.next_number} /> : (
        <Panel>
          <PanelHead title={`${d.step + 1}. ${STEPS[d.step]}`} />
          <div className="p-4">
            {d.step === 0 && (types.loading ? <Skeleton lines={4} /> : (
              <div className="grid gap-4 md:grid-cols-2">
                <Field label="Case type">{(id) => (
                  <SelectInput id={id} value={d.caseType} onChange={(e) => set({ caseType: e.target.value, docs: {} })}>
                    <option value="">Select…</option>{types.data?.case_types.map((t) => <option key={t.case_type} value={t.case_type}>{t.case_type}</option>)}
                  </SelectInput>)}</Field>
                <Field label="Case title">{(id) => <TextInput id={id} value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Petitioner v. Respondent" />}</Field>
                <Field label="Cause-of-action date">{(id) => <TextInput id={id} type="date" value={d.cause} onChange={(e) => set({ cause: e.target.value })} />}</Field>
                <Field label="Filing date" hint="Fee schedule is selected by this date.">{(id) => <TextInput id={id} type="date" value={d.filing} onChange={(e) => set({ filing: e.target.value })} />}</Field>
                <Field label="Claim value (INR, optional)" hint="Used for ad valorem fees (e.g. O.S).">{(id) => <TextInput id={id} inputMode="decimal" value={d.claim} onChange={(e) => set({ claim: e.target.value })} />}</Field>
                <fieldset className="space-y-1"><legend className="label-sm text-ink-soft">Fee exemptions</legend>
                  {Object.entries(types.data?.exemptions ?? {}).map(([k, label]) => (
                    <label key={k} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={d.exemptions.includes(k)} onChange={(e) => set({ exemptions: e.target.checked ? [...d.exemptions, k] : d.exemptions.filter((x) => x !== k) })} />{label}</label>))}
                </fieldset>
                {info && (
                  <div className="border border-ink bg-well p-3 text-sm md:col-span-2">
                    <p className="font-semibold">{info.case_type} requirements</p>
                    <p className="text-ink-soft">Required documents: {info.required_documents.map(humanize).join(", ")}</p>
                    <p className="text-ink-soft">Limitation: {info.limitation_days ? `${info.limitation_days} days from cause of action` : "none"}
                      {info.limitation_days && d.cause && d.filing && (() => { const days = Math.round((+new Date(d.filing) - +new Date(d.cause)) / 864e5); return <span className={days > info.limitation_days ? "font-semibold text-bad" : ""}> · {days} days elapsed{days > info.limitation_days ? " — time-barred" : ""}</span>; })()}</p>
                  </div>)}
              </div>))}

            {d.step === 1 && <PartiesStep d={d} set={set} advocates={advocates.data?.users ?? []} advocatesLoading={advocates.loading} advocatesError={advocates.error} reloadAdvocates={advocates.reload} />}
            {d.step === 2 && info && <DocsStep d={d} set={set} required={info.required_documents} />}

            {d.step === 3 && (
              <div className="space-y-3">
                <Btn variant="primary" busy={feeBusy} onClick={calc}>Calculate fee via API</Btn>
                {feeErr && <ApiErrorView error={feeErr} onRetry={calc} />}
                {fee && <FeeView fee={fee} />}
                
              </div>)}

            {d.step === 4 && (
              <div className="space-y-3">
                <Btn variant="primary" busy={valBusy} onClick={validate}><ShieldCheck className="h-4 w-4" />Validate</Btn>
                {valErr && <ApiErrorView error={valErr} onRetry={validate} />}
                {objs && (objs.clean
                  ? <div className="flex items-center gap-2 border border-ok bg-ok-bg p-3 text-ok"><CheckCircle2 className="h-5 w-5" /><p className="font-semibold">Clean — no objections. Next number would be {info?.next_number}.</p></div>
                  : <ObjectionList list={objs.objections} />)}
              </div>)}

            {d.step === 5 && (
              <div className="space-y-3">
                <dl className="border border-ink bg-well px-3 py-1"><KV k="Case type" v={d.caseType} /><KV k="Title" v={d.title} /><KV k="Jurisdiction" v={principal.jurisdiction} />
                  <KV k="Parties" v={`${payload.parties.length}`} /><KV k="Documents attached" v={`${payload.documents.length} / ${info?.required_documents.length ?? 0} required`} />
                  <KV k="Validated" v={objs ? (objs.clean ? <Tag tone="ok">clean</Tag> : <Tag tone="bad">{objs.objections.length} objection(s)</Tag>) : <Tag tone="warn">not validated</Tag>} /></dl>
                {subErr && <ApiErrorView error={subErr} />}
                <Btn variant="primary" busy={subBusy} onClick={submit}>Submit filing</Btn>
              </div>)}
          </div>
          <footer className="flex justify-between border-t border-ink px-4 py-2.5">
            <Btn onClick={() => set({ step: Math.max(0, d.step - 1) })} disabled={d.step === 0}><ArrowLeft className="h-4 w-4" />Back</Btn>
            <div className="flex gap-2"><Btn variant="ghost" onClick={restart}>Reset form</Btn>{d.step < 5 && <Btn variant="primary" onClick={next}>Next<ArrowRight className="h-4 w-4" /></Btn>}</div>
          </footer>
        </Panel>
      )}
    </div>
  );
}

function ObjectionList({ list }: { list: Objection[] }) {
  return (
    <ul className="space-y-2" aria-label="Scrutiny objections">
      {list.map((o, i) => (
        <li key={i} className="border border-bad bg-bad-bg p-2.5 text-sm"><p className="flex items-center gap-2 font-semibold"><XCircle className="h-4 w-4 text-bad" />{o.message}<Tag tone="bad">{o.code}</Tag></p>
          <p className="mt-1 text-ink-soft"><b>Remedy:</b> {o.remedy}</p></li>))}
    </ul>
  );
}

export function FeeView({ fee }: { fee: FeeResult }) {
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto border border-ink">
        <table className="w-full text-sm"><thead className="label-sm bg-panel text-ink-soft"><tr><th className="px-3 py-1.5 text-left">Line</th><th className="px-3 text-right">Amount</th></tr></thead>
          <tbody>
            {fee.lines.map((l, i) => <tr key={i} className="border-t border-line"><td className="px-3 py-1.5">{l.label}</td><td className={`px-3 text-right ${l.amount < 0 ? "text-ok" : ""}`}>{inr(l.amount)}</td></tr>)}
            <tr className="border-t border-ink font-semibold"><td className="px-3 py-1.5">Subtotal</td><td className="px-3 text-right">{inr(fee.subtotal)}</td></tr>
            {fee.waived > 0 && <tr className="text-ok"><td className="px-3 py-1.5">Waived (exemptions)</td><td className="px-3 text-right">− {inr(fee.waived)}</td></tr>}
            <tr className="border-t border-ink bg-olive-soft text-base font-bold"><td className="px-3 py-2">Total payable</td><td className="px-3 text-right">{inr(fee.total)}</td></tr>
          </tbody></table>
      </div>
      {fee.ad_valorem_slabs.length > 0 && (
        <div className="overflow-x-auto border border-ink"><table className="w-full text-sm"><caption className="label-sm bg-panel px-3 py-1.5 text-left text-ink-soft">Ad valorem slabs</caption>
          <tbody>{fee.ad_valorem_slabs.map((s, i) => <tr key={i} className="border-t border-line"><td className="px-3 py-1">{s.slab}</td><td>{(s.rate * 100).toFixed(0)}%</td><td>{inr(s.portion)}</td><td className="px-3 text-right">{inr(s.amount)}</td></tr>)}</tbody></table></div>)}
      <p className="text-xs text-ink-soft">Schedule effective from {fee.schedule_effective_from} (selected by filing date {fee.filing_date}).</p>
      <p className="text-xs text-ink-soft">{fee.disclaimer}</p>
    </div>
  );
}

function PartiesStep({ d, set, advocates, advocatesLoading, advocatesError, reloadAdvocates }: {
  d: Draft;
  set: (p: Partial<Draft>) => void;
  advocates: AdvocateUser[];
  advocatesLoading: boolean;
  advocatesError?: Error;
  reloadAdvocates: () => void;
}) {
  const upd = (i: number, p: Partial<PartyInput>) => set({ parties: d.parties.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="space-y-3">
      {advocatesError && <ApiErrorView error={advocatesError} onRetry={reloadAdvocates} compact />}
      {d.parties.map((p, i) => (
        <fieldset key={i} className="grid gap-3 border border-ink bg-well p-3 md:grid-cols-3">
          <legend className="label-sm px-1 text-ink-soft">Party {i + 1}</legend>
          <Field label="Side">{(id) => <SelectInput id={id} value={p.side} onChange={(e) => upd(i, { side: e.target.value as PartyInput["side"] })}><option value="petitioner">Petitioner</option><option value="respondent">Respondent</option></SelectInput>}</Field>
          <Field label="Name">{(id) => <TextInput id={id} value={p.name} onChange={(e) => upd(i, { name: e.target.value })} />}</Field>
          <Field label="Advocate" hint="Select an advocate from the directory to include their Bar Council ID.">{(id) => (
            <AdvocateSearch id={id} value={p.advocate ?? ""} advocates={advocates} loading={advocatesLoading}
              onChange={(value, barCouncilId) => upd(i, { advocate: value, advocate_bar_council_id: barCouncilId })} />
          )}</Field>
          <Field label="Email">{(id) => <TextInput id={id} type="email" value={p.email ?? ""} onChange={(e) => upd(i, { email: e.target.value })} />}</Field>
          <Field label="Phone">{(id) => <TextInput id={id} value={p.phone ?? ""} onChange={(e) => upd(i, { phone: e.target.value })} />}</Field>
          <div className="flex items-end justify-between gap-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!p.in_custody} onChange={(e) => upd(i, { in_custody: e.target.checked })} />In custody </label>
            {d.parties.length > 2 && <Btn variant="ghost" aria-label="Remove party" onClick={() => set({ parties: d.parties.filter((_, j) => j !== i) })}><Trash2 className="h-4 w-4" /></Btn>}
          </div>
        </fieldset>))}
      <Btn onClick={() => set({ parties: [...d.parties, { side: "petitioner", name: "" }] })}><Plus className="h-4 w-4" />Add party</Btn>
      
    </div>
  );
}

function AdvocateSearch({ id, value, advocates, loading, onChange }: {
  id: string;
  value: string;
  advocates: AdvocateUser[];
  loading: boolean;
  onChange: (value: string, barCouncilId?: string) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const matches = useMemo(() => {
    const query = value.trim().toLocaleLowerCase();
    return advocates
      .filter((advocate) => !query ||
        advocate.display_name.toLocaleLowerCase().includes(query) ||
        advocate.bar_council_id.toLocaleLowerCase().includes(query))
      .sort((a, b) => a.display_name.localeCompare(b.display_name));
  }, [advocates, value]);

  const choose = (advocate: AdvocateUser) => {
    onChange(advocate.display_name, advocate.bar_council_id);
    setOpen(false);
    setActiveIndex(-1);
  };

  return (
    <div className="relative" onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
    }}>
      <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-ink-soft" aria-hidden="true" />
      <TextInput
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
        autoComplete="off"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value, undefined); setOpen(true); setActiveIndex(-1); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            setActiveIndex((index) => matches.length ? (index + 1) % matches.length : -1);
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
            setActiveIndex((index) => matches.length ? (index < 0 ? matches.length - 1 : (index - 1 + matches.length) % matches.length) : -1);
          } else if (e.key === "Enter" && open && activeIndex >= 0) {
            e.preventDefault();
            choose(matches[activeIndex]);
          } else if (e.key === "Escape") {
            setOpen(false);
            setActiveIndex(-1);
          }
        }}
        className="!pl-8"
      />
      {open && (
        <div id={listId} role="listbox" aria-label="Available advocates"
          className="absolute z-20 mt-1 max-h-52 w-full overflow-y-auto border border-ink bg-card shadow-hard">
          {loading ? <p className="px-3 py-2 text-sm text-ink-soft" role="status">Loading advocates…</p> :
            matches.length === 0 ? <p className="px-3 py-2 text-sm text-ink-soft" role="status">{advocates.length ? "No advocates match." : "No advocates available."}</p> :
            matches.map((advocate, index) => (
              <div key={advocate.id} id={`${listId}-option-${index}`} role="option" aria-selected={activeIndex === index}
                onMouseDown={(e) => e.preventDefault()} onClick={() => choose(advocate)}
                className={`cursor-pointer px-3 py-2 text-sm hover:bg-olive-soft ${activeIndex === index ? "bg-olive-soft" : ""}`}>
                {advocate.display_name} <span className="text-xs text-ink-soft">({advocate.bar_council_id})</span>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}

function DocsStep({ d, set, required }: { d: Draft; set: (p: Partial<Draft>) => void; required: string[] }) {
  const api = useCourtApi();
  const { principal } = usePrincipal();
  const toast = useToast(); const { settings } = useSettings();
  const existing = useAsync((s) => api.listDocuments({ limit: 200 }, s), [api]);
  const [busy, setBusy] = useState<string>();
  const [err, setErr] = useState<Record<string, string>>({});

  const upload = async (role: string, f: File | undefined) => {
    if (!f) return;
    const bad = validateCourtFile(f);
    if (bad) { setErr((e) => ({ ...e, [role]: bad })); return; }
    setErr((e) => ({ ...e, [role]: "" })); setBusy(role);
    try {
      const fd = new FormData();
      fd.set("file", f); fd.set("title", `${humanize(role)} — ${d.title || "draft"}`); fd.set("jurisdiction", principal.jurisdiction); fd.set("doc_type", role); fd.set("classification", "restricted");
      const doc = await api.uploadDocument(fd); screenInBackground(settings.cernpix, doc.document_id, 1, f);
      set({ docs: { ...d.docs, [role]: { document_id: doc.document_id, label: f.name } } });
    } catch (e) { setErr((x) => ({ ...x, [role]: (e as Error).message })); toast({ tone: "bad", title: "Upload failed" }); } finally { setBusy(undefined); }
  };
  return (
    <div className="space-y-3">
      {required.map((role) => {
        const cur = d.docs[role];
        return (
          <div key={role} className="grid items-start gap-3 border border-ink bg-well p-3 md:grid-cols-[12rem_1fr]">
            <p className="flex items-center gap-1.5 font-semibold">{cur ? <CheckCircle2 className="h-4 w-4 text-ok" /> : <AlertTriangle className="h-4 w-4 text-warn" />}{humanize(role)}</p>
            <div className="space-y-2">
              {cur && <p className="flex items-center gap-2 text-sm"><Paperclip className="h-4 w-4" />{cur.label}<Btn variant="ghost" onClick={() => { const n = { ...d.docs }; delete n[role]; set({ docs: n }); }}>Remove</Btn></p>}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-ink bg-card px-3 py-1 text-[13px] font-semibold hover:bg-olive-soft">
                  {busy === role ? "Uploading…" : "Upload file"}<input type="file" className="sr-only" disabled={!!busy} accept=".pdf,.png,.jpg,.jpeg,.tif,.tiff,.bmp,.webp,.docx" onChange={(e) => { upload(role, e.target.files?.[0]); e.target.value = ""; }} /></label>
                <SelectInput aria-label={`Use existing document for ${role}`} className="!w-auto max-w-xs" value="" onChange={(e) => { const doc = existing.data?.find((x) => x.document_id === e.target.value); if (doc) set({ docs: { ...d.docs, [role]: { document_id: doc.document_id, label: doc.title } } }); }}>
                  <option value="">…or attach existing</option>{existing.data?.map((x) => <option key={x.document_id} value={x.document_id}>{x.title} ({x.doc_type})</option>)}
                </SelectInput>
              </div>
              {err[role] && <p className="text-xs font-medium text-bad" role="alert">{err[role]}</p>}
            </div>
          </div>);
      })}
    </div>
  );
}

function ResultView({ r, onRestart, onEdit, next }: { r: FilingResult; onRestart: () => void; onEdit: () => void; next?: string }) {
  const ok = r.status === "accepted";
  return (
    <Panel>
      <div className={`flex items-center gap-3 border-b border-ink p-4 ${ok ? "bg-ok-bg" : "bg-bad-bg"}`}>
        {ok ? <CheckCircle2 className="h-8 w-8 text-ok" /> : <XCircle className="h-8 w-8 text-bad" />}
        <div><p className="text-xl font-bold">{ok ? "Filing accepted" : "Filing rejected"}</p>
          {ok && r.case_number ? <p className="text-lg">Case number <b>{r.case_number}</b></p> : <p className="text-sm">No case number was allocated. {r.note}</p>}</div>
      </div>
      <div className="space-y-3 p-4">
        {!ok && <><ObjectionList list={r.objections} /><p className="text-sm">The attempt <b>is recorded</b> (filing id <code>{r.filing_id.slice(0, 8)}</code>) but consumed no case number{next ? <>. The next number is still <b>{next}</b></> : null}.</p></>}
        {r.fee && <FeeView fee={r.fee} />}
        {r.confirmations.length > 0 && (
          <div><h3 className="label-sm mb-1 text-ink-soft">Confirmations</h3>
            <ul className="space-y-1">{r.confirmations.map((c, i) => <li key={i} className="flex flex-wrap items-center gap-2 border border-ink bg-well px-2.5 py-1.5 text-sm"><b>{c.party}</b><span className="text-ink-soft">{c.channel ?? "—"} → {c.destination ?? "—"}</span><Tag tone={c.status === "queued" ? "warn" : "neutral"}>{c.status === "queued" ? "queued — not sent" : humanize(c.status)}</Tag></li>)}</ul>
            </div>)}
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={ok ? onRestart : onEdit}>{ok ? "File another" : "Correct and refile (keeps your entries)"}</Btn>
          {ok && r.case_id && <Link to={`/cases/${r.case_id}`} className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-card px-3.5 py-1.5 text-[13px] font-semibold">Open case</Link>}
        </div>
      </div>
    </Panel>
  );
}
