import { imageUrl } from "../lib";
import { candidatesFromBlocks, focusLines, mergeCandidates } from "./cardText";

export async function createCardReader(signal, progress) {
  const { createWorker, PSM } = await import("tesseract.js");
  let worker;
  let ended = false;
  let labelFallbackRead = false;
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
        canvas.width = canvas.height = 1;
        if (signal.aborted) throw new Error("OCR durduruldu.");
        return mergeCandidates(...refined, ...labels, broad);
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
