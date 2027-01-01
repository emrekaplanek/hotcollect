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
    rollupOptions: {
      // The server's own pages load public.js by this fixed name.
      input: { index: "index.html", public: "src/public.js" },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "public" ? "public.js" : "assets/[name]-[hash].js",
      },
    },
    // The app's CSP blocks data: fonts, so small font subsets stay separate files.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
  server: {
    proxy: {
      "/api": apiProxy,
      "/auth": apiProxy,
      "/odeme": apiProxy,
      "/signin-google": apiProxy,
      "^/(tr|en)/(?!app(?:/|$))": apiProxy,
      "/og.png": apiProxy,
      "/indir": apiProxy,
      "/support": apiProxy,
      "/embed": apiProxy,
    },
  },
});
