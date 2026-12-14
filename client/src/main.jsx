import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
const App = lazy(() =>
  new URLSearchParams(location.search).has("legacy")
    ? import("./LegacyApp")
    : import("./App"),
);
createRoot(document.getElementById("root")).render(
  <Suspense fallback={<p role="status">HotCollect yükleniyor…</p>}>
    <App />
  </Suspense>,
);
