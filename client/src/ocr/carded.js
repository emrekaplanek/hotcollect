import { imageUrl } from "../lib";
import {
  candidatesFromBlocks,
  focusLines,
  mergeCandidates,
  textLines,
} from "./cardText";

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

export async function createCardReader(signal, progress) {
  const { createWorker, PSM } = await import("tesseract.js");
  let worker;
  let ended = false;
  let labelFallbackRead = false;
  let bandFallbackRead = false;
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
    return {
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
        canvas.width = canvas.height = 1;
        if (signal.aborted) throw new Error("OCR durduruldu.");
        return mergeCandidates(...refined, ...bands, ...labels, broad);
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
