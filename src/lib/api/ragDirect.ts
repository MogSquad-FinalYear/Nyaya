/**
 * TRIAL: the Documents page sends Legal RAG files straight from the browser to
 * the Legal RAG backend (VITE_LEGALRAG_URL / the app's Legal RAG setting),
 * using the backend's existing upload route:
 *
 *   POST {legalrag}/api/cases/{case_id}/upload   (multipart "file")
 *
 * The backend saves the file on its own machine
 * (backend/data/documents/<case_id>/<doc_id><ext>) and indexes it at once.
 *
 * Off unless VITE_RAG_DIRECT_UPLOAD=true. Court-system still receives every
 * upload as before (it keeps the document record, versions and previews).
 * Every non-video file with the case number of a known case is sent; the case
 * is stored under its Court-system case id. Videos are left as they were.
 */
import type { DocumentDetail } from "../court/types";

/** Formats the Legal RAG pipeline reads (the backend's ALLOWED_SUFFIXES). */
export const RAG_FORMATS = [".pdf", ".jpg", ".jpeg", ".png", ".tif", ".tiff", ".bmp"];

/** Video formats (Court-system's VIDEO_SUFFIXES) — never sent to Legal RAG. */
export const VIDEO_FORMATS = [".3gp", ".avi", ".m4v", ".mkv", ".mov", ".mp4", ".mpeg", ".mpg", ".webm", ".wmv"];

const suffixOf = (name: string) => {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
};

export function isVideo(file: File): boolean {
  return VIDEO_FORMATS.includes(suffixOf(file.name)) || file.type.startsWith("video/");
}

export const RAG_DIRECT_ENABLED = import.meta.env.VITE_RAG_DIRECT_UPLOAD === "true";

export function isRagFormat(filename: string): boolean {
  return RAG_FORMATS.includes(suffixOf(filename));
}

/** Whether this file should also be sent to the Legal RAG backend: anything but a video. */
export function shouldSendDirect(file: File): boolean {
  return RAG_DIRECT_ENABLED && !isVideo(file);
}

export interface RagUploadResult {
  case_id: string;
  document_id: string;
  doc_type: string;
  chunks_indexed: number;
  warnings: string[];
}

/** Upload the file to the Legal RAG backend under `caseId`; it is stored and indexed there. */
export async function sendToLegalRag(base: string, caseId: string, file: File): Promise<RagUploadResult> {
  const form = new FormData();
  form.append("file", file, file.name);
  const res = await fetch(
    `${base.replace(/\/+$/, "")}/api/cases/${encodeURIComponent(caseId)}/upload`,
    { method: "POST", body: form },
  );
  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = typeof body?.detail === "string" ? body.detail : body?.detail?.status ?? "";
    } catch { /* not JSON */ }
    throw new Error(`Legal RAG backend ${res.status}${detail ? `: ${detail}` : ""}`);
  }
  return res.json();
}

type CaseRef = { id: string; case_number: string; title: string };

/**
 * Wraps a Documents-page upload: runs the normal Court-system upload, then —
 * for a RAG format with a case number — sends the same file from the browser
 * to the Legal RAG backend. A failure on that second step never fails the
 * upload itself; it comes back as `ragNote`.
 */
export async function uploadWithRagDirect(
  base: string,
  file: File,
  upload: () => Promise<DocumentDetail>,
  findCase: (caseNumber: string) => Promise<CaseRef | undefined>,
): Promise<{ doc: DocumentDetail; ragNote?: string }> {
  const doc = await upload();
  if (!shouldSendDirect(file) || !doc.case_number) return { doc };

  try {
    const kase = await findCase(doc.case_number);
    if (!kase) return { doc, ragNote: `Not sent to Legal RAG: case ${doc.case_number} not found.` };
    const r = await sendToLegalRag(base, kase.id, file);
    if (!r.chunks_indexed) {
      return { doc, ragNote: `Sent to Legal RAG, but no text was indexed${r.warnings?.length ? `: ${r.warnings.join("; ")}` : "."}` };
    }
    return { doc };
  } catch (e) {
    return { doc, ragNote: `Not sent to Legal RAG: ${(e as Error).message}` };
  }
}
