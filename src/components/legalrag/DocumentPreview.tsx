import { useEffect, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import * as api from "../../lib/api/legalrag";

/** Modal preview of a stored case document (PDF or image). */
export function DocumentPreview({
  base,
  caseId,
  doc,
  onClose,
}: {
  base: string;
  caseId: string;
  doc: api.CaseDocument;
  onClose: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [type, setType] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setUrl(null);
    setError(null);
    api
      .fetchDocumentFile(base, caseId, doc.id)
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setType(blob.type);
        setUrl(objectUrl);
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [base, caseId, doc.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Preview of ${doc.filename}`}
    >
      <div
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[var(--lr-border)] bg-[var(--lr-bg)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--lr-border)] px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--lr-text)]">{doc.filename}</p>
            <p className="text-[11px] text-[var(--lr-text-faint)]">
              {doc.doc_type} · case {caseId}
            </p>
          </div>
          {url && (
            <a
              href={url}
              download={doc.filename}
              className="flex items-center gap-1.5 rounded-md border border-[var(--lr-border)] px-2.5 py-1 text-xs text-[var(--lr-text-muted)] hover:bg-[var(--lr-bg-subtle)]"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
          )}
          <button
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-md p-1.5 text-[var(--lr-text-muted)] hover:bg-[var(--lr-bg-subtle)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-[var(--lr-bg-subtle)]">
          {error ? (
            <p className="p-6 text-sm text-[var(--lr-danger)]">{error}</p>
          ) : !url ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-[var(--lr-text-muted)]" />
            </div>
          ) : type.startsWith("image/") ? (
            <img src={url} alt={doc.filename} className="mx-auto max-w-full" />
          ) : (
            <iframe src={url} title={doc.filename} className="h-full w-full border-0" />
          )}
        </div>
      </div>
    </div>
  );
}
