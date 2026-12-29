import { imageUrl } from "../lib";
import { labelRegions } from "./labelRegions.js";
import {
  candidatesFromBlocks,
  focusLines,
  looseLines,
  mergeCandidates,
  nameSlash,
  slashParts,
  textLines,
} from "./cardText";

// The scan is cut off after 60 seconds. On a slow phone no new label area is read after
// this, so that what was read can still be compared with the catalog.
const ENOUGH = 40000;
// Overlapping vertical bands (fractions of image height), most likely name area first.
const BANDS = [
  [0.45, 0.8],
  [0.6, 0.95],
  [0.25, 0.6],
];
function grayscale(ctx, width, height) {
  const image = ctx.getImageData(0, 0, width, height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(image, 0, 0);
}

// Lines that look like a printed name: at least two words with letters, one of
// them read confidently, and wide rather than tall. At most three per band.
function nameLines(blocks) {
  return textLines(blocks)
    .map((line) => {
      const b = line.bbox;
      const words = (line.words || []).filter((w) =>
        /[a-z]{2}/i.test(w.text || ""),
      );
      const best = Math.max(0, ...words.map((w) => w.confidence || 0));
      if (
        !b ||
        words.length < 2 ||
        best < 80 ||
        (b.x1 - b.x0) / Math.max(1, b.y1 - b.y0) < 4
      )
        return null;
      return { ...b, score: best };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

// Lines located by the ordinary pass but read badly: worth one narrower re-read.
function wideLines(blocks) {
  return textLines(blocks)
    .filter((line) => {
      const b = line.bbox;
      const words = (line.words || []).filter((w) =>
        /[a-z]{2}/i.test(w.text || ""),
      );
      return b && words.length >= 2 && b.x1 - b.x0 >= (b.y1 - b.y0) * 5;
    })
    .sort((a, b) => (b.confidence || 0) - (a.confidence || 0))
    .slice(0, 6)
    .map((line) => line.bbox);
}

export async function createCardReader(signal, progress) {
  const { createWorker, PSM } = await import("tesseract.js");
  let worker;
  let ended = false;
  let labelFallbackRead = false;
  let bandFallbackRead = false;
  let spatialFallbackRead = false;
  const wide = [];
  const started = Date.now();
  const late = () => Date.now() - started > ENOUGH;
  const stop = () => {
    ended = true;
    worker?.terminate();
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    worker = await createWorker("eng", 1, {
      workerPath: __CARDED_OCR_BASE__ + "/worker.min.js",
      corePath: __CARDED_OCR_BASE__ + "/core",
      langPath: __CARDED_OCR_BASE__,
      cachePath: "hotcollect-carded-eng-v1",
      cacheMethod: "write",
      workerBlobURL: false,
      // Never forward worker messages/text/errors into application logs.
      logger: ({ status }) => {
        if (!ended)
          progress(
            status === "recognizing text"
              ? "Kartonet yazıları cihazında okunuyor…"
              : "Cihaz içi OCR hazırlanıyor…",
          );
      },
      errorHandler: () => {},
    });
    if (signal.aborted || ended) {
      stop();
      throw new Error("OCR durduruldu.");
    }
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    // Isolate tiny ink clusters, enlarge them and read each one as a single line.
    // light=true looks for light print on a dark label by inverting the copy.
    const readRegions = async (bitmap, light, colour) => {
      const found = [];
      const invert = (ctx, width, height) => {
        if (!light) return;
        if (!colour) {
          ctx.globalCompositeOperation = "difference";
          ctx.fillStyle = "white";
          ctx.fillRect(0, 0, width, height);
          return;
        }
        // The brightest channel keeps coloured print visible: red on black is
        // almost as dark as its background in ordinary grey.
        const image = ctx.getImageData(0, 0, width, height);
        const d = image.data;
        for (let i = 0; i < d.length; i += 4)
          d[i] = d[i + 1] = d[i + 2] = 255 - Math.max(d[i], d[i + 1], d[i + 2]);
        ctx.putImageData(image, 0, 0);
      };
      const sample = document.createElement("canvas");
      const ratio = Math.min(
        1,
        900 / bitmap.naturalWidth,
        1200 / bitmap.naturalHeight,
        Math.sqrt(600000 / (bitmap.naturalWidth * bitmap.naturalHeight)),
      );
      sample.width = Math.max(1, Math.round(bitmap.naturalWidth * ratio));
      sample.height = Math.max(1, Math.round(bitmap.naturalHeight * ratio));
      const context = sample.getContext("2d", { willReadFrequently: true });
      context.fillStyle = "white";
      context.fillRect(0, 0, sample.width, sample.height);
      context.drawImage(bitmap, 0, 0, sample.width, sample.height);
      invert(context, sample.width, sample.height);
      const regions = labelRegions(
        context.getImageData(0, 0, sample.width, sample.height),
      );
      sample.width = sample.height = 1;
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      // Slightly widened letters read best; most names lean to the right, so
      // the likeliest regions are straightened and tried again, also at a smaller size.
      for (const [stretch, size, slant, boxes] of [
        [1.3, 112, 0, regions],
        [1, 112, 0.18, regions.slice(0, 8)],
        [1.3, 50, 0.18, regions.slice(0, 6)],
      ]) {
        if (found.some((r) => r.models.length || r.lines.length)) break;
        for (const box of boxes) {
          if (signal.aborted) throw new Error("OCR durduruldu.");
          if (late()) return found;
          const scale = Math.min(
            8,
            size / box.height,
            1800 / (box.width * stretch),
          );
          const label = document.createElement("canvas");
          const pad = 20;
          label.width =
            Math.max(
              1,
              Math.round((box.width * stretch + box.height * slant) * scale),
            ) +
            pad * 2;
          label.height = Math.max(1, Math.round(box.height * scale)) + pad * 2;
          const ctx = label.getContext("2d", { willReadFrequently: light });
          ctx.fillStyle = light ? "black" : "white";
          ctx.fillRect(0, 0, label.width, label.height);
          ctx.imageSmoothingQuality = slant ? "high" : "low";
          ctx.setTransform(1, 0, slant, 1, 0, 0);
          ctx.drawImage(
            bitmap,
            box.x / ratio,
            box.y / ratio,
            box.width / ratio,
            box.height / ratio,
            pad,
            pad,
            box.width * scale * stretch,
            box.height * scale,
          );
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          invert(ctx, label.width, label.height);
          const result = await worker.recognize(
            label,
            {},
            { text: false, blocks: true },
          );
          // Geometry can also find edges on the car. Require two confident
          // words, or one slashed name with a clearly read long side
          // ("24/SEVEN"), before any catalog search.
          const eligible = textLines(result.data.blocks).filter(
            (l) =>
              (l.words || []).filter(
                (w) => w.confidence >= 80 && /[a-z]{2}/i.test(w.text || ""),
              ).length >= 2 ||
              (l.words || []).some(
                (w) =>
                  nameSlash(w.text) &&
                  slashParts(w).some(
                    (p) => p.confidence >= 80 && /^[a-z]{4,}$/i.test(p.text),
                  ),
              ),
          );
          const { models, lines } = candidatesFromBlocks([
            { paragraphs: [{ lines: eligible }] },
          ]);
          found.push({
            codes: [],
            models,
            lines,
            loose: looseLines(result.data.blocks, 5, 0),
          });
          label.width = label.height = 1;
        }
      }
      return found;
    };
    // Extended lettering ("Scuderia Ferrari HP" on the car's stand) is only
    // readable once it is narrowed to ordinary proportions.
    const readNarrowed = async (bitmap) => {
      const found = [];
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
      for (const box of wide) {
        if (signal.aborted) throw new Error("OCR durduruldu.");
        if (late()) break;
        const pad = box.height * 0.3;
        const h = box.height + pad * 2,
          w = box.width + pad * 2;
        const scale = Math.min(4, 72 / h, 3000 / w);
        const line = document.createElement("canvas");
        line.width = Math.max(1, Math.round(w * scale * 0.55));
        line.height = Math.max(1, Math.round(h * scale));
        const ctx = line.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(
          bitmap,
          box.x - pad,
          box.y - pad,
          w,
          h,
          0,
          0,
          line.width,
          line.height,
        );
        const { data } = await worker.recognize(
          line,
          {},
          { text: false, blocks: true },
        );
        found.push({ ...candidatesFromBlocks(data.blocks), codes: [] });
        line.width = line.height = 1;
      }
      return found;
    };
    // Some cards print the name bottom-to-top along the right edge. The series name
    // is printed the same way, so only exact or prefix names count, never fuzzy lines.
    const readRightEdge = async (bitmap) => {
      const strip = bitmap.naturalWidth * 0.4;
      const scale = Math.min(3, 2000 / bitmap.naturalHeight);
      const edge = document.createElement("canvas");
      edge.width = Math.max(1, Math.round(bitmap.naturalHeight * scale));
      edge.height = Math.max(1, Math.round(strip * scale));
      const ctx = edge.getContext("2d", { willReadFrequently: true });
      ctx.translate(edge.width, 0);
      ctx.rotate(Math.PI / 2);
      ctx.drawImage(
        bitmap,
        bitmap.naturalWidth - strip,
        0,
        strip,
        bitmap.naturalHeight,
        0,
        0,
        edge.height,
        edge.width,
      );
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      grayscale(ctx, edge.width, edge.height);
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const { data } = await worker.recognize(
        edge,
        {},
        { text: false, blocks: true },
      );
      edge.width = edge.height = 1;
      return { ...candidatesFromBlocks(data.blocks), codes: [], lines: [] };
    };
    return {
      // Runs only when nothing read so far was found in the catalog: car decals or
      // printed adverts can hide the name from the ordinary passes.
      async deep(image) {
        const bitmap = new Image();
        bitmap.src = imageUrl(image);
        await bitmap.decode();
        if (signal.aborted) throw new Error("OCR durduruldu.");
        const narrowed = await readNarrowed(bitmap);
        const dark = spatialFallbackRead
          ? []
          : await readRegions(bitmap, false);
        spatialFallbackRead = true;
        const light = await readRegions(bitmap, true);
        const usable = (r) => r.models.length || r.lines.length;
        const coloured = light.some(usable)
          ? []
          : await readRegions(bitmap, true, true);
        const edge = late() ? null : await readRightEdge(bitmap);
        if (signal.aborted) throw new Error("OCR durduruldu.");
        return mergeCandidates(
          ...narrowed,
          ...dark,
          ...light,
          ...coloured,
          ...(edge ? [edge] : []),
        );
      },
      async read(image, fullFrame) {
        const bitmap = new Image();
        bitmap.src = imageUrl(image);
        await bitmap.decode();
        if (signal.aborted) throw new Error("OCR durduruldu.");
        const canvas = document.createElement("canvas");
        const width = Math.min(bitmap.naturalWidth, 1800);
        const top = fullFrame ? 0 : Math.floor(bitmap.naturalHeight * 0.58);
        const height = bitmap.naturalHeight - top;
        canvas.width = width;
        canvas.height = Math.max(
          1,
          Math.round((height * width) / bitmap.naturalWidth),
        );
        canvas
          .getContext("2d")
          .drawImage(
            bitmap,
            0,
            top,
            bitmap.naturalWidth,
            height,
            0,
            0,
            canvas.width,
            canvas.height,
          );
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
        const { data } = await worker.recognize(
          canvas,
          {},
          { text: false, blocks: true },
        );
        if (signal.aborted) throw new Error("OCR durduruldu.");
        const broad = candidatesFromBlocks(data.blocks);
        const unit = bitmap.naturalWidth / canvas.width;
        for (const b of wideLines(data.blocks))
          wide.push({
            x: b.x0 * unit,
            y: top + b.y0 * unit,
            width: (b.x1 - b.x0) * unit,
            height: (b.y1 - b.y0) * unit,
          });
        const refined = [];
        // Re-read likely text lines, enlarged and isolated from the car/background.
        // The original image remains unchanged and is the only Gemini fallback image.
        if (!broad.codes.length) {
          await worker.setParameters({
            tessedit_pageseg_mode: PSM.SINGLE_LINE,
          });
          for (const box of focusLines(data.blocks, canvas.width)) {
            if (signal.aborted) throw new Error("OCR durduruldu.");
            const left = Math.max(0, box.x0 - 3),
              top = Math.max(0, box.y0 - 3);
            const w = Math.min(canvas.width - left, box.x1 - left + 3),
              h = Math.min(canvas.height - top, box.y1 - top + 3);
            if (w <= 0 || h <= 0) continue;
            const scale = Math.min(4, 96 / h, 2000 / w);
            const line = document.createElement("canvas");
            line.width = Math.max(1, Math.round(w * scale));
            line.height = Math.max(1, Math.round(h * scale));
            const context = line.getContext("2d");
            context.imageSmoothingQuality = "high";
            context.drawImage(
              canvas,
              left,
              top,
              w,
              h,
              0,
              0,
              line.width,
              line.height,
            );
            for (const mode of [PSM.SINGLE_LINE, PSM.RAW_LINE]) {
              await worker.setParameters({ tessedit_pageseg_mode: mode });
              const result = await worker.recognize(
                line,
                {},
                { text: false, blocks: true },
              );
              refined.push(candidatesFromBlocks(result.data.blocks));
            }
            line.width = line.height = 1;
          }
        }
        // Sparse text can miss a tiny italic name entirely, leaving no line to refine.
        // Try a bounded set of lower-card label bands independently of its boxes.
        // Wide bands retain long names; centre bands exclude age marks and logos.
        const detected = mergeCandidates(...refined, broad);
        const labels = [];
        if (
          !labelFallbackRead &&
          !detected.codes.length &&
          !detected.models.length
        ) {
          labelFallbackRead = true;
          await worker.setParameters({
            tessedit_pageseg_mode: PSM.SINGLE_LINE,
          });
          for (const y of [0.88, 0.94, 0.82, 0.76]) {
            for (const span of [0.8, 0.4]) {
              if (signal.aborted) throw new Error("OCR durduruldu.");
              const w = bitmap.naturalWidth * span;
              const h = bitmap.naturalHeight * 0.06;
              const scale = Math.min(4, 96 / h, 1800 / w);
              const label = document.createElement("canvas");
              label.width = Math.max(1, Math.round(w * scale));
              label.height = Math.max(1, Math.round(h * scale));
              const ctx = label.getContext("2d");
              ctx.imageSmoothingQuality = "high";
              ctx.drawImage(
                bitmap,
                (bitmap.naturalWidth - w) / 2,
                bitmap.naturalHeight * y,
                w,
                h,
                0,
                0,
                label.width,
                label.height,
              );
              const result = await worker.recognize(
                label,
                {},
                { text: false, blocks: true },
              );
              labels.push(candidatesFromBlocks(result.data.blocks));
              label.width = label.height = 1;
            }
            // Keep the candidate cap and confidence validation; no OCR text is logged.
            if (labels.some((r) => r.codes.length || r.models.length)) break;
          }
        }
        // Handheld/shelf photos: the card fills only part of the frame and the
        // name is small. Re-read overlapping horizontal bands enlarged ~2.5x in
        // grayscale, where Tesseract can resolve small printed names.
        const bands = [];
        if (
          !bandFallbackRead &&
          (fullFrame || (!detected.codes.length && !detected.models.length))
        ) {
          bandFallbackRead = true;
          await worker.setParameters({
            tessedit_pageseg_mode: PSM.SPARSE_TEXT,
          });
          for (const [y0, y1] of BANDS) {
            if (signal.aborted) throw new Error("OCR durduruldu.");
            const sy = bitmap.naturalHeight * y0,
              sh = bitmap.naturalHeight * (y1 - y0);
            const scale = Math.min(
              2.5,
              2600 / bitmap.naturalWidth,
              4_000_000 / (bitmap.naturalWidth * sh),
            );
            // No extra detail over the first (at most 1800px wide) pass: skip.
            if (
              bitmap.naturalWidth * scale <
              Math.min(bitmap.naturalWidth, 1800) * 1.3
            )
              continue;
            const band = document.createElement("canvas");
            band.width = Math.round(bitmap.naturalWidth * scale);
            band.height = Math.max(1, Math.round(sh * scale));
            const ctx = band.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(
              bitmap,
              0,
              sy,
              bitmap.naturalWidth,
              sh,
              0,
              0,
              band.width,
              band.height,
            );
            grayscale(ctx, band.width, band.height);
            const result = await worker.recognize(
              band,
              {},
              { text: false, blocks: true },
            );
            bands.push(candidatesFromBlocks(result.data.blocks));
            // A trademark sign or blur can sink one word's confidence. Re-read
            // name-like lines alone, which usually recovers the whole name.
            await worker.setParameters({
              tessedit_pageseg_mode: PSM.SINGLE_LINE,
            });
            for (const box of nameLines(result.data.blocks)) {
              if (signal.aborted) throw new Error("OCR durduruldu.");
              const pad = 6,
                left = Math.max(0, box.x0 - pad),
                top = Math.max(0, box.y0 - pad);
              const w = Math.min(band.width - left, box.x1 - box.x0 + 2 * pad),
                h = Math.min(band.height - top, box.y1 - box.y0 + 2 * pad);
              if (w <= 0 || h <= 0) continue;
              const s = Math.min(4, 96 / h);
              const line = document.createElement("canvas");
              line.width = Math.max(1, Math.round(w * s));
              line.height = Math.max(1, Math.round(h * s));
              line
                .getContext("2d")
                .drawImage(
                  band,
                  left,
                  top,
                  w,
                  h,
                  0,
                  0,
                  line.width,
                  line.height,
                );
              const reread = await worker.recognize(
                line,
                {},
                { text: false, blocks: true },
              );
              bands.unshift(candidatesFromBlocks(reread.data.blocks));
              line.width = line.height = 1;
            }
            await worker.setParameters({
              tessedit_pageseg_mode: PSM.SPARSE_TEXT,
            });
            band.width = band.height = 1;
            if (bands.some((r) => r.codes.length || r.models.length)) break;
          }
        }
        const spatial = [];
        const existing = mergeCandidates(
          ...refined,
          ...bands,
          ...labels,
          broad,
        );
        // Only when ordinary reading found nothing: isolate tiny ink clusters on
        // uneven/shadowed cards. No model vocabulary, image coordinates or weaker
        // global confidence threshold is used.
        if (
          !spatialFallbackRead &&
          !existing.codes.length &&
          !existing.models.length &&
          !existing.lines.length
        ) {
          spatialFallbackRead = true;
          spatial.push(...(await readRegions(bitmap, false)));
        }
        canvas.width = canvas.height = 1;
        if (signal.aborted) throw new Error("OCR durduruldu.");
        return mergeCandidates(
          ...refined,
          ...bands,
          ...labels,
          broad,
          ...spatial,
        );
      },
      close() {
        signal.removeEventListener("abort", stop);
        stop();
      },
    };
  } catch (error) {
    signal.removeEventListener("abort", stop);
    stop();
    throw error;
  }
}
