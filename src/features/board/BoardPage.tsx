import { useMemo, useState } from "react";
import { AlertTriangle, BarChart3, CalendarClock, FilePlus2, Gavel, ListChecks, Search, ShieldCheck, Video, LayoutGrid, FolderOpen } from "lucide-react";
import { useCourtApi } from "../../lib/court/useCourt";
import { useAsync } from "../../lib/useAsync";
import { Link, useRouter } from "../../lib/router";
import { useAuth } from "../../lib/auth";
import type { CaseDetail, CaseRow } from "../../lib/court/types";
import { ApiErrorView, Btn, Chip, Drawer, EmptyBlock, KV, Panel, PanelHead, SelectInput, Segmented, Skeleton, Tag, TextInput, type Tone } from "../../components/bru/ui";
import { fmtDate, fmtDateTime, fmtTime, humanize, todayISO } from "../../lib/courtFormat";
import { can } from "../../lib/court/permissions";

type View = "board" | "analytics" | "cause";
type ColId = "filed" | "listed" | "today" | "closed";
const COLS: { id: ColId; title: string; sub: string }[] = [
  { id: "filed", title: "Filed", sub: "Scrutiny passed · no hearing yet" },
  { id: "listed", title: "Hearing scheduled", sub: "Future hearing on calendar" },
  { id: "today", title: "Daily cause list", sub: "Listed for today" },
  { id: "closed", title: "Adjourned / Disposed", sub: "No active hearing" },
];

function columnOf(c: CaseDetail | undefined, today: string): ColId {
  const hs = c?.hearings ?? [];
  if (c && c.status !== "filed" && /dispos|closed|sealed/i.test(c.status)) return "closed";
  const active = hs.filter((h) => h.status === "scheduled" || h.status === "part_heard");
  if (active.some((h) => h.starts_at.slice(0, 10) === today)) return "today";
  if (active.length) return "listed";
  if (hs.length) return "closed";
  return "filed";
}

export function BoardPage() {
  const api = useCourtApi();
  const { user } = useAuth();
  const staff = !!user?.roles.some((r) => ["judge", "registrar", "clerk"].includes(r));
  const canFile = !!user?.permissions.includes("filing:submit");
  const { path, search, navigate } = useRouter();
  const today = todayISO();
  const [view, setView] = useState<View>("board");
  const [type, setType] = useState("ALL");
  const [judge, setJudge] = useState("");
  const [q, setQ] = useState(search.get("q") ?? "");
  const [day, setDay] = useState(today);
  const openId = path.startsWith("/cases/") ? decodeURIComponent(path.slice(7)) : null;

  const data = useAsync(async (signal) => {
    const { cases } = await api.listCases(100, signal);
    const details = await Promise.all(cases.map((c) => api.getCase(c.id, signal).catch(() => undefined)));
    const [types, res] = await Promise.all([api.caseTypes(signal).catch(() => undefined), api.resources(signal).catch(() => undefined)]);
    return { cases, details: new Map(details.filter(Boolean).map((d) => [d!.id, d!])), types: types?.case_types ?? [], judges: res?.judges ?? [] };
  }, [api]);
  const docs = useAsync((s) => api.listDocuments({ limit: 200 }, s), [api]);

  const rows = useMemo(() => {
    if (!data.data) return [];
    const needle = q.trim().toLowerCase();
    return data.data.cases.filter((c) => {
      if (!staff) {
        const me = (user?.display_name || "").toLowerCase();
        const d = data.data!.details.get(c.id);
        const related = c.filed_by === user?.id || (!!me && !!d?.parties.some((p) => p.name.toLowerCase() === me || (p.advocate ?? "").toLowerCase() === me));
        if (!related) return false;
      }
      if (type !== "ALL" && c.case_type !== type) return false;
      if (needle && !(`${c.case_number} ${c.title}`.toLowerCase().includes(needle))) return false;
      if (judge) { const d = data.data!.details.get(c.id); if (!d?.hearings.some((h) => h.judge_name === judge)) return false; }
      return true;
    });
  }, [data.data, type, q, judge, staff, user]);

  const byCol = useMemo(() => {
    const m: Record<ColId, CaseRow[]> = { filed: [], listed: [], today: [], closed: [] };
    for (const c of rows) m[columnOf(data.data?.details.get(c.id), today)].push(c);
    return m;
  }, [rows, data.data, today]);

  const hearingsTotal = data.data ? [...data.data.details.values()].reduce((n, d) => n + d.hearings.filter((h) => h.status === "scheduled" || h.status === "part_heard").length, 0) : 0;
  const types = ["ALL", ...(data.data?.types.map((t) => t.case_type) ?? [])];

  return (
    <div className="space-y-4 p-3 sm:p-5">
      <Panel tone="panel">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <h1 className="flex items-center gap-2 text-xl font-bold tracking-tight sm:text-2xl">{staff ? "Case board" : "My cases"}</h1>
          
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {staff && <SelectInput aria-label="Judge" value={judge} onChange={(e) => setJudge(e.target.value)} className="!w-auto !rounded-full font-semibold">
              <option value="">All judges</option>
              {data.data?.judges.map((j) => <option key={j.id} value={j.name}>{j.name}</option>)}
            </SelectInput>}
            {canFile && <Btn variant="primary" onClick={() => navigate("/filing")}><FilePlus2 className="h-4 w-4" />File a case</Btn>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 border-t border-ink px-4 py-2.5">
          <Segmented<View> label="View" value={view} onChange={setView} options={[
            { id: "board", label: <><LayoutGrid className="h-3.5 w-3.5" />Board</> },
            ...(staff ? [{ id: "analytics" as View, label: <><BarChart3 className="h-3.5 w-3.5" />Analytics</> }] : []),
            { id: "cause", label: <><ListChecks className="h-3.5 w-3.5" />Daily Cause List</> },
          ]} />
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Case type">
            <span className="label-sm text-ink-soft">Type</span>
            {types.map((t) => <Chip key={t} active={type === t} onClick={() => setType(t)}>{t}</Chip>)}
          </div>
          <div className="relative min-w-[12rem] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-ink-soft" />
            <TextInput aria-label="Filter cases" placeholder="Filter by number or title" value={q} onChange={(e) => setQ(e.target.value)} className="!rounded-full !pl-8" />
          </div>
        </div>
      </Panel>

      {data.error && <ApiErrorView error={data.error} onRetry={data.reload} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Dockets (visible to you)" value={data.data ? String(data.data.cases.length) : "…"} icon={<Gavel className="h-4 w-4" />} />
        <Stat label="Active hearings" value={data.data ? String(hearingsTotal) : "…"} icon={<CalendarClock className="h-4 w-4" />} />
        <Stat label="On today's list" value={data.data ? String(byCol.today.length) : "…"} icon={<ListChecks className="h-4 w-4" />} />
        <Stat label="Documents visible" value={docs.data ? String(docs.data.length) : docs.error ? "—" : "…"} icon={<ShieldCheck className="h-4 w-4" />} />
      </div>

      {view === "board" && (
        data.loading && !data.data ? <Panel className="p-4"><Skeleton lines={5} /></Panel> :
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-4">
          {COLS.map((col) => (
            <Panel key={col.id} tone="panel">
              <PanelHead title={<span>{col.title}</span>} right={<Tag tone="neutral">{byCol[col.id].length}</Tag>} />
              
              <div className="space-y-3 p-3">
                {byCol[col.id].length === 0 && <p className="border border-dashed border-ink-soft p-3 text-center text-xs text-ink-soft">No cases</p>}
                {byCol[col.id].map((c) => <CaseCard key={c.id} c={c} d={data.data?.details.get(c.id)} today={today} />)}
              </div>
            </Panel>
          ))}
        </div>
      )}
      {staff && view === "analytics" && data.data && <Analytics rows={rows} byCol={byCol} details={data.data.details} />}
      {view === "cause" && <CauseListView day={day} setDay={setDay} judge={judge} />}

      {openId && <CaseDrawer id={openId} onClose={() => navigate("/cases")} />}
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="border border-ink bg-card p-3 shadow-hard-sm">
      <p className="label-sm flex items-center justify-between text-ink-soft">{label}{icon}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight">{value}</p>
    </div>
  );
}

function CaseCard({ c, d, today }: { c: CaseRow; d?: CaseDetail; today: string }) {
  const pet = d?.parties.filter((p) => p.side === "petitioner") ?? [];
  const res = d?.parties.filter((p) => p.side === "respondent") ?? [];
  const advs = [...new Set((d?.parties ?? []).map((p) => p.advocate).filter(Boolean))] as string[];
  const next = d?.hearings.find((h) => (h.status === "scheduled" || h.status === "part_heard") && h.starts_at.slice(0, 10) >= today);
  const custody = d?.parties.some((p) => p.in_custody);
  const tone: Tone = c.status === "filed" ? "olive" : "neutral";
  return (
    <Link to={`/cases/${encodeURIComponent(c.id)}`} className="block border border-ink bg-card p-3 shadow-hard-sm transition hover:-translate-y-px hover:shadow-hard focus-visible:outline">
      <div className="flex items-center justify-between gap-2 text-[12px] font-semibold"><span>#{c.case_number}</span><Tag tone={tone}>{c.status}</Tag></div>
      <h3 className="mt-1.5 text-[15px] font-semibold leading-snug">{c.title}</h3>
      {d && <p className="mt-1 text-xs text-ink-soft">{pet.map((p) => p.name).join(", ") || "—"} v. {res.map((p) => p.name).join(", ") || "—"}</p>}
      {advs.length > 0 && <p className="text-xs text-ink-soft">Adv: {advs.join(", ")}</p>}
      <p className="mt-1 text-xs text-ink-soft">Filed {fmtDate(c.filed_at)}</p>
      {next && <p className="mt-2 border border-ink bg-well px-2 py-1 text-xs"><CalendarClock className="mr-1 inline h-3 w-3" />{fmtDateTime(next.starts_at)} · {next.courtroom_name}<br />{next.judge_name}</p>}
      <div className="mt-2 flex flex-wrap gap-1">
        {custody && <Tag tone="bad"><Video className="h-3 w-3" />In custody</Tag>}
        <Tag tone="neutral">{c.case_type}</Tag>
      </div>
    </Link>
  );
}

function Analytics({ rows, byCol, details }: { rows: CaseRow[]; byCol: Record<ColId, CaseRow[]>; details: Map<string, CaseDetail> }) {
  const byType = Object.entries(rows.reduce<Record<string, number>>((m, c) => ((m[c.case_type] = (m[c.case_type] ?? 0) + 1), m), {}));
  const hearingStatus = Object.entries([...details.values()].flatMap((d) => d.hearings).reduce<Record<string, number>>((m, h) => ((m[h.status] = (m[h.status] ?? 0) + 1), m), {}));
  const max = (xs: [string, number][]) => Math.max(1, ...xs.map((x) => x[1]));
  const Bars = ({ title, xs }: { title: string; xs: [string, number][] }) => (
    <Panel><PanelHead title={title} />
      <div className="space-y-2 p-4">
        {xs.length === 0 && <p className="text-sm text-ink-soft">No data.</p>}
        {xs.map(([k, v]) => (
          <div key={k} className="flex items-center gap-2 text-sm"><span className="w-28 shrink-0 truncate">{humanize(k)}</span>
            <div className="h-4 flex-1 border border-ink bg-well"><div className="h-full bg-olive" style={{ width: `${(v / max(xs)) * 100}%` }} /></div><span className="w-6 text-right font-semibold">{v}</span></div>
        ))}
      </div></Panel>
  );
  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Bars title="Dockets by case type" xs={byType} />
      <Bars title="Dockets by board column" xs={COLS.map((c) => [c.title, byCol[c.id].length] as [string, number])} />
      <Bars title="Hearings by status" xs={hearingStatus} />
    </div>
  );
}

function CauseListView({ day, setDay, judge }: { day: string; setDay: (d: string) => void; judge: string }) {
  const api = useCourtApi();
  const cl = useAsync((s) => api.causeList(day, s), [api, day]);
  const items = (cl.data?.items ?? []).filter((i) => !judge || i.judge === judge);
  return (
    <Panel>
      <PanelHead title="Daily cause list" right={<TextInput type="date" aria-label="Day" value={day} onChange={(e) => setDay(e.target.value)} className="!w-auto" />} />
      <div className="p-3">
        {cl.loading && <Skeleton />}
        {cl.error && <ApiErrorView error={cl.error} onRetry={cl.reload} />}
        {cl.data?.holiday && <Tag tone="warn">Court holiday: {cl.data.holiday}</Tag>}
        {cl.data && items.length === 0 && <EmptyBlock title="Nothing listed" text="No hearings on this day for the selected judge." />}
        {items.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="label-sm border-b border-ink text-ink-soft"><tr><th className="py-1.5">#</th><th>Time</th><th>Case</th><th>Judge / Hall</th><th>Purpose</th><th>Advocates</th><th>Status</th></tr></thead>
              <tbody>{items.map((i) => (
                <tr key={i.item_no} className="border-b border-line align-top"><td className="py-1.5">{i.item_no}</td><td>{fmtTime(i.starts_at)}</td>
                  <td><span className="font-semibold">{i.case_number}</span><br /><span className="text-xs text-ink-soft">{i.title}</span></td>
                  <td>{i.judge}<br /><span className="text-xs text-ink-soft">{i.courtroom}</span></td><td>{i.purpose ?? "—"}</td><td>{i.advocates.join(", ") || "—"}</td><td><Tag>{humanize(i.status)}</Tag></td></tr>))}</tbody>
            </table>
          </div>
        )}
      </div>
    </Panel>
  );
}

function CaseDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const api = useCourtApi(); const { user } = useAuth(); const role = (user?.roles[0] ?? "public") as import("../../lib/court/types").Role;
  const c = useAsync((s) => api.getCase(id, s), [api, id]);
  return (
    <Drawer title={c.data ? `${c.data.case_number} — case detail` : "Case detail"} onClose={onClose}>
      {c.loading && <Skeleton lines={6} />}
      {c.error && <ApiErrorView error={c.error} onRetry={c.reload} neutral404="No such case exists, or you may not have permission to view it." />}
      {c.data && (
        <div className="space-y-4">
          <h3 className="text-lg font-semibold">{c.data.title}</h3>
          <dl><KV k="Type" v={c.data.case_type} /><KV k="Status" v={<Tag tone="olive">{c.data.status}</Tag>} /><KV k="Court" v={c.data.court_id} /><KV k="Jurisdiction" v={c.data.jurisdiction} />
            <KV k="Filed" v={fmtDateTime(c.data.filed_at)} /><KV k="Filed by" v={c.data.filed_by} /><KV k="Cause of action" v={fmtDate(c.data.cause_of_action_date)} /></dl>
          <section><h4 className="label-sm mb-1 text-ink-soft">Parties</h4>
            <ul className="space-y-1.5">{c.data.parties.map((p, i) => (
              <li key={i} className="border border-ink bg-well p-2 text-sm"><span className="font-semibold">{p.name}</span> <Tag>{p.side}</Tag> {p.in_custody ? <Tag tone="bad">In custody</Tag> : null}
                <p className="text-xs text-ink-soft">Advocate: {p.advocate ?? "—"} · {p.email ?? p.phone ?? "no contact on record"}</p></li>))}</ul></section>
          <section><h4 className="label-sm mb-1 text-ink-soft">Hearings</h4>
            {c.data.hearings.length === 0 ? <EmptyBlock title="No hearings" /> : <ul className="space-y-1.5">{c.data.hearings.map((h) => (
              <li key={h.id} className="border border-ink bg-card p-2 text-sm"><Tag tone={h.status === "adjourned" ? "warn" : "ok"}>{humanize(h.status)}</Tag> {fmtDateTime(h.starts_at)} – {fmtTime(h.ends_at)}<p className="text-xs text-ink-soft">{h.judge_name} · {h.courtroom_name}{h.purpose ? ` · ${h.purpose}` : ""}</p></li>))}</ul>}</section>
          <div className="flex flex-wrap gap-2">
            {can.schedule(role) && <Link to={`/schedule?case=${encodeURIComponent(c.data.id)}`} className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-ink px-3.5 py-1.5 text-[13px] font-semibold text-olive-soft"><CalendarClock className="h-4 w-4" />Schedule hearing</Link>}
            <Link to={`/documents?case=${encodeURIComponent(c.data.case_number)}`} className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-card px-3.5 py-1.5 text-[13px] font-semibold"><FolderOpen className="h-4 w-4" />Documents</Link>
          </div>
        </div>
      )}
    </Drawer>
  );
}
