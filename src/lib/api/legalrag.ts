import { jsonInit, request } from "../http";
import type { Conversation } from "../legalragHistory";

export type HealthStatus = "loading" | "ready" | "error";

export interface Health {
  status: HealthStatus;
  detail: string;
}

export interface Citation {
  section_id: string;
  act_name: string;
  category: string;
  content: string;
  validity: string;
  warning: string;
}

export interface QueryResponse {
  query: string;
  answer: string;
  intent: string;
  confidence: string;
  citations: Citation[];
  warnings: string[];
  irac_summary: Record<string, number>;
  retrieved_section_ids: string[];
  case_id: string | null;
  elapsed_ms: number;
}

/** How far Legal RAG has got with indexing a document's latest version. */
export type IndexStatus = "indexed" | "queued" | "indexing" | "failed" | "not_indexed";

/** A Court-system document filed against the case on the Documents page. */
export interface MyCaseDocument {
  document_id: string;
  title: string;
  doc_type: string;
  classification: string;
  /** Latest version number — what the preview opens. */
  version_no: number;
  created_at: string;
  last_updated: string | null;
  index_status: IndexStatus;
  index_error: string | null;
}

export type CaseRelation =
  | "registrar"
  | "jurisdiction"
  | "assigned_judge"
  | "filed"
  | "advocate"
  | "in_custody";

/** A Court-system case the logged-in user is connected to. */
export interface MyCase {
  /** Court-system case id — also what /api/query takes as case_id. */
  case_id: string;
  case_number: string;
  title: string;
  case_type: string;
  status: string;
  filed_at: string;
  relation: CaseRelation;
  documents: MyCaseDocument[];
}

export function getHealth(base: string): Promise<Health> {
  return request(base, "/api/health");
}

export function postQuery(
  base: string,
  query: string,
  caseId: string | null,
): Promise<QueryResponse> {
  return request(base, "/api/query", jsonInit({ query, case_id: caseId }));
}

/** The logged-in user's cases and their documents (from Court-system, via the backend). */
export function listMyCases(base: string): Promise<MyCase[]> {
  return request(base, "/api/my/cases");
}

export function listConversations(base: string): Promise<Conversation[]> {
  return request(base, "/api/conversations");
}

export function saveConversation(base: string, conv: Conversation): Promise<unknown> {
  const { id, ...body } = conv;
  return request(base, `/api/conversations/${encodeURIComponent(id)}`, jsonInit(body, { method: "PUT" }));
}

export function deleteConversation(base: string, id: string): Promise<void> {
  return request(base, `/api/conversations/${encodeURIComponent(id)}`, { method: "DELETE" });
}
