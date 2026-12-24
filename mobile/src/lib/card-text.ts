/**
 * Same rules as client/src/ocr/cardText.js: they turn recognised lines into short lookup candidates.
 * Everything stays in memory; only the candidates leave the device.
 */
export type Word = { text: string; confidence: number };
export type Line = { text: string; confidence?: number; words: Word[] };
export type Candidates = { codes: string[]; models: string[]; lines: { text: string; anchor: string }[] };

const ignored = /hot\s*wheels|mattel|copyright|©|all rights|made in|manufactur|warning|assortment|mainline|treasure\s*hunt|\bseries\b|\bhw\b|\d+\s*\/\s*\d+|\bages?\b|\bscale\b|\bcollection\b/i;
export const normalizeName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function modelWords(line: Line) {
  const words: Word[] = [];
  for (const word of line.words || []) {
    const text = word.text || "";
    // Packaging translations after a slash are not part of the vehicle name.
    if (text.includes("/")) {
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
/** One confidently read word (anchor, 4+ letters) plus the rest of the line as read, even if uncertain. */
function fuzzyLine(line: Line) {
  const words = (line.words || [])
    .filter((w) => !/^\d+\+$/.test(w.text || ""))
    .map((w) => ({ text: (w.text || "").split("/")[0].replace(/[^A-Za-z0-9'’‘]/g, ""), confidence: w.confidence || 0 }))
    .filter((w) => w.text);
  const text = words.map((w) => w.text).join(" ");
  if (!text || ignored.test(text) || text.length > 60) return null;
  const anchor = words.filter((w) => w.confidence >= 80 && /^[A-Za-z]{4,30}$/.test(w.text)).sort((a, b) => b.confidence - a.confidence)[0];
  return anchor ? { text, anchor: anchor.text, score: anchor.confidence } : null;
}
export function candidatesFromLines(input: Line[] = []): Candidates {
  const codes = new Map<string, number>();
  const models = new Map<string, number>();
  const lines: { text: string; anchor: string; score: number }[] = [];
  for (const line of input) {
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
    if (confidence < 75 || ignored.test(text)) continue;
    const name = text.replace(/\b[A-Z]{3}\d{2}\b/gi, "").replace(/^model\s*(?:name)?\s*[:\-]?\s*/i, "").trim();
    if (/^[A-Z]{3,}\d+(?:[_-]\d+)?$/i.test(name)) continue;
    const normalized = normalizeName(name);
    if (normalized.length < 3 || normalized.length > 100 || (normalized.match(/[a-z]/g) || []).length < 2) continue;
    models.set(name, Math.max(models.get(name) || 0, confidence));
  }
  const best = (map: Map<string, number>, n: number) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([value]) => value);
  return { codes: best(codes, 2), models: best(models, 3), lines: lines.sort((a, b) => b.score - a.score).slice(0, 3).map(({ text, anchor }) => ({ text, anchor })) };
}
export function mergeCandidates(...results: Candidates[]): Candidates {
  const unique = <V,>(values: V[], key: (v: V) => string, limit: number) => {
    const seen = new Set<string>();
    return values.filter((value) => !seen.has(key(value)) && seen.add(key(value))).slice(0, limit);
  };
  return {
    codes: unique(results.flatMap((r) => r.codes), (v) => v, 2),
    models: unique(results.flatMap((r) => r.models), normalizeName, 3),
    lines: unique(results.flatMap((r) => r.lines), (l) => normalizeName(l.text), 4),
  };
}
