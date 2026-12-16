import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { readFileSync, readdirSync } from "node:fs";
const require = createRequire(import.meta.url);
// Versioned URLs: ship the worker, LSTM cores and English data with the app.
export const ocrBase = "/ocr/tesseract-7.0.0-eng-1.0.0";
export function ocrAssets() {
  const tesseract = dirname(require.resolve("tesseract.js/package.json"));
  const core = dirname(require.resolve("tesseract.js-core/package.json"));
  const eng = dirname(require.resolve("@tesseract.js-data/eng/package.json"));
  const files = new Map([
    ["worker.min.js", join(tesseract, "dist/worker.min.js")],
    ["eng.traineddata.gz", join(eng, "4.0.0_best_int/eng.traineddata.gz")],
    ["LICENSE-tesseract.txt", join(tesseract, "LICENSE.md")],
    ["LICENSE-core.txt", join(core, "LICENSE")],
  ]);
  for (const name of readdirSync(core))
    if (/^tesseract-core.*-lstm\.wasm(\.js)?$/.test(name))
      files.set("core/" + name, join(core, name));
  return {
    name: "local-carded-ocr-assets",
    config() {
      return { define: { __CARDED_OCR_BASE__: JSON.stringify(ocrBase) } };
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (!path?.startsWith(ocrBase + "/")) return next();
        const file = files.get(path.slice(ocrBase.length + 1));
        if (!file) {
          res.statusCode = 404;
          return res.end();
        }
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader(
          "Content-Type",
          file.endsWith(".js")
            ? "text/javascript"
            : file.endsWith(".wasm")
              ? "application/wasm"
              : "application/octet-stream",
        );
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of files)
        this.emitFile({
          type: "asset",
          fileName: ocrBase.slice(1) + "/" + name,
          source: readFileSync(file),
        });
    },
  };
}
