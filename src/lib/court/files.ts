/** Client-side pre-checks mirroring the court API (ALLOWED_SUFFIXES, MAX_UPLOAD_MB=50). The server remains authoritative;
 * filenames and MIME types supplied by the browser are not trusted for anything but this early feedback. */
export const ALLOWED_EXT = [".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp", ".docx"];
export const MAX_MB = 50;
export function validateCourtFile(f: File): string | null {
  const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
  if (!ALLOWED_EXT.includes(ext)) return `Unsupported file type "${ext || "none"}". Allowed: ${ALLOWED_EXT.join(" ")}`;
  if (f.size > MAX_MB * 1024 * 1024) return `File is larger than ${MAX_MB} MB.`;
  if (f.size === 0) return "File is empty.";
  return null;
}
export const humanSize = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
