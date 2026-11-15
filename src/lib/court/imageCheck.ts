import { useEffect, useState } from "react";
import { detectImages, fetchDetectionHistory, fetchDetections, type DetectionResult } from "../api/cernpix";
import { useSettings } from "../settings";

/** Evidence images are screened automatically by the AI-imagery detector (CernPix);
 * results are keyed by document + version so they can be shown wherever the document appears. */
export const checkFolder = (docId: string, versionNo: number) => `doc-${docId}-v${versionNo}`;
export const isImage = (mediaType?: string | null, filename?: string) =>
  !!mediaType?.startsWith("image/") || /\.(png|jpe?g|bmp|webp|tiff?)$/i.test(filename ?? "");

const inflight = new Map<string, Promise<DetectionResult | undefined>>();

export function screenImage(base: string, folder: string, file: File): Promise<DetectionResult | undefined> {
  const hit = inflight.get(folder);
  if (hit) return hit;
  const p = (async () => {
    const existing = await fetchDetections(base, folder).catch(() => []);
    if (existing[0]) return existing[0];
    return (await detectImages(base, [file], folder))[0];
  })().finally(() => setTimeout(() => inflight.delete(folder), 5000));
  inflight.set(folder, p);
  return p;
}

/** Fire-and-forget at upload time. Failures are silent; the document view retries. */
export function screenInBackground(base: string, docId: string, versionNo: number, file: File) {
  if (isImage(file.type, file.name)) screenImage(base, checkFolder(docId, versionNo), file).catch(() => undefined);
}

/** folder -> result for every screened document (used for flags in lists). */
export function useImageFlags(reloadKey?: unknown) {
  const { settings } = useSettings();
  const [map, setMap] = useState<Map<string, DetectionResult>>(new Map());
  useEffect(() => {
    let live = true;
    fetchDetectionHistory(settings.cernpix).then((rows) => {
      if (!live) return;
      const m = new Map<string, DetectionResult>();
      for (const r of rows) if (r.folder && !m.has(r.folder)) m.set(r.folder, r);
      setMap(m);
    }, () => undefined);
    return () => { live = false; };
  }, [settings.cernpix, reloadKey]);
  return map;
}
