import { t as _t } from "../locale.js";
import { startOcrDiagnostic } from "./diagnostics.js";
import { catalogSteps, normalizeName } from "./cardText.js";

// A car without its card carries little text: the name and sometimes the code on the
// base, but also sponsor decals. Only equal codes and equal names count here, and a
// single short word ("SHELL") is not searched at all.
export function looseSteps(text) {
  return catalogSteps(text).filter(
    ({ mode, params }) =>
      mode === "sku" ||
      (mode === "model" &&
        (params.ocrModel.trim().includes(" ") ||
          normalizeName(params.ocrModel).length >= 6)),
  );
}

const QUICK = 25000,
  FULL = 60000;
// Reads the photos on this device. `thorough` also tries raised and light print, which
// takes much longer, so it is used only when no AI scan can follow.
export async function readLoose(images, { thorough, signal, progress }) {
  const diagnostic = startOcrDiagnostic("full", "Loose");
  const stop = new AbortController();
  const abort = () => stop.abort();
  signal.addEventListener("abort", abort, { once: true });
  let reader,
    outcome = "notext",
    timedOut = false;
  const timer = setTimeout(
    () => {
      timedOut = true;
      stop.abort();
    },
    thorough ? FULL : QUICK,
  );
  const ended = new Promise((_, reject) =>
    stop.signal.addEventListener("abort", () =>
      reject(new Error(_t("m_7f1f6579"))),
    ),
  );
  const work = async () => {
    const { createCardReader } = await import("./carded.js");
    reader = await createCardReader(stop.signal, progress);
    const searched = new Set();
    for (const deep of thorough ? [false, true] : [false])
      for (const image of images) {
        const text = deep
          ? await reader.deep(image)
          : await reader.read(image, true);
        diagnostic.read(text);
        if (text.codes.length || text.models.length) outcome = "nomatch";
        for (const { mode, params } of looseSteps(text)) {
          const path =
            "/catalog?" + new URLSearchParams(params) + "&pageSize=5";
          if (searched.has(path)) continue;
          searched.add(path);
          const found = await diagnostic.query(mode, path, stop.signal);
          if (found.items.length) return found.items.slice(0, 5);
        }
      }
    return [];
  };
  try {
    const found = await Promise.race([work(), ended]);
    if (found.length) outcome = "matched";
    return found;
  } catch {
    outcome = signal.aborted ? "cancelled" : timedOut ? "timeout" : "ocr_error";
    return [];
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    stop.abort();
    reader?.close();
    diagnostic.finish(outcome);
  }
}
