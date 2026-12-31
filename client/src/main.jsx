import { t as _t } from "./locale.js";
import { initializeLocale, LocaleRoot } from "./i18n";
import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
// Self-hosted variable fonts (CSP allows only same-origin); latin-ext covers Turkish.
import "@fontsource-variable/inter";
import "@fontsource-variable/plus-jakarta-sans";
// Tabs opened before deployment can request a removed route bundle.
class ScreenErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error) {
    if (
      !/dynamically imported module|importing a module script|module script failed|preload CSS/i.test(
        error.message,
      )
    )
      return;
    try {
      const key = "hotcollect:last-module-reload";
      const now = Date.now();
      if (now - Number(sessionStorage.getItem(key)) < 60000) return;
      sessionStorage.setItem(key, String(now));
      location.reload();
    } catch {
      // Manual retry remains available when storage is disabled.
    }
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="signin" role="alert">
        <h1>{_t("m_43d0f55b")}</h1>
        <button onClick={() => location.reload()}>{_t("m_30cd1f85")}</button>
      </main>
    );
  }
}

const App = lazy(() => import("./App"));
await initializeLocale();
createRoot(document.getElementById("root")).render(
  <LocaleRoot>
  <ScreenErrorBoundary>
    <Suspense fallback={<p role="status">{_t("m_9696edee")}</p>}>
      <App />
    </Suspense>
  </ScreenErrorBoundary></LocaleRoot>,
);
