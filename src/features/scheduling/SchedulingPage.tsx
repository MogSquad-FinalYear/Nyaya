import { useEffect, useMemo, useState } from "react";
import { Ban, BellRing, CalendarClock, CalendarPlus, CheckCircle2, ListChecks, Video } from "lucide-react";
import { useCourtApi } from "../../lib/court/useCourt";
import { useAsync } from "../../lib/useAsync";
import { useRouter } from "../../lib/router";
import { usePrincipal } from "../../lib/court/principal";
import { ApiError } from "../../lib/http";
import type { Availability, CaseHearing, Conflict, HearingDetail, Slot } from "../../lib/court/types";
import { ApiErrorView, Btn, ConfirmDialog, Dialog, Drawer, EmptyBlock, Field, KV, Notice, Panel, PanelHead, SelectInput, Segmented, Skeleton, Tag, TextInput, useToast } from "../../components/bru/ui";
import { addDays, fmtDateTime, fmtTime, humanize, todayISO } from "../../lib/courtFormat";
import { useAuth } from "../../lib/auth";

type Tab = "calendar" | "cause" | "reminders";
type Mode = "day" | "week";

const KIND_TEXT: Record<string, string> = {
  judge_busy: "Judge busy — already listed in this window",
  courtroom_busy: "Courtroom busy — the hall is occupied",
  advocate_double_listed: "Advocate double-listed — counsel is listed elsewhere at this hour (checked across courts)",
  court_holiday: "Court holiday",
  outside_sitting_hours: "Outside this judge's sitting hours",
  no_video_link: "No video link in this courtroom",
  invalid_window: "Invalid time window",
  unknown_judge: "Unknown judge", unknown_courtroom: "Unknown courtroom",
  judge_inactive: "Judge inactive", courtroom_inactive: "Courtroom inactive", cross_court: "Judge and courtroom belong to different courts",
};
const explain = (k: string) => KIND_TEXT[k] ?? humanize(k);

function mondayOf(day: string) { const d = new Date(day + "T00:00:00"); const off = (d.getDay() + 6) % 7; return addDays(day, -off); }

export function SchedulingPage() {
  const api = useCourtApi();
  const { principal } = usePrincipal();
  const { hasPermission } = useAuth();
  const { search } = useRouter();
  const [tab, setTab] = useState<Tab>("calendar");
  const [mode, setMode] = useState<Mode>("day");
  const [caseId, setCaseId] = useState(search.get("case") ?? "");
  const [judgeId, setJudgeId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [day, setDay] = useState(todayISO());
  const [dur, setDur] = useState(30);
  const [videoOverride, setVideoOverride] = useState<boolean | null>(null);
  const [pick, setPick] = useState<Slot>();
  const [openHearing, setOpenHearing] = useState<string>();

  const res = useAsync((s) => api.resources(s), [api]);
  const cases = useAsync((s) => api.listCases(100, s), [api]);
  const theCase = useAsync((s) => api.getCase(caseId, s), [api, caseId], !!caseId);

  useEffect(() => { if (res.data) { setJudgeId((j) => j || res.data!.judges[0]?.id || ""); setRoomId((r) => r || res.data!.courtrooms[0]?.id || ""); } }, [res.data]);

  const custody = theCase.data?.parties.filter((p) => p.in_custody) ?? [];
  const requiresVideo = videoOverride ?? custody.length > 0;
  const room = res.data?.courtrooms.find((r) => r.id === roomId);
  const days = mode === "day" ? [day] : Array.from({ length: 7 }, (_, i) => addDays(mondayOf(day), i));
  const ready = !!(caseId && judgeId && roomId);

  const avail = useAsync(async (signal) => Promise.all(days.map((d) =>
    api.availability({ case_id: caseId, judge_id: judgeId, courtroom_id: roomId, day: d, duration_minutes: dur, requires_video: requiresVideo }, signal)
      .then((a) => ({ day: d, a }), (e: Error) => ({ day: d, e })))), [api, caseId, judgeId, roomId, day, mode, dur, requiresVideo], ready && tab === "calendar");

  return (
    <div className="space-y-4 p-3 sm:p-5">
      <Panel tone="panel">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight"><CalendarClock className="h-5 w-5" />Hearings</h1>
          <Segmented<Tab> label="Section" value={tab} onChange={setTab} options={[{ id: "calendar", label: <><CalendarPlus className="h-3.5 w-3.5" />Calendar</> }, { id: "cause", label: <><ListChecks className="h-3.5 w-3.5" />Cause list</> }, { id: "reminders", label: <><BellRing className="h-3.5 w-3.5" />Reminders</> }]} />
        </div>
        {tab === "calendar" && (
          <div className="grid gap-3 border-t border-ink p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Case">{(id) => <SelectInput id={id} value={caseId} onChange={(e) => { setCaseId(e.target.value); setVideoOverride(null); }}><option value="">Select case…</option>{cases.data?.cases.map((c) => <option key={c.id} value={c.id}>{c.case_number} — {c.title}</option>)}</SelectInput>}</Field>
            <Field label="Judge">{(id) => <SelectInput id={id} value={judgeId} onChange={(e) => setJudgeId(e.target.value)}>{res.data?.judges.map((j) => <option key={j.id} value={j.id}>{j.name} ({j.sitting_start}–{j.sitting_end})</option>)}</SelectInput>}</Field>
            <Field label="Courtroom">{(id) => <SelectInput id={id} value={roomId} onChange={(e) => setRoomId(e.target.value)}>{res.data?.courtrooms.map((r) => <option key={r.id} value={r.id}>{r.name}{r.video_link ? " · video" : " · no video"}</option>)}</SelectInput>}</Field>
            <Field label="Date">{(id) => <TextInput id={id} type="date" value={day} onChange={(e) => setDay(e.target.value || todayISO())} />}</Field>
            <Field label="Duration">{(id) => <SelectInput id={id} value={dur} onChange={(e) => setDur(+e.target.value)}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} min</option>)}</SelectInput>}</Field>
            <div className="sm:col-span-2"><span className="label-sm text-ink-soft">Video attendance</span>
              <label className="mt-1 flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={requiresVideo} onChange={(e) => setVideoOverride(e.target.checked)} />
                <span>Requires video link{custody.length > 0 && videoOverride === null && <b className="text-bad"> — required because {custody.map((p) => p.name).join(", ")} {custody.length > 1 ? "are" : "is"} in custody (inferred by the court API)</b>}</span></label></div>
            <div className="flex items-end"><Segmented<Mode> label="View" value={mode} onChange={setMode} options={[{ id: "day", label: "Day" }, { id: "week", label: "Week" }]} /></div>
          </div>)}
        {res.error && <div className="p-3"><ApiErrorView error={res.error} onRetry={res.reload} /></div>}
      </Panel>

      {tab === "calendar" && (
        <>
          {!ready && <EmptyBlock title="Choose a case to see availability" />}
          {ready && avail.loading && !avail.data && <Panel className="p-4"><Skeleton lines={6} /></Panel>}
          {avail.error && <ApiErrorView error={avail.error} onRetry={avail.reload} />}
          {avail.data && <Grid results={avail.data} mode={mode} onPick={setPick} canSchedule={hasPermission("scheduling:write")} />}
          {theCase.data && (
            <Panel><PanelHead title={`Hearings for ${theCase.data.case_number}`} />
              <div className="space-y-2 p-3">{theCase.data.hearings.length === 0 && <p className="text-sm text-ink-soft">None scheduled.</p>}
                {theCase.data.hearings.map((h) => (
                  <button key={h.id} onClick={() => setOpenHearing(h.id)} className="flex w-full flex-wrap items-center gap-2 border border-ink bg-card p-2 text-left text-sm hover:bg-olive-soft">
                    <Tag tone={h.status === "adjourned" ? "warn" : "ok"}>{humanize(h.status)}</Tag>{fmtDateTime(h.starts_at)} – {fmtTime(h.ends_at)}<span className="text-ink-soft">{h.judge_name} · {h.courtroom_name}</span></button>))}</div></Panel>)}
        </>)}
      {tab === "cause" && <CauseList />}
      {tab === "reminders" && <Reminders hearings={theCase.data?.hearings} />}

      {pick && theCase.data && (
        <ScheduleDialog slot={pick} caseId={caseId} judgeId={judgeId} roomId={roomId} requiresVideo={requiresVideo} roomHasVideo={!!room?.video_link} custodyNames={custody.map((p) => p.name)}
          caseNumber={theCase.data.case_number} onClose={() => setPick(undefined)} onDone={() => { setPick(undefined); avail.reload(); theCase.reload(); }} />)}
      {openHearing && <HearingDrawer id={openHearing} onClose={() => setOpenHearing(undefined)} onChanged={() => { avail.reload(); theCase.reload(); }} />}
    </div>
  );
}

type DayResult = { day: string; a: Availability } | { day: string; e: Error };

function Grid({ results, mode, onPick, canSchedule }: { results: DayResult[]; mode: Mode; onPick: (s: Slot) => void; canSchedule: boolean }) {
  const [why, setWhy] = useState<Slot>();
  // Rows = distinct start times across days.
  const times = useMemo(() => [...new Set(results.flatMap((r) => ("a" in r ? r.a.slots.map((s) => s.starts_at.slice(11, 16)) : [])))].sort(), [results]);
  const ok = results.filter((r): r is { day: string; a: Availability } => "a" in r);
  return (
    <Panel>
      <PanelHead title="Availability matrix" right={<span className="flex flex-wrap gap-1.5 text-xs"><Tag tone="ok">free</Tag><Tag tone="bad">blocked</Tag></span>} />
      <div className="overflow-x-auto p-3">
        {results.map((r) => "e" in r && <div key={r.day} className="mb-2"><ApiErrorView compact error={r.e} neutral404={undefined} /></div>)}
        {ok.length === 0 ? null : times.length === 0 ? <EmptyBlock title="No sitting slots" text={ok[0].a.total_slots === 0 ? "The judge has no slots this day (e.g. a holiday or outside sitting hours)." : undefined} /> : (
          <table className="w-full border-collapse text-xs"><thead><tr><th className="w-14 p-1 text-left text-ink-soft">Time</th>{ok.map((r) => <th key={r.day} className="p-1 text-left">{new Date(r.day + "T00:00").toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short" })}<span className="block font-normal text-ink-soft">{r.a.free_count}/{r.a.total_slots} free</span></th>)}</tr></thead>
            <tbody>{times.map((t) => (
              <tr key={t}><td className="p-1 font-semibold">{t}</td>
                {ok.map((r) => {
                  const s = r.a.slots.find((x) => x.starts_at.slice(11, 16) === t);
                  if (!s) return <td key={r.day} className="border border-line bg-well p-1 text-center text-ink-soft">—</td>;
                  return (
                    <td key={r.day} className="border border-line p-0.5">
                      {s.free
                        ? <button disabled={!canSchedule} title={canSchedule ? "Schedule here" : "This role may not schedule hearings"} onClick={() => onPick(s)} className="w-full border border-ok bg-ok-bg px-1 py-1.5 font-semibold text-ok hover:bg-ok hover:text-white disabled:opacity-50">Free</button>
                        : <button onClick={() => setWhy(s)} title={(s.blocked_by ?? []).map(explain).join("; ")} className="w-full border border-bad bg-bad-bg px-1 py-1.5 text-left text-bad hover:bg-bad hover:text-white">{(s.blocked_by ?? []).map((k) => k.replace(/_/g, " ")).join(" + ")}</button>}
                    </td>);
                })}</tr>))}</tbody></table>)}
              </div>
      {why && <Dialog title={`${fmtDateTime(why.starts_at)} is blocked`} onClose={() => setWhy(undefined)} footer={<Btn onClick={() => setWhy(undefined)}>Close</Btn>}>
        <ul className="space-y-1.5">{(why.blocked_by ?? []).map((k) => <li key={k} className="flex gap-2"><Ban className="mt-0.5 h-4 w-4 shrink-0 text-bad" />{explain(k)}</li>)}</ul></Dialog>}
    </Panel>
  );
}

function conflictsOf(e: unknown): Conflict[] | null {
  if (e instanceof ApiError && e.status === 409) {
    const d = e.detail as { conflicts?: Conflict[] } | undefined;
    if (d?.conflicts) return d.conflicts;
  }
  return null;
}

function ScheduleDialog({ slot, caseId, judgeId, roomId, requiresVideo, roomHasVideo, custodyNames, caseNumber, onClose, onDone }: {
  slot: Slot; caseId: string; judgeId: string; roomId: string; requiresVideo: boolean; roomHasVideo: boolean; custodyNames: string[]; caseNumber: string; onClose: () => void; onDone: () => void;
}) {
  const api = useCourtApi(); const toast = useToast();
  const { hasPermission } = useAuth();
  const [purpose, setPurpose] = useState("");
  const [busy, setBusy] = useState(false);
  const [conf, setConf] = useState<Conflict[] | null>(null);
  const [err, setErr] = useState<Error>();
  const go = async () => {
    setBusy(true); setConf(null); setErr(undefined);
    try {
      const r = await api.scheduleHearing({ case_id: caseId, judge_id: judgeId, courtroom_id: roomId, starts_at: slot.starts_at, ends_at: slot.ends_at, purpose: purpose.trim() || undefined, requires_video: requiresVideo });
      toast({ tone: "ok", title: `Hearing scheduled for ${r.case_number}`, text: `${r.reminders.length} reminder(s) queued (not sent).` }); onDone();
    } catch (e) { const c = conflictsOf(e); if (c) setConf(c); else setErr(e as Error); } finally { setBusy(false); }
  };
  return (
    <Dialog title={`Schedule ${caseNumber}`} onClose={onClose} footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" busy={busy} disabled={!hasPermission("scheduling:write")} onClick={go}>Schedule hearing</Btn></>}>
      <div className="space-y-3">
        <p className="font-semibold">{fmtDateTime(slot.starts_at)} – {fmtTime(slot.ends_at)}</p>
        {requiresVideo && <Notice tone={roomHasVideo ? "info" : "bad"} title="Video attendance required"><Video className="mr-1 inline h-3.5 w-3.5" />{custodyNames.length ? `${custodyNames.join(", ")} in custody — the court API infers video attendance.` : "Video was requested."} {roomHasVideo ? "This courtroom has a video link." : "This courtroom has NO video link and will be refused."}</Notice>}
        <Field label="Purpose">{(id) => <TextInput id={id} value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="e.g. Arguments" />}</Field>
        {conf && <div role="alert" className="border border-bad bg-bad-bg p-2.5 text-sm"><p className="font-semibold">Refused — {conf.length} conflict{conf.length > 1 ? "s" : ""}:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">{conf.map((c, i) => <li key={i}><b>{explain(c.kind)}</b>{c.detail ? <span className="text-ink-soft"> — {String(typeof c.detail === "string" ? c.detail : JSON.stringify(c.detail))}</span> : null}</li>)}</ul></div>}
        {err && <ApiErrorView error={err} />}
      </div>
    </Dialog>
  );
}

function HearingDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const api = useCourtApi(); const toast = useToast();
  const { hasPermission } = useAuth();
  const h = useAsync((s) => api.getHearing(id, s), [api, id]);
  const [adj, setAdj] = useState(false); const [reason, setReason] = useState(""); const [busy, setBusy] = useState(false);
  const [skippedNote, setSkippedNote] = useState(false);
  const d = h.data as HearingDetail | undefined;
  const go = async () => {
    setBusy(true);
    try { await api.adjourn(id, reason.trim()); setAdj(false); setSkippedNote(true); toast({ tone: "ok", title: "Hearing adjourned" }); h.reload(); onChanged(); }
    catch (e) { toast({ tone: "bad", title: "Adjourn failed", text: (e as Error).message }); } finally { setBusy(false); }
  };
  return (
    <Drawer title="Hearing" onClose={onClose}>
      {h.loading && !d && <Skeleton lines={5} />}{h.error && <ApiErrorView error={h.error} onRetry={h.reload} />}
      {d && (
        <div className="space-y-4">
          <p className="text-lg font-semibold">{d.case_number} — {d.title}</p>
          <dl><KV k="Status" v={<Tag tone={d.status === "adjourned" ? "warn" : "ok"}>{humanize(d.status)}</Tag>} /><KV k="When" v={`${fmtDateTime(d.starts_at)} – ${fmtTime(d.ends_at)}`} /><KV k="Judge" v={d.judge_name} /><KV k="Courtroom" v={`${d.courtroom_name} (cap. ${d.capacity})`} /><KV k="Video" v={d.requires_video ? "Required" : "No"} />{d.purpose && <KV k="Purpose" v={d.purpose} />}</dl>
          <section><h4 className="label-sm mb-1 text-ink-soft">Reminders</h4>
            {d.reminders.length === 0 ? <p className="text-sm text-ink-soft">None.</p> : <ul className="space-y-1">{d.reminders.map((r, i) => <li key={i} className="flex flex-wrap items-center gap-2 border border-ink bg-well px-2 py-1 text-sm"><Tag tone={r.status === "skipped" ? "warn" : "neutral"}>{r.status}</Tag>{r.channel} → {r.destination}<span className="text-xs text-ink-soft">for {fmtDateTime(r.scheduled_for)}</span></li>)}</ul>}
            {(skippedNote || d.status === "adjourned") && <p className="mt-1 text-xs text-ink-soft">Adjourned — queued reminders were skipped.</p>}</section>
          <Btn variant="danger" disabled={!hasPermission("scheduling:write") || d.status === "adjourned"} why={d.status === "adjourned" ? "Already adjourned" : "Your account may not adjourn hearings"} onClick={() => setAdj(true)}>Adjourn hearing</Btn>
          {adj && <ConfirmDialog danger title="Adjourn hearing?" confirmLabel="Adjourn" busy={busy} onClose={() => setAdj(false)} onConfirm={go}
            body={<div className="space-y-2"><p>This frees the slot and skips its queued reminders.</p><Field label="Reason">{(i) => <TextInput id={i} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field></div>} />}
        </div>)}
    </Drawer>
  );
}

function CauseList() {
  const api = useCourtApi();
  const [day, setDay] = useState(todayISO());
  const cl = useAsync((s) => api.causeList(day, s), [api, day]);
  return (
    <Panel><PanelHead title="Cause list" right={<TextInput type="date" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} className="!w-auto" />} />
      <div className="p-3">{cl.loading && <Skeleton />}{cl.error && <ApiErrorView error={cl.error} onRetry={cl.reload} />}
        {cl.data?.holiday && <Tag tone="warn">Court holiday: {cl.data.holiday}</Tag>}
        {cl.data && cl.data.items.length === 0 && <EmptyBlock title="Nothing listed" text="Part-heard matters are listed first, then scheduled, adjourned and disposed." />}
        <ul className="space-y-2">{cl.data?.items.map((i) => <li key={i.item_no} className="border border-ink bg-card p-2 text-sm"><b>{i.item_no}. {i.case_number}</b> <Tag>{humanize(i.status)}</Tag> <span className="text-ink-soft">{fmtTime(i.starts_at)} · {i.judge} · {i.courtroom}</span><p className="text-xs text-ink-soft">{i.title}{i.advocates.length ? ` · ${i.advocates.join(", ")}` : ""}</p></li>)}</ul></div></Panel>
  );
}

function Reminders({ hearings }: { hearings?: CaseHearing[] }) {
  const api = useCourtApi(); const toast = useToast();
  const { hasPermission } = useAuth();
  const due = useAsync((s) => api.dueReminders(s), [api]);
  const [hid, setHid] = useState(""); const [days, setDays] = useState(3); const [busy, setBusy] = useState(false);
  const queue = async () => {
    setBusy(true);
    try { await api.queueReminders(hid, days); toast({ tone: "ok", title: "Reminders queued", text: "Queued only — nothing is delivered." }); due.reload(); }
    catch (e) { toast({ tone: "bad", title: "Could not queue", text: (e as Error).message }); } finally { setBusy(false); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel><PanelHead title="Queue reminders" /><div className="space-y-3 p-4">
        <Field label="Hearing (choose a case on the Calendar tab first)">{(id) => <SelectInput id={id} value={hid} onChange={(e) => setHid(e.target.value)}><option value="">Select hearing…</option>{hearings?.filter((h) => h.status !== "adjourned").map((h) => <option key={h.id} value={h.id}>{fmtDateTime(h.starts_at)}</option>)}</SelectInput>}</Field>
        <Field label="Days before">{(id) => <TextInput id={id} type="number" min={0} value={days} onChange={(e) => setDays(+e.target.value)} />}</Field>
        <Btn variant="primary" busy={busy} disabled={!hid || !hasPermission("scheduling:write")} why="Your account may not schedule reminders" onClick={queue}>Queue</Btn></div></Panel>
      <Panel><PanelHead title="Due reminders" right={<Btn onClick={due.reload}>Refresh</Btn>} /><div className="p-3">
        {due.loading && <Skeleton />}{due.error && <ApiErrorView error={due.error} onRetry={due.reload} />}
        {due.data && (due.data.count === 0 ? <EmptyBlock title="None due" /> : <ul className="space-y-1">{due.data.reminders.map((r, i) => <li key={i} className="border border-ink bg-card px-2 py-1 text-sm"><Tag>{r.status}</Tag> {r.case_number} · {r.channel} → {r.destination}<span className="block text-xs text-ink-soft">scheduled for {fmtDateTime(r.scheduled_for)}</span></li>)}</ul>)}</div></Panel>
    </div>
  );
}
