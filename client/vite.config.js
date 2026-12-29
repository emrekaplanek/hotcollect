import { defineConfig } from "vite";
import { ocrAssets } from "./ocr-assets.js";
const apiProxy = {
  target: "http://localhost:3000",
  changeOrigin: true,
  configure(proxy) {
    proxy.on("proxyReq", (req) => {
      if (req.getHeader("origin"))
        req.setHeader("origin", "http://localhost:3000");
    });
  },
};
export default defineConfig({
  plugins: [ocrAssets()],
  build: {
    outDir: "../src/HotCollect.Api/wwwroot",
    emptyOutDir: true,
    // The app's CSP blocks data: fonts, so small font subsets stay separate files.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  server: {
    proxy: { "/api": apiProxy, "/auth": apiProxy, "/odeme": apiProxy, "/signin-google": apiProxy },
  },
});
