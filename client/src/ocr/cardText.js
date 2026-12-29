// OCR output is processed in memory; only short lookup candidates leave the browser.
const ignored =
  /hot\s*wheels|mattel|copyright|©|all rights|made in|manufactur|warning|assortment|mainline|treasure\s*hunt|\d+\s*\/\s*\d+|\bages?\b|\bscale\b|\bcollection\b/i;
// "SILVER SERIES" is packaging, "SLS AMG COUPE BLACK SERIES" is a name.
const seriesLabel = /^\W*(?:\S+\s+){0,3}series\W*$/i;
// Usually a series ("HW SCREEN TIME") but sometimes the car ("HW ARMORED TRUCK"):
// looked up as printed and after every other name, never guessed at.
const hwLabel = /^\W*hw\b/i;
const unusable = (text) => ignored.test(text) || seriesLabel.test(text);
export const normalizeName = (value) =>
  value
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export const textLines = (blocks = []) =>
  (blocks || [])
    .flatMap((b) => b.paragraphs || [])
    .flatMap((p) => p.lines || []);
// "24/SEVEN", "R/T" and "RT/10" are names; "CUSTOM/PERSONNALISE" is a translation
// and "6/10" a series position. A name slash has at most three characters on one side.
export function nameSlash(text = "") {
  const parts = text.split("/").map((p) => p.replace(/[^a-z0-9]/gi, ""));
  return (
    parts.length === 2 &&
    parts.every(Boolean) &&
    parts.some((p) => p.length <= 3) &&
    parts.some((p) => /[a-z]/i.test(p))
  );
}
// Tesseract scores a slashed name near zero because it is not a dictionary word,
// even when every letter was read clearly. Score each side by its weakest letter.
export function slashParts(word) {
  const sides = word.text.split("/");
  const symbols = word.symbols || [];
  const at = symbols.findIndex((s) => s.text === "/");
  return sides.map((text, i) => {
    const own = (
      at < 0 ? [] : i ? symbols.slice(at + 1) : symbols.slice(0, at)
    ).filter((s) => /[a-z0-9]/i.test(s.text || ""));
    const weakest = own.length
      ? Math.min(...own.map((s) => s.confidence || 0))
      : 0;
    return {
      text: text.replace(/[^A-Za-z0-9]/g, ""),
      confidence: Math.max(word.confidence || 0, weakest),
    };
  });
}
// "TRUCK™M" and "TRUCKTM": the sign and what OCR makes of it are not part of the name.
function withoutMarks(line) {
  const clean = (text = "") =>
    text.replace(/[™®]\S*/g, "").replace(/\b([A-Z]{4,})TM\b/g, "$1");
  return {
    ...line,
    text: clean(line.text),
    words: (line.words || [])
      .map((w) =>
        clean(w.text) === w.text ? w : { ...w, text: clean(w.text) },
      )
      .filter((w) => w.text),
  };
}
// "Hot Wheels BMW M3 GT2": the brand in front does not make the name unusable.
function withoutBrand(input) {
  const line = withoutMarks(input);
  const words = line.words || [];
  if (
    words.length < 4 ||
    !/^hot$/i.test(words[0].text || "") ||
    !/^wheels\W*$/i.test(words[1].text || "")
  )
    return line;
  const rest = words.slice(2);
  return { ...line, words: rest, text: rest.map((w) => w.text).join(" ") };
}
function modelWords(line) {
  const words = [];
  for (const word of line.words || []) {
    const text = word.text || "";
    if (nameSlash(text)) {
      words.push({
        ...word,
        confidence: Math.min(...slashParts(word).map((p) => p.confidence)),
      });
      continue;
    }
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
    .flatMap((w) => (nameSlash(w.text) ? slashParts(w) : [w]))
    .map((w) => ({
      text: (w.text || "").split("/")[0].replace(/[^A-Za-z0-9'’‘]/g, ""),
      confidence: w.confidence || 0,
    }))
    .filter((w) => w.text);
  const text = words.map((w) => w.text).join(" ");
  if (!text || unusable(text) || hwLabel.test(text) || text.length > 60)
    return null;
  const anchor = words
    .filter(
      (w) =>
        (w.confidence >= 80 && /^[A-Za-z]{4,30}$/.test(w.text)) ||
        // Short makes such as BMW need a clearer read and more text around them.
        (w.confidence >= 90 &&
          /^[A-Z]{3}$/.test(w.text) &&
          normalizeName(text).length >= 6),
    )
    .sort((a, b) => b.confidence - a.confidence)[0];
  return anchor
    ? { text, anchor: anchor.text, score: anchor.confidence }
    : null;
}
export function candidatesFromBlocks(blocks = []) {
  const codes = new Map(),
    models = new Map(),
    lines = [];
  for (const line of textLines(blocks).map(withoutBrand)) {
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
    if (confidence < 75 || unusable(text)) continue;
    const name = text
      .replace(/\b[A-Z]{3}\d{2}\b/gi, "")
      .replace(/^model\s*(?:name)?\s*[:\-]?\s*/i, "")
      .trim();
    if (unusable(name) || /^[A-Z]{3,}\d+(?:[_-]\d+)?$/i.test(name)) continue;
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
      .sort((a, b) => hwLabel.test(a[0]) - hwLabel.test(b[0]) || b[1] - a[1])
      .slice(0, n)
      .map(([value]) => value);
  return {
    codes: best(codes, 2),
    models: best(models, 4),
    lines: lines
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map(({ text, anchor }) => ({ text, anchor })),
    loose: looseLines(blocks),
  };
}
// Names read with wrong letters and no confident word ("SCOGPA DI FUES0"). They are
// compared with whole catalog names only after every other lookup came back empty.
// Short names ("BATWING") are only worth sending from an isolated label area,
// where the whole line is the name; the catalog then requires an equal name.
export function looseLines(blocks, shortest = 8, clearest = 20) {
  return textLines(blocks)
    .map(withoutBrand)
    .map((line) => {
      const words = [];
      for (const w of line.words || []) {
        const text = w.text || "";
        const translated = text.includes("/") && !nameSlash(text);
        words.push({ ...w, text: translated ? text.split("/")[0] : text });
        if (translated) break;
      }
      const text = words
        .map((w) => w.text.replace(/[^A-Za-z0-9'’‘/-]/g, ""))
        .filter(Boolean)
        .join(" ");
      const name = normalizeName(text);
      const letters = (name.match(/[a-z]/g) || []).length;
      if (
        name.length < shortest ||
        text.length > 60 ||
        letters < Math.min(3, name.length * 0.6) ||
        !/[a-z]{2}/i.test(text) ||
        unusable(text) ||
        /^\W*hw\s/i.test(text)
      )
        return null;
      const score =
        words.reduce((sum, w) => sum + (w.confidence || 0), 0) / words.length;
      return score >= clearest ? { text, score } : null;
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}
// The best twenty-four different lines of all passes together.
export function mergeLoose(...lists) {
  const seen = new Set();
  return lists
    .flat()
    .sort((a, b) => b.score - a.score)
    .filter(({ text }) => {
      const key = normalizeName(text);
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, 24);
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
        unusable(text) ||
        b.x1 - b.x0 < Math.max(40, width * 0.18) ||
        (b.x1 - b.x0) / Math.max(1, b.y1 - b.y0) < 4
      )
        return null;
      const separator = (line.words || []).find(
        (w) => w.text?.includes("/") && !nameSlash(w.text) && w.bbox?.x0 > b.x0,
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
    loose: mergeLoose(...results.map((r) => r.loose || [])),
    codes: unique(
      results.flatMap((r) => r.codes),
      (v) => v,
      2,
    ),
    models: unique(
      results
        .flatMap((r) => r.models)
        .sort((a, b) => hwLabel.test(a) - hwLabel.test(b)),
      normalizeName,
      4,
    ),
    lines: unique(
      results.flatMap((r) => r.lines || []),
      (l) => normalizeName(l.text),
      4,
    ),
  };
}

const cut = (name) => /\([^)]*$/.test(name);
const words = (name) => name.trim().split(/\s+/).length;
const looseStep = (lines) => ({
  mode: "loose",
  params: { ocrLoose: lines.map((l) => l.text).join("|") },
});
// Catalog lookups for one pass, most reliable first. The first one with results wins.
export function catalogSteps({ codes, models, lines = [], loose = [] }) {
  // "'96 PORSCHE CARRERA" was read too, only less clearly than "PORSCHE CARRERA":
  // the longer name says more about the car, so it is tried first.
  const fuller = loose
    .filter(
      (l) =>
        l.score >= 60 &&
        models.some((m) => {
          const long = normalizeName(l.text),
            short = normalizeName(m);
          return long.length > short.length && long.includes(short);
        }),
    )
    .slice(0, 2)
    .map((l) => l.text);
  // "3 CHEVY SILVERADO": what is left of the year in front tells
  // "'83 Chevy Silverado" apart from "Chevy Silverado".
  const dated = fuller.filter((text) =>
    models.some((m) => {
      const long = normalizeName(text),
        short = normalizeName(m);
      return long.endsWith(short) && /\d/.test(long.slice(0, -short.length));
    }),
  );
  // A lone word is more often a decal or a series than the car.
  const whole = models
    .filter((m) => !cut(m))
    .sort((a, b) => (words(a) === 1) - (words(b) === 1));
  const long = (m) => normalizeName(m).length >= 7;
  // One wrong letter ("TRIUMPH TRB") is closer than a line that shares one word.
  // Names that read well but are not in the catalog ("MOD HILL") are compared too.
  const clear = mergeLoose(
    whole
      .filter((m) => m.length <= 60 && !hwLabel.test(m))
      .map((m) => ({ text: m.replaceAll("|", " "), score: 100 })),
    loose.filter((l) => l.score >= 60),
  );
  return [
    ...codes.map((ocrSku) => ({ mode: "sku", params: { ocrSku } })),
    ...fuller.map((ocrModel) => ({ mode: "model", params: { ocrModel } })),
    ...(dated.length
      ? [looseStep(dated.map((text) => ({ text, score: 100 })))]
      : []),
    ...whole.map((ocrModel) => ({ mode: "model", params: { ocrModel } })),
    // Names OCR cut short ("'67 CHEVY" for "'67 Chevy C10").
    ...whole
      .filter((m) => long(m) && words(m) > 1)
      .map((ocrModel) => ({
        mode: "prefix",
        params: { ocrModel, ocrPrefix: true },
      })),
    ...(clear.length ? [looseStep(clear)] : []),
    // Partly read lines around one confident word; longer lines carry more of the name.
    ...[...lines]
      .sort((a, b) => b.text.length - a.text.length)
      .map((l) => ({
        mode: "fuzzy",
        params: { ocrFuzzy: l.text, ocrAnchor: l.anchor },
      })),
    // "SKYLINE GT-R (": the part that tells the variants apart is missing.
    ...models
      .filter((m) => cut(m) && long(m))
      .map((ocrModel) => ({
        mode: "prefix",
        params: { ocrModel, ocrPrefix: true },
      })),
  ];
}
// After every pass came back empty: whole-name comparison of all unclear lines at
// once, then the names that start with a single word such as the make.
export function lastSteps(passes) {
  const loose = mergeLoose(...passes.map((p) => p.loose || []));
  const single = mergeCandidates(...passes).models.filter(
    (m) => words(m) === 1 && normalizeName(m).length >= 6 && !hwLabel.test(m),
  );
  return [
    ...(loose.length ? [looseStep(loose)] : []),
    ...single.map((ocrModel) => ({
      mode: "prefix",
      params: { ocrModel, ocrPrefix: true },
    })),
  ];
}
