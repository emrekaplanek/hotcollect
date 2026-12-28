/**
 * Same rules as client/src/ocr/cardText.js: they turn recognised lines into short lookup candidates.
 * Everything stays in memory; only the candidates leave the device.
 */
export type Word = { text: string; confidence: number };
export type Line = { text: string; confidence?: number; words: Word[] };
export type Loose = { text: string; score: number };
export type Step = { mode: "sku" | "model" | "prefix" | "fuzzy" | "loose"; params: Record<string, string | boolean> };
export type Candidates = { codes: string[]; models: string[]; lines: { text: string; anchor: string }[]; loose: Loose[] };

const ignored = /hot\s*wheels|mattel|copyright|©|all rights|made in|manufactur|warning|assortment|mainline|treasure\s*hunt|\d+\s*\/\s*\d+|\bages?\b|\bscale\b|\bcollection\b/i;
// "SILVER SERIES" is packaging, "SLS AMG COUPE BLACK SERIES" is a name.
const seriesLabel = /^\W*(?:\S+\s+){0,3}series\W*$/i;
// Usually a series ("HW SCREEN TIME") but sometimes the car ("HW ARMORED TRUCK"):
// looked up as printed and after every other name, never guessed at.
const hwLabel = /^\W*hw\b/i;
const unusable = (text: string) => ignored.test(text) || seriesLabel.test(text);
const hwLast = (a: string, b: string) => Number(hwLabel.test(a)) - Number(hwLabel.test(b));
export const normalizeName = (value: string) => value.normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g, "");

// "24/SEVEN", "R/T" and "RT/10" are names; "CUSTOM/PERSONNALISE" is a translation
// and "6/10" a series position. A name slash has at most three characters on one side.
export function nameSlash(text = "") {
  const parts = text.split("/").map((p) => p.replace(/[^a-z0-9]/gi, ""));
  return parts.length === 2 && parts.every(Boolean) && parts.some((p) => p.length <= 3) && parts.some((p) => /[a-z]/i.test(p));
}
/** "TRUCK™M" and "TRUCKTM": the sign and what OCR makes of it are not part of the name. */
function withoutMarks(line: Line): Line {
  const clean = (text = "") => text.replace(/[™®]\S*/g, "").replace(/\b([A-Z]{4,})TM\b/g, "$1");
  return { ...line, text: clean(line.text), words: (line.words || []).map((w) => ({ ...w, text: clean(w.text) })).filter((w) => w.text) };
}
/** "Hot Wheels BMW M3 GT2": the brand in front does not make the name unusable. */
function withoutBrand(input: Line): Line {
  const line = withoutMarks(input);
  const words = line.words || [];
  if (words.length < 4 || !/^hot$/i.test(words[0].text || "") || !/^wheels\W*$/i.test(words[1].text || "")) return line;
  const rest = words.slice(2);
  return { ...line, words: rest, text: rest.map((w) => w.text).join(" ") };
}
function modelWords(line: Line) {
  const words: Word[] = [];
  for (const word of line.words || []) {
    const text = word.text || "";
    // Packaging translations after a slash are not part of the vehicle name.
    if (text.includes("/") && !nameSlash(text)) {
      const prefix = text.split("/")[0];
      if (prefix) words.push({ ...word, text: prefix });
      break;
    }
    words.push(word);
  }
  while (words.length && ((words[0].confidence || 0) < 35 || !/[a-z0-9]/i.test(words[0].text))) words.shift();
  while (words.length) {
    const last = words[words.length - 1];
    if ((last.confidence || 0) >= 35 && !/^\d+\+$/.test(last.text) && /[a-z0-9]/i.test(last.text)) break;
    words.pop();
  }
  return words;
}
/** One confidently read word (anchor) plus the rest of the line as read, even if uncertain. */
function fuzzyLine(line: Line) {
  const words = (line.words || [])
    .filter((w) => !/^\d+\+$/.test(w.text || ""))
    .flatMap((w) => (nameSlash(w.text) ? w.text.split("/").map((text) => ({ ...w, text })) : [w]))
    .map((w) => ({ text: (w.text || "").split("/")[0].replace(/[^A-Za-z0-9'’‘]/g, ""), confidence: w.confidence || 0 }))
    .filter((w) => w.text);
  const text = words.map((w) => w.text).join(" ");
  if (!text || unusable(text) || hwLabel.test(text) || text.length > 60) return null;
  const anchor = words
    .filter(
      (w) =>
        (w.confidence >= 80 && /^[A-Za-z]{4,30}$/.test(w.text)) ||
        // Short makes such as BMW need a clearer read and more text around them.
        (w.confidence >= 90 && /^[A-Z]{3}$/.test(w.text) && normalizeName(text).length >= 6),
    )
    .sort((a, b) => b.confidence - a.confidence)[0];
  return anchor ? { text, anchor: anchor.text, score: anchor.confidence } : null;
}
export function candidatesFromLines(input: Line[] = []): Candidates {
  const codes = new Map<string, number>();
  const models = new Map<string, number>();
  const lines: { text: string; anchor: string; score: number }[] = [];
  for (const line of input.map(withoutBrand)) {
    const fuzzy = fuzzyLine(line);
    if (fuzzy) lines.push(fuzzy);
    for (const word of line.words || []) {
      const code = (word.text || "").toUpperCase().replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, "");
      if (word.confidence >= 80 && /^[A-Z]{3}\d{2}$/.test(code)) codes.set(code, Math.max(codes.get(code) || 0, word.confidence));
    }
    const words = modelWords(line);
    const raw = (line.text || "").trim();
    if (ignored.test(raw) && /copyright|©|mattel|\d+\s*\/\s*\d+/i.test(raw)) continue;
    const text = (words.length ? words.map((w) => w.text).join(" ") : raw.split("/")[0]).trim().slice(0, 160);
    const confidence = words.length ? words.reduce((sum, w) => sum + (w.confidence || 0), 0) / words.length : line.confidence || 0;
    if (confidence < 75 || unusable(text)) continue;
    const name = text.replace(/\b[A-Z]{3}\d{2}\b/gi, "").replace(/^model\s*(?:name)?\s*[:\-]?\s*/i, "").trim();
    if (unusable(name) || /^[A-Z]{3,}\d+(?:[_-]\d+)?$/i.test(name)) continue;
    const normalized = normalizeName(name);
    if (normalized.length < 3 || normalized.length > 100 || (normalized.match(/[a-z]/g) || []).length < 2) continue;
    models.set(name, Math.max(models.get(name) || 0, confidence));
  }
  const best = (map: Map<string, number>, n: number) => [...map].sort((a, b) => hwLast(a[0], b[0]) || b[1] - a[1]).slice(0, n).map(([value]) => value);
  return { codes: best(codes, 2), models: best(models, 4), lines: lines.sort((a, b) => b.score - a.score).slice(0, 3).map(({ text, anchor }) => ({ text, anchor })), loose: looseLines(input) };
}
/**
 * Names read with wrong letters and no confident word ("SCOGPA DI FUES0"). They are compared with whole
 * catalog names only after every other lookup came back empty. The catalog accepts
 * short names ("BATWING") only when they are equal apart from look-alike characters.
 */
export function looseLines(input: Line[] = [], shortest = 5, clearest = 20): Loose[] {
  return input
    .map(withoutBrand)
    .flatMap((line) => {
      const words: Word[] = [];
      for (const w of line.words || []) {
        const translated = (w.text || "").includes("/") && !nameSlash(w.text);
        words.push({ ...w, text: translated ? w.text.split("/")[0] : w.text || "" });
        if (translated) break;
      }
      const text = words.map((w) => w.text.replace(/[^A-Za-z0-9'’‘/-]/g, "")).filter(Boolean).join(" ");
      const name = normalizeName(text);
      const letters = (name.match(/[a-z]/g) || []).length;
      if (name.length < shortest || text.length > 60 || letters < Math.min(3, name.length * 0.6) || !/[a-z]{2}/i.test(text) || unusable(text) || /^\W*hw\s/i.test(text)) return [];
      const score = words.reduce((sum, w) => sum + (w.confidence || 0), 0) / words.length;
      return score >= clearest ? [{ text, score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}
/** The best twenty-four different lines of all passes together. */
export function mergeLoose(...lists: Loose[][]): Loose[] {
  const seen = new Set<string>();
  return lists
    .flat()
    .sort((a, b) => b.score - a.score)
    .filter(({ text }) => !seen.has(normalizeName(text)) && seen.add(normalizeName(text)))
    .slice(0, 24);
}
export function mergeCandidates(...results: Candidates[]): Candidates {
  const unique = <V,>(values: V[], key: (v: V) => string, limit: number) => {
    const seen = new Set<string>();
    return values.filter((value) => !seen.has(key(value)) && seen.add(key(value))).slice(0, limit);
  };
  return {
    codes: unique(results.flatMap((r) => r.codes), (v) => v, 2),
    models: unique(results.flatMap((r) => r.models).sort(hwLast), normalizeName, 4),
    lines: unique(results.flatMap((r) => r.lines), (l) => normalizeName(l.text), 4),
    loose: mergeLoose(...results.map((r) => r.loose)),
  };
}

const cut = (name: string) => /\([^)]*$/.test(name);
const wordCount = (name: string) => name.trim().split(/\s+/).length;
const long = (name: string) => normalizeName(name).length >= 7;
const prefix = (ocrModel: string): Step => ({ mode: "prefix", params: { ocrModel, ocrPrefix: true } });
const looseStep = (lines: Loose[]): Step => ({ mode: "loose", params: { ocrLoose: lines.map((l) => l.text).join("|") } });
/** Catalog lookups for one pass, most reliable first. The first one with results wins. */
export function catalogSteps({ codes, models, loose }: Candidates): Step[] {
  // "'96 PORSCHE CARRERA" was read too, only less clearly than "PORSCHE CARRERA":
  // the longer name says more about the car, so it is tried first.
  const fuller = loose
    .filter((l) => l.score >= 60 && models.some((m) => normalizeName(l.text).length > normalizeName(m).length && normalizeName(l.text).includes(normalizeName(m))))
    .slice(0, 2)
    .map((l) => l.text);
  // "3 CHEVY SILVERADO": what is left of the year in front tells "'83 Chevy Silverado" apart from "Chevy Silverado".
  const dated = fuller.filter((text) =>
    models.some((m) => {
      const [long, short] = [normalizeName(text), normalizeName(m)];
      return long.endsWith(short) && /\d/.test(long.slice(0, -short.length));
    }),
  );
  // A lone word is more often a decal or a series than the car.
  const whole = models.filter((m) => !cut(m)).sort((a, b) => Number(wordCount(a) === 1) - Number(wordCount(b) === 1));
  // Names that read well but are not in the catalog ("MOD HILL") are compared too.
  const clear = mergeLoose(
    whole.filter((m) => m.length <= 60 && !hwLabel.test(m)).map((m) => ({ text: m.replace(/\|/g, " "), score: 100 })),
    loose.filter((l) => l.score >= 60),
  );
  return [
    ...codes.map((ocrSku): Step => ({ mode: "sku", params: { ocrSku } })),
    ...fuller.map((ocrModel): Step => ({ mode: "model", params: { ocrModel } })),
    ...(dated.length ? [looseStep(dated.map((text) => ({ text, score: 100 })))] : []),
    ...whole.map((ocrModel): Step => ({ mode: "model", params: { ocrModel } })),
    // Names OCR cut short ("'67 CHEVY" for "'67 Chevy C10").
    ...whole.filter((m) => long(m) && wordCount(m) > 1).map(prefix),
    // One wrong letter ("TRIUMPH TRB") is closer than a line that shares one word.
    ...(clear.length ? [looseStep(clear)] : []),
    // "SKYLINE GT-R (": the part that tells the variants apart is missing.
    ...models.filter((m) => cut(m) && long(m)).map(prefix),
  ];
}
/** After every pass came back empty: all unclear lines at once, then lines around one clear word, then lone words. */
export function lastSteps(passes: Candidates[]): Step[] {
  const loose = mergeLoose(...passes.map((p) => p.loose));
  const all = mergeCandidates(...passes);
  const single = all.models.filter((m) => wordCount(m) === 1 && normalizeName(m).length >= 6 && !hwLabel.test(m));
  return [
    ...(loose.length ? [looseStep(loose)] : []),
    // Partly read lines around one confident word; longer lines carry more of the name.
    ...[...all.lines].sort((a, b) => b.text.length - a.text.length).map((l): Step => ({ mode: "fuzzy", params: { ocrFuzzy: l.text, ocrAnchor: l.anchor } })),
    ...single.map(prefix),
  ];
}
