import { useEffect, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import type { MyCase, MyCaseDocument } from "../../lib/api/legalrag";
import { useCourtApi } from "../../lib/court/useCourt";

type Kind = "pdf" | "image" | "other";

function kindOf(mediaType: string, filename: string): Kind {
  const name = filename.toLowerCase();
  // Browsers can't render TIFF or Word files inline — offer a download instead.
  if (mediaType === "image/tiff" || /\.tiff?$/.test(name) || /\.docx$/.test(name)) return "other";
  if (mediaType === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (mediaType.startsWith("image/") || /\.(png|jpe?g|bmp|webp)$/.test(name)) return "image";
  return "other";
}

/**
 * Modal preview of a case document. The file comes straight from Court-system
 * (GET /api/documents/{id}/content), which checks the user may read it and
 * records the view in its audit log.
 */
export function DocumentPreview({
  caseInfo,
  doc,
  onClose,
}: {
  caseInfo: MyCase;
  doc: MyCaseDocument;
  onClose: () => void;
}) {
  const court = useCourtApi();
  const [url, setUrl] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>("other");
  const [filename, setFilename] = useState(doc.title);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    setUrl(null);
    setError(null);
    setFilename(doc.title);
    (async () => {
      try {
        const [blob, detail] = await Promise.all([
          court.docContent(doc.document_id, doc.version_no),
          // Only for the original filename (download name, file type); optional.
          court.getDocument(doc.document_id).catch(() => null),
        ]);
        if (cancelled) return;
        const version = detail?.versions.find((v) => v.version_no === doc.version_no);
        const name = version?.filename || doc.title;
        objectUrl = URL.createObjectURL(blob);
        setFilename(name);
        setKind(kindOf(blob.type || version?.media_type || "", name));
        setUrl(objectUrl);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [court, doc.document_id, doc.version_no, doc.title]);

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
      aria-label={`Preview of ${doc.title}`}
    >
      <div
        className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[var(--lr-border)] bg-[var(--lr-bg)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--lr-border)] px-4 py-2.5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--lr-text)]">{doc.title}</p>
            <p className="truncate text-[11px] text-[var(--lr-text-faint)]">
              {doc.doc_type} · v{doc.version_no} · {caseInfo.case_number}
            </p>
          </div>
          {url && (
            <a
              href={url}
              download={filename}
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
          ) : kind === "image" ? (
            <img src={url} alt={doc.title} className="mx-auto max-w-full" />
          ) : kind === "pdf" ? (
            <iframe src={url} title={doc.title} className="h-full w-full border-0" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
              <p className="text-sm text-[var(--lr-text-muted)]">
                This file type can't be shown in the browser.
              </p>
              <a
                href={url}
                download={filename}
                className="flex items-center gap-1.5 rounded-md bg-[var(--lr-brand)] px-3 py-1.5 text-xs font-medium text-[var(--lr-brand-contrast)]"
              >
                <Download className="h-3.5 w-3.5" />
                Download {filename}
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
