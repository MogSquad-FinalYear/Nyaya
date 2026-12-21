import { jsonInit, request, requestBlob } from "../http";
import type {
  AdvocateUser, Availability, AuditEntry, CallLogRow, CaseDetail, CaseRow, CaseTypesResponse, CauseList, Connector, CourtHealth,
  DocText, DocumentDetail, DocumentSummary, FeeResult, FilingInput, FilingResult, HearingDetail, IntegrityReport,
  InvokeResult, Objection, Reminder, Resources, ScheduleResult, SearchHit, VersionOut, AttestationOut,
} from "./types";

export function makeCourtApi(base: string) {
  const get = <T,>(path: string, signal?: AbortSignal) => request<T>(base, path, { credentials: "include", signal });
  const post = <T,>(path: string, body: unknown, extra?: Record<string, string>, signal?: AbortSignal) =>
    request<T>(base, path, jsonInit(body, {
      headers: { "Content-Type": "application/json", ...extra },
      credentials: "include",
      signal,
    }));
  const form = <T,>(path: string, fd: FormData, signal?: AbortSignal) =>
    request<T>(base, path, { method: "POST", body: fd, credentials: "include", signal });
  const qs = (o: Record<string, string | number | boolean | undefined | null>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
    const s = u.toString();
    return s ? `?${s}` : "";
  };
  return {
    base,
    // health is the only unauthenticated-style call, headers harmless
    health: (signal?: AbortSignal) => get<CourtHealth>("/health", signal),
    // filing
    caseTypes: (s?: AbortSignal) => get<CaseTypesResponse>("/api/filing/case-types", s),
    advocates: (s?: AbortSignal) => get<{ users: AdvocateUser[] }>("/api/users?role=advocate", s),
    calcFee: (b: { case_type: string; claim_value: number | null; filing_date: string; exemptions: string[] }) =>
      post<FeeResult>("/api/filing/fees/calculate", b),
    validate: (b: FilingInput) => post<{ clean: boolean; objections: Objection[] }>("/api/filing/validate", b),
    submit: (b: FilingInput) => post<FilingResult>("/api/filing", b),
    listCases: (limit = 100, s?: AbortSignal) => get<{ cases: CaseRow[] }>(`/api/filing${qs({ limit })}`, s),
    getCase: (id: string, s?: AbortSignal) => get<CaseDetail>(`/api/filing/cases/${encodeURIComponent(id)}`, s),
    // documents
    listDocuments: (f: { case_number?: string; doc_type?: string; limit?: number } = {}, s?: AbortSignal) =>
      get<DocumentSummary[]>(`/api/documents${qs(f)}`, s),
    searchDocuments: (q: string, s?: AbortSignal) => get<SearchHit[]>(`/api/documents/search${qs({ q })}`, s),
    getDocument: (id: string, s?: AbortSignal) => get<DocumentDetail>(`/api/documents/${id}`, s),
    uploadDocument: (fd: FormData) => form<DocumentDetail>("/api/documents", fd),
    addVersion: (id: string, fd: FormData) => form<DocumentDetail>(`/api/documents/${id}/versions`, fd),
    docText: (id: string, version?: number, s?: AbortSignal) => get<DocText>(`/api/documents/${id}/text${qs({ version })}`, s),
    docContent: (id: string, version?: number) =>
      requestBlob(base, `/api/documents/${id}/content${qs({ version })}`, { credentials: "include" }),
    reextract: (id: string, n: number) => post<VersionOut>(`/api/documents/${id}/versions/${n}/reextract`, {}),
    sign: (id: string, n: number, reason: string) => {
      const fd = new FormData(); fd.set("reason", reason);
      return form<AttestationOut>(`/api/documents/${id}/versions/${n}/sign`, fd);
    },
    seal: (id: string, n: number, reason: string) => {
      const fd = new FormData(); fd.set("reason", reason);
      return form<AttestationOut>(`/api/documents/${id}/versions/${n}/seal`, fd);
    },
    integrity: (id: string) => get<IntegrityReport>(`/api/documents/${id}/integrity`),
    audit: (id: string, s?: AbortSignal) => get<{ document_id: string; entries: AuditEntry[] }>(`/api/documents/${id}/audit`, s),
    // scheduling
    resources: (s?: AbortSignal) => get<Resources>("/api/scheduling/resources", s),
    availability: (q: { case_id: string; judge_id: string; courtroom_id: string; day: string; duration_minutes?: number; requires_video?: boolean }, s?: AbortSignal) =>
      get<Availability>(`/api/scheduling/availability${qs(q)}`, s),
    scheduleHearing: (b: Record<string, unknown>) => post<ScheduleResult>("/api/scheduling/hearings", b),
    getHearing: (id: string, s?: AbortSignal) => get<HearingDetail>(`/api/scheduling/hearings/${id}`, s),
    adjourn: (id: string, reason: string) => post<{ hearing_id: string; status: string; reason: string | null }>(`/api/scheduling/hearings/${id}/adjourn`, { reason }),
    causeList: (day: string, s?: AbortSignal) => get<CauseList>(`/api/scheduling/cause-list${qs({ day })}`, s),
    queueReminders: (hearing_id: string, days_before?: number) =>
      post<{ hearing_id: string; queued: Reminder[]; note: string }>("/api/scheduling/reminders", { hearing_id, days_before }),
    dueReminders: (s?: AbortSignal) => get<{ cutoff: string; count: number; reminders: (Reminder & { case_number?: string; hearing_at?: string })[] }>("/api/scheduling/reminders/due", s),
    // integrations
    connectors: (s?: AbortSignal) => get<{ implementation_note: string; connectors: Connector[] }>("/api/integrations", s),
    invoke: (id: string, operation: string, payload: Record<string, unknown>, idempotencyKey?: string, failInjection?: boolean) =>
      post<InvokeResult>(`/api/integrations/${id}/invoke`, { operation, payload, ...(failInjection ? { _fail_injection: true } : {}) },
        idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined),
    callLog: (connector_id?: string, limit = 50, s?: AbortSignal) =>
      get<{ calls: CallLogRow[]; note: string }>(`/api/integrations/calls${qs({ connector_id, limit })}`, s),
  };
}
export type CourtApi = ReturnType<typeof makeCourtApi>;
