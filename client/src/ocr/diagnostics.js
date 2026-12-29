import { request } from "../lib.js";

// Deliberately accepts counts and fixed categories only, never OCR strings or images.
export function startOcrDiagnostic(region, kind = "Carded") {
  const started = Date.now();
  const report = {
    id: crypto.randomUUID(),
    platform: "web",
    kind,
    region,
    outcome: "ocr_error",
    durationMs: 0,
    passes: 0,
    codes: 0,
    models: 0,
    lines: 0,
    searches: [],
  };
  let sent = false;
  return {
    id: report.id,
    read(text) {
      report.passes++;
      for (const key of ["codes", "models", "lines"])
        report[key] = Math.min(10000, report[key] + (text[key]?.length || 0));
    },
    search(mode) {
      const step = { mode, status: 0, count: 0 };
      if (report.searches.length < 100) report.searches.push(step);
      return step;
    },
    async query(mode, path, signal) {
      const step = this.search(mode);
      try {
        const result = await request(path, undefined, undefined, signal);
        step.status = 200;
        step.count = Math.min(5, result.items?.length || 0);
        return result;
      } catch (error) {
        step.status = error.status || 0;
        throw error;
      }
    },
    finish(outcome) {
      if (sent) return;
      sent = true;
      report.outcome = outcome;
      report.durationMs = Math.min(3600000, Math.max(0, Date.now() - started));
      // Telemetry never blocks recognition and never retries uploads.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      void request("/ocr-diagnostics", report, undefined, controller.signal)
        .catch(() => {})
        .finally(() => clearTimeout(timer));
    },
  };
}
