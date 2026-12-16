// OCR output is processed in memory; only short lookup candidates leave the browser.
const ignored =
  /hot\s*wheels|mattel|copyright|©|all rights|made in|manufactur|warning|assortment|mainline|treasure\s*hunt|\bseries\b|\bhw\b|\d+\s*\/\s*\d+|\bages?\b|\bscale\b|\bcollection\b/i;
export const normalizeName = (value) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");
export const textLines = (blocks = []) =>
  (blocks || [])
    .flatMap((b) => b.paragraphs || [])
    .flatMap((p) => p.lines || []);
function modelWords(line) {
  const words = [];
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
  while (
    words.length &&
    ((words[0].confidence || 0) < 35 || !/[a-z0-9]/i.test(words[0].text))
  )
    words.shift();
  while (
    words.length &&
    ((words.at(-1).confidence || 0) < 35 ||
      /^\d+\+$/.test(words.at(-1).text) ||
      !/[a-z0-9]/i.test(words.at(-1).text))
  )
    words.pop();
  return words;
}
// Partly read lines for the catalog's fuzzy step: one confidently read word
// (anchor, 4+ letters) plus the rest of the line as read, even if uncertain.
function fuzzyLine(line) {
  const words = (line.words || [])
    .filter((w) => !/^\d+\+$/.test(w.text || ""))
    .map((w) => ({
      text: (w.text || "").split("/")[0].replace(/[^A-Za-z0-9'’‘]/g, ""),
      confidence: w.confidence || 0,
    }))
    .filter((w) => w.text);
  const text = words.map((w) => w.text).join(" ");
  if (!text || ignored.test(text) || text.length > 60) return null;
  const anchor = words
    .filter((w) => w.confidence >= 80 && /^[A-Za-z]{4,30}$/.test(w.text))
    .sort((a, b) => b.confidence - a.confidence)[0];
  return anchor
    ? { text, anchor: anchor.text, score: anchor.confidence }
    : null;
}
export function candidatesFromBlocks(blocks = []) {
  const codes = new Map(),
    models = new Map(),
    lines = [];
  for (const line of textLines(blocks)) {
    const fuzzy = fuzzyLine(line);
    if (fuzzy) lines.push(fuzzy);
    for (const word of line.words || []) {
      const code = word.text
        ?.toUpperCase()
        .replace(/^[^A-Z0-9]+|[^A-Z0-9]+$/g, "");
      if (word.confidence >= 80 && /^[A-Z]{3}\d{2}$/.test(code))
        codes.set(code, Math.max(codes.get(code) || 0, word.confidence));
    }
    const words = modelWords(line);
    const raw = (line.text || "").trim();
    if (ignored.test(raw) && /copyright|©|mattel|\d+\s*\/\s*\d+/i.test(raw))
      continue;
    const text = (
      words.length ? words.map((w) => w.text).join(" ") : raw.split("/")[0]
    )
      .trim()
      .slice(0, 160);
    const confidence = words.length
      ? words.reduce((sum, w) => sum + (w.confidence || 0), 0) / words.length
      : line.confidence || 0;
    if (confidence < 75 || ignored.test(text)) continue;
    const name = text
      .replace(/\b[A-Z]{3}\d{2}\b/gi, "")
      .replace(/^model\s*(?:name)?\s*[:\-]?\s*/i, "")
      .trim();
    if (/^[A-Z]{3,}\d+(?:[_-]\d+)?$/i.test(name)) continue;
    const normalized = normalizeName(name);
    if (
      normalized.length < 3 ||
      normalized.length > 100 ||
      (normalized.match(/[a-z]/g) || []).length < 2
    )
      continue;
    models.set(name, Math.max(models.get(name) || 0, confidence));
  }
  const best = (map, n) =>
    [...map]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([value]) => value);
  return {
    codes: best(codes, 2),
    models: best(models, 3),
    lines: lines
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ text, anchor }) => ({ text, anchor })),
  };
}
export function focusLines(blocks, width) {
  return textLines(blocks)
    .map((line) => {
      const b = line.bbox;
      const words = modelWords(line);
      const text = words.map((w) => w.text).join(" ");
      const strong = words.filter(
        (w) => /[a-z]{2}/i.test(w.text) && w.confidence >= 65,
      );
      if (
        !b ||
        strong.length < 2 ||
        ignored.test(text) ||
        b.x1 - b.x0 < Math.max(40, width * 0.18) ||
        (b.x1 - b.x0) / Math.max(1, b.y1 - b.y0) < 4
      )
        return null;
      const separator = (line.words || []).find(
        (w) => w.text?.includes("/") && w.bbox?.x0 > b.x0,
      );
      const heights = strong
        .map((w) => (w.bbox ? w.bbox.y1 - w.bbox.y0 : 0))
        .filter((h) => h >= 4);
      const height = heights.length ? Math.min(...heights) : b.y1 - b.y0;
      return {
        ...b,
        y0: Math.max(b.y0, b.y1 - height - 1),
        x1: separator ? Math.min(b.x1, separator.bbox.x0 - 1) : b.x1,
        score: strong.reduce((sum, w) => sum + w.confidence, 0) / strong.length,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}
export function mergeCandidates(...results) {
  const unique = (values, key, limit) => {
    const seen = new Set();
    return values
      .filter((value) => {
        const k = key(value);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, limit);
  };
  return {
    codes: unique(
      results.flatMap((r) => r.codes),
      (v) => v,
      2,
    ),
    models: unique(
      results.flatMap((r) => r.models),
      normalizeName,
      3,
    ),
    lines: unique(
      results.flatMap((r) => r.lines || []),
      (l) => normalizeName(l.text),
      4,
    ),
  };
}
