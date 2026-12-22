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

/** Video formats both VideoRAG (/execute) and the court API (POST /api/documents/videos) accept.
 * Videos are not stored as court documents: they go to VideoRAG, which registers them with the court. */
export const VIDEO_EXT = [".mp4", ".mov", ".mkv", ".avi", ".webm", ".wmv"];
export const VIDEO_MAX_MB = 2048;
const extOf = (f: File) => (f.name.includes(".") ? f.name.slice(f.name.lastIndexOf(".")).toLowerCase() : "");
export const isVideoFile = (f: File) => VIDEO_EXT.includes(extOf(f)) || (f.type.startsWith("video/") && extOf(f) !== "");
export function validateVideoFile(f: File): string | null {
  if (!VIDEO_EXT.includes(extOf(f))) return `Unsupported video type "${extOf(f) || "none"}". Allowed: ${VIDEO_EXT.join(" ")}`;
  if (f.size > VIDEO_MAX_MB * 1024 * 1024) return `Video is larger than ${VIDEO_MAX_MB / 1024} GB.`;
  if (f.size === 0) return "File is empty.";
  return null;
}
/** Case numbers become folders on the video server ("OS 12/2026" -> OS 12/2026/). Mirrors VideoRAG's check. */
export function validateVideoCaseNumber(c: string): string | null {
  if (!c) return "Case number is required for videos, so the video is filed under its case in Video evidence.";
  if (c.length > 100 || !c.split("/").every((p) => /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/.test(p) && p === p.trim()))
    return "Case number may use letters, numbers, spaces, . _ - and / (e.g. OS 12/2026); each part must start with a letter or number.";
  return null;
}
