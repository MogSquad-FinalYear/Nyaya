// Types mirror the Court-system API (app/routers/*, app/models.py) as verified against the running server.
export type Role = "judge" | "registrar" | "clerk" | "advocate" | "litigant" | "police_officer" | "prison_officer" | "public";
export const ROLES: Role[] = ["judge", "registrar", "clerk", "advocate", "litigant", "police_officer", "prison_officer", "public"];
export type Classification = "public" | "restricted" | "sealed";

export interface Principal { userId: string; role: Role; jurisdiction: string }

export interface CourtHealth {
  status: string;
  features: Record<string, string>;
  document_extraction_configured: boolean;
}

// ---- Filing
export interface CaseTypeInfo { case_type: string; required_documents: string[]; limitation_days: number | null; next_number: string }
export interface CaseTypesResponse { case_types: CaseTypeInfo[]; exemptions: Record<string, string> }
export interface FeeLine { label: string; amount: number }
export interface FeeSlab { slab: string; rate: number; portion: number; amount: number }
export interface FeeResult {
  case_type: string; filing_date: string; schedule_effective_from: string; currency: string;
  subtotal: number; waived: number; total: number; lines: FeeLine[]; ad_valorem_slabs: FeeSlab[]; disclaimer: string;
}
export interface Objection { code: string; message: string; remedy: string }
export interface AdvocateUser { id: string; display_name: string; bar_council_id: string }
export interface PartyInput {
  side: "petitioner" | "respondent";
  name: string;
  advocate?: string;
  advocate_bar_council_id?: string;
  email?: string;
  phone?: string;
  in_custody?: boolean;
}
export interface FilingInput {
  case_type: string; title: string; jurisdiction: string; claim_value: number | null;
  cause_of_action_date: string; filing_date: string; exemptions: string[];
  parties: PartyInput[]; documents: { document_id: string; role: string }[];
}
export interface Confirmation { party: string; destination: string | null; channel: "email" | "sms" | null; status: "queued" | "served_through_prison" | "no_contact_on_record" | string }
export interface FilingResult {
  filing_id: string; status: "accepted" | "rejected"; case_id: string | null; case_number: string | null;
  objections: Objection[]; fee: FeeResult | null; confirmations: Confirmation[]; note: string | null;
}
export interface CaseRow {
  id: string; case_number: string; case_type: string; court_id: string; jurisdiction: string; title: string;
  status: string; filed_at: string; filed_by: string; cause_of_action_date: string | null;
}
export interface PartyRow { side: string; name: string; advocate: string | null; email: string | null; phone: string | null; in_custody: number }
export interface CaseHearing { id: string; starts_at: string; ends_at: string; status: string; purpose: string | null; judge_name: string; courtroom_name: string }
export interface CaseDetail extends CaseRow { parties: PartyRow[]; hearings: CaseHearing[] }

// ---- Documents
export interface AttestationOut {
  id: string; version_id: string; kind: "signature" | "seal"; actor_id: string; actor_role: string;
  court_id: string | null; seal_number: string | null; content_hash: string; signature: string; created_at: string; reason: string | null;
  signature_valid: boolean; covers_current_content: boolean; blob_verified: boolean | null; valid: boolean;
}
export type ExtractionStatus = "pending" | "extracted" | "skipped" | "failed";
export interface VersionOut {
  version_id: string; version_no: number; filename: string; media_type: string | null; size_bytes: number;
  content_hash: string; uploaded_at: string; uploaded_by: string; note: string | null;
  extraction_status: ExtractionStatus; page_count: number | null; element_count: number | null;
  fields: Record<string, unknown> | null; extraction_error: string | null; attestations: AttestationOut[];
}
export interface DocumentSummary {
  document_id: string; title: string; case_number: string | null; doc_type: string; jurisdiction: string;
  classification: Classification; created_at: string; created_by: string; version_count: number; last_updated: string | null;
}
export interface DocumentDetail {
  document_id: string; title: string; case_number: string | null; doc_type: string; jurisdiction: string;
  classification: Classification; created_at: string; created_by: string; versions: VersionOut[];
}
export interface SearchHit {
  version_id: string; document_id: string; title: string; case_number: string | null; doc_type: string; jurisdiction: string;
  classification: Classification; version_no: number; uploaded_at: string; excerpt: string; rank: number;
}
export interface DocText { document_id: string; version_no: number; extraction_status: ExtractionStatus; markdown: string | null; fields: Record<string, unknown> | null; extraction_error: string | null }
export interface IntegrityVersion {
  version_no: number; content_hash: string; blob_present: boolean; bytes_match_hash: boolean;
  attestations: { kind: string; actor_id: string; seal_number: string | null; valid: boolean; signature_valid: boolean; covers_current_content: boolean; blob_verified: boolean | null }[];
}
export interface IntegrityReport { document_id: string; intact: boolean; versions: IntegrityVersion[] }
export interface AuditEntry { at: string; actor_id: string; actor_role: string; jurisdiction: string; action: string; allowed: number | boolean; detail: string | null }

// ---- Scheduling
export interface Judge { id: string; name: string; court_id: string; sitting_start: string; sitting_end: string; active: number }
export interface Courtroom { id: string; name: string; court_id: string; capacity: number; video_link: number; active: number }
export interface Holiday { court_id: string; day: string; reason: string | null }
export interface Resources { judges: Judge[]; courtrooms: Courtroom[]; holidays: Holiday[] }
export interface Slot { starts_at: string; ends_at: string; free: boolean; blocked_by: string[] | null }
export interface Availability { day: string; judge_id: string; courtroom_id: string; duration_minutes: number; free_count: number; total_slots: number; slots: Slot[] }
export interface Conflict { kind: string; detail: string }
export interface ScheduleResult { hearing_id: string; case_number: string; starts_at: string; ends_at: string; requires_video: boolean; reminders: unknown[] }
export interface Reminder { channel: string; destination: string; scheduled_for: string; status: string; last_error?: string | null }
export interface HearingDetail {
  id: string; case_id: string; judge_id: string; courtroom_id: string; starts_at: string; ends_at: string; purpose: string | null;
  status: string; requires_video: number; case_number: string; title: string; jurisdiction: string; judge_name: string; courtroom_name: string; capacity: number;
  reminders: Reminder[];
}
export interface CauseListItem { item_no: number; case_number: string; title: string; status: string; starts_at: string; judge: string; courtroom: string; purpose: string | null; advocates: string[] }
export interface CauseList { court_id: string; day: string; holiday: string | null; item_count: number; items: CauseListItem[] }

// ---- Integrations
export interface Connector { connector_id: string; name: string; operations: string[]; implementation: string; circuit: "closed" | "open" | string; consecutive_fails: number; allowed_roles: string[] }
export interface InvokeResult { connector_id: string; operation: string; idempotency_key: string | null; replayed: boolean; attempts?: number; duration_ms?: number; result: Record<string, unknown> }
export interface CallLogRow { idempotency_key: string | null; connector_id: string; operation: string; status: string; attempts: number; called_at: string; called_by: string; duration_ms: number | null; request_json: string | null }
