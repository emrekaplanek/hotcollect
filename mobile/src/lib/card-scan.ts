import { t as _t } from "./locale-core";
import CardOcr, { type Area, type Mode } from "../../modules/card-ocr";
import { isAbort, query, request, type Row } from "./api";
import { type Candidates, type Step, candidatesFromLines, catalogSteps, lastSteps, mergeCandidates, normalizeName } from "./card-text";
import { startOcrDiagnostic } from "./ocr-diagnostics";
import type { Photo } from "./photo";

const LIMIT = 60_000;
/** On a slow phone no new reading starts after this, so what was read can still be compared with the catalog. */
const ENOUGH = 40_000;
type Shot = { area: Area; scale: number; mode?: Mode };
const whole: Shot = { area: [0, 0, 1, 1], scale: 1 };
/** Each step looks harder than the one before; the first one whose text is in the catalog ends the scan. */
const STEPS: Shot[][] = [
  [{ area: [0, 0.58, 1, 1], scale: 1 }],
  [whole],
  // Small names under the car, then light or coloured print on dark cards.
  [{ area: [0.15, 0.6, 0.85, 1], scale: 3 }, { area: [0, 0.55, 1, 1], scale: 3, mode: "light" }],
  // Cards that fill only a part of the photo, and names printed along the right edge.
  [{ area: [0, 0.45, 1, 0.8], scale: 2 }, { area: [0, 0.25, 1, 0.6], scale: 2 }, { area: [0.6, 0, 1, 1], scale: 2, mode: "turned" }],
];
/** Enlarging beyond this adds no detail, only memory. */
const LONGEST = 3600;
const empty = (c: Candidates) => !c.codes.length && !c.models.length;
const stop = (signal: AbortSignal) => {
  if (signal.aborted) throw Object.assign(new Error(_t("m_7f1f6579")), { name: "AbortError" });
};
async function read(photo: Photo, shots: Shot[], signal: AbortSignal) {
  const found: Candidates[] = [];
  for (const { area, scale, mode = "plain" } of shots) {
    const width = photo.width * (area[2] - area[0]), height = photo.height * (area[3] - area[1]);
    const lines = await CardOcr.recognize(photo.data, area, Math.max(1, Math.min(scale, LONGEST / Math.max(width, height))), mode);
    stop(signal);
    const text = candidatesFromLines(lines);
    // The series is printed along the edge too, so only names that match as printed count there.
    found.push(mode === "turned" ? { ...text, codes: [], lines: [], loose: [] } : text);
  }
  return mergeCandidates(...found);
}
/** Sends only short name and code candidates to the catalog; the first search with results wins. */
export async function lookup(steps: Step[], signal: AbortSignal, searched: Set<string>, onSearch: () => void, diagnostic?: ReturnType<typeof startOcrDiagnostic>): Promise<Row[]> {
  for (const { mode, params } of steps) {
    const path = "/catalog?" + query({ ...params, pageSize: 5 });
    if (searched.has(path)) continue;
    searched.add(path);
    onSearch();
    const result = diagnostic ? await diagnostic.query(mode, path, signal) : await request<Row>(path, undefined, undefined, signal);
    if (result.items.length) return result.items.slice(0, 5);
  }
  return [];
}
/** `code` is a product code read on the card, also when the catalog does not know it. */
export type CardResult = { code?: string; found: Row[]; reason: "" | "catalog" | "ocr" | "nomatch" | "notext" };
/** The photo stays on the device during this whole step. */
export async function scanCard(photo: Photo, outer: AbortSignal, onStage: (stage: "ocr" | "catalog") => void): Promise<CardResult> {
  const inner = new AbortController();
  const cancel = () => inner.abort();
  outer.addEventListener("abort", cancel);
  const diagnostic = startOcrDiagnostic("label");
  let outcome = "ocr_error", timedOut = false;
  let hasText = false;
  let code = "";
  let catalogFailed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = async () => {
    const searched = new Set<string>();
    const passes: Candidates[] = [];
    const started = Date.now();
    const search = async (steps: Step[]) => {
      try {
        return await lookup(steps, inner.signal, searched, () => onStage("catalog"), diagnostic);
      } catch (e) {
        if (!isAbort(e)) catalogFailed = true;
        throw e;
      }
    };
    for (const shots of STEPS) {
      stop(inner.signal);
      if (passes.length && Date.now() - started > ENOUGH) break;
      onStage("ocr");
      const text = await read(photo, shots, inner.signal);
      diagnostic.read(text);
      hasText ||= !empty(text) || text.lines.length > 0 || text.loose.some((l) => l.score >= 60);
      passes.push(text);
      code ||= text.codes[0] ?? "";
      const found = await search(catalogSteps(text));
      if (found.length) return found;
    }
    return search(lastSteps(passes));
  };
  try {
    const found = await Promise.race([work(), new Promise<never>((_, reject) => (timer = setTimeout(() => { timedOut = true; reject(new Error(_t("m_943303bd"))); }, LIMIT)))]);
    outcome = found.length ? "matched" : hasText ? "nomatch" : "notext";
    return { code, found, reason: found.length ? "" : hasText ? "nomatch" : "notext" };
  } catch {
    outcome = timedOut ? "timeout" : catalogFailed ? "catalog_error" : "ocr_error";
    return { code, found: [], reason: catalogFailed ? "catalog" : "ocr" };
  } finally {
    diagnostic.finish(outer.aborted ? "cancelled" : outcome);
    clearTimeout(timer);
    inner.abort();
    outer.removeEventListener("abort", cancel);
  }
}
/** A car without its card carries little text: only equal codes and equal names count, as in client/src/ocr/loose.js. */
export const looseSteps = (text: Candidates) =>
  catalogSteps(text).filter(({ mode, params }) => mode === "sku" || (mode === "model" && (String(params.ocrModel).trim().includes(" ") || normalizeName(String(params.ocrModel)).length >= 6)));
const LOOSE: Shot[] = [whole, { area: [0, 0, 1, 1], scale: 2 }];
/** Raised and light print; slower, so it is used only when no AI scan can follow. */
const LOOSE_MORE: Shot[] = [{ area: [0, 0, 1, 1], scale: 2, mode: "light" }, { area: [0.2, 0.2, 0.8, 0.8], scale: 3 }];
/** Reads the text on an uncarded car on this device. No photo leaves the phone here. */
export async function scanLoose(photos: Photo[], thorough: boolean, outer: AbortSignal): Promise<Row[]> {
  const inner = new AbortController();
  const cancel = () => inner.abort();
  outer.addEventListener("abort", cancel);
  const diagnostic = startOcrDiagnostic("full", "Loose");
  let outcome = "notext", timedOut = false;
  const work = async () => {
    const searched = new Set<string>();
    for (const shots of thorough ? [LOOSE, LOOSE_MORE] : [LOOSE])
      for (const photo of photos) {
        const text = await read(photo, shots, inner.signal);
        diagnostic.read(text);
        if (!empty(text)) outcome = "nomatch";
        const found = await lookup(looseSteps(text), inner.signal, searched, () => undefined, diagnostic);
        if (found.length) return found;
      }
    return [];
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const found = await Promise.race([work(), new Promise<never>((_, reject) => (timer = setTimeout(() => { timedOut = true; reject(new Error(_t("m_943303bd"))); }, thorough ? LIMIT : LIMIT / 3)))]);
    if (found.length) outcome = "matched";
    return found;
  } catch {
    outcome = timedOut ? "timeout" : "ocr_error";
    return [];
  } finally {
    diagnostic.finish(outer.aborted ? "cancelled" : outcome);
    clearTimeout(timer);
    inner.abort();
    outer.removeEventListener("abort", cancel);
  }
}
export const brightness = (photo: Photo) => CardOcr.brightness(photo.data).catch(() => null);
