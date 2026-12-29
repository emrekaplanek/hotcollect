import * as Crypto from "expo-crypto";
import { request, type Row } from "./api";

export function startOcrDiagnostic(region: "label" | "full", kind: "Carded" | "Loose" = "Carded") {
  const started = Date.now();
  const report = { id: Crypto.randomUUID(), platform: "mobile", kind, region, outcome: "ocr_error", durationMs: 0, passes: 0, codes: 0, models: 0, lines: 0, searches: [] as { mode: string; status: number; count: number }[] };
  let sent = false;
  return {
    read(text: { codes: unknown[]; models: unknown[]; lines: unknown[] }) {
      report.passes++;
      for (const key of ["codes", "models", "lines"] as const) report[key] = Math.min(10000, report[key] + text[key].length);
    },
    async query(mode: string, path: string, signal: AbortSignal): Promise<Row> {
      const step = { mode, status: 0, count: 0 };
      if (report.searches.length < 100) report.searches.push(step);
      try {
        const result = await request<Row>(path, undefined, undefined, signal);
        step.status = 200;
        step.count = Math.min(5, result.items?.length || 0);
        return result;
      } catch (error: any) { step.status = error.status || 0; throw error; }
    },
    finish(outcome: string) {
      if (sent) return;
      sent = true;
      report.outcome = outcome;
      report.durationMs = Math.min(3600000, Math.max(0, Date.now() - started));
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      void request("/ocr-diagnostics", report, undefined, controller.signal).catch(() => {}).finally(() => clearTimeout(timer));
    },
  };
}
