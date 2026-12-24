import CardOcr from "../../modules/card-ocr";
import { isAbort, query, request, type Row } from "./api";
import { type Candidates, candidatesFromLines, mergeCandidates } from "./card-text";
import type { Photo } from "./photo";

const LIMIT = 60_000;
/** Overlapping bands of the photo (fractions of the height), most likely name area first. */
const BANDS = [[0.45, 0.8], [0.6, 0.95], [0.25, 0.6]] as const;
const empty = (c: Candidates) => !c.codes.length && !c.models.length;
const stop = (signal: AbortSignal) => {
  if (signal.aborted) throw Object.assign(new Error("OCR durduruldu."), { name: "AbortError" });
};
/** Reads the label area or the whole photo; small text is read once more from enlarged bands. */
async function read(photo: Photo, full: boolean, memory: { bands: boolean }, signal: AbortSignal) {
  const first = candidatesFromLines(await CardOcr.recognize(photo.data, full ? 0 : 0.58, 1, 1));
  stop(signal);
  if (memory.bands || (!full && !empty(first))) return first;
  memory.bands = true;
  const extra: Candidates[] = [];
  for (const [top, bottom] of BANDS) {
    extra.push(candidatesFromLines(await CardOcr.recognize(photo.data, top, bottom, 2)));
    stop(signal);
    if (!empty(extra[extra.length - 1])) break;
  }
  return mergeCandidates(...extra, first);
}
/** Sends only the short name and code candidates to the catalog, exact matches first. */
export async function lookup(c: Candidates, signal: AbortSignal, searched: Set<string>, onSearch: () => void): Promise<Row[]> {
  const prefixes = c.models.filter((m) => m.toLowerCase().replace(/[^a-z0-9]/g, "").length >= 6);
  const steps = [
    ...c.codes.map((ocrSku) => ({ ocrSku })),
    ...c.models.map((ocrModel) => ({ ocrModel })),
    ...prefixes.map((ocrModel) => ({ ocrModel, ocrPrefix: true })),
    // Longer lines carry more of the name, so they go first.
    ...[...c.lines].sort((a, b) => b.text.length - a.text.length).map((l) => ({ ocrFuzzy: l.text, ocrAnchor: l.anchor })),
  ];
  for (const step of steps) {
    const key = query(step);
    if (searched.has(key)) continue;
    searched.add(key);
    onSearch();
    const result = await request<Row>("/catalog?" + query({ ...step, pageSize: 5 }), undefined, undefined, signal);
    if (result.items.length) return result.items.slice(0, 5);
  }
  return [];
}
export type CardResult = { found: Row[]; reason: "" | "catalog" | "ocr" | "nomatch" | "notext" };
/** The photo stays on the device during this whole step. */
export async function scanCard(photo: Photo, region: "label" | "full", outer: AbortSignal, onStage: (stage: "ocr" | "catalog") => void): Promise<CardResult> {
  const inner = new AbortController();
  const cancel = () => inner.abort();
  outer.addEventListener("abort", cancel);
  let hasText = false;
  let catalogFailed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    const searched = new Set<string>();
    const memory = { bands: false };
    for (const full of region === "full" ? [true] : [false, true]) {
      stop(inner.signal);
      onStage("ocr");
      const text = await read(photo, full, memory, inner.signal);
      hasText ||= !empty(text);
      try {
        const found = await lookup(text, inner.signal, searched, () => onStage("catalog"));
        if (found.length) return found;
      } catch (e) {
        if (!isAbort(e)) catalogFailed = true;
        throw e;
      }
    }
    return [];
  };
  try {
    const found = await Promise.race([work(), new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("OCR zaman aşımı")), LIMIT)))]);
    return { found, reason: found.length ? "" : hasText ? "nomatch" : "notext" };
  } catch {
    return { found: [], reason: catalogFailed ? "catalog" : "ocr" };
  } finally {
    clearTimeout(timer);
    inner.abort();
    outer.removeEventListener("abort", cancel);
  }
}
export const brightness = (photo: Photo) => CardOcr.brightness(photo.data).catch(() => null);
