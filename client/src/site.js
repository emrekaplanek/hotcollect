// Public runtime settings from the server. A change in the admin panel reaches open pages without a new build.
import { useSyncExternalStore } from "react";
// Used until the answer arrives and whenever it cannot be read: nothing optional runs.
const SAFE = {
  ready: false,
  ads: "off",
  analytics: null,
  consentVersion: 1,
  scanLimit: null,
  site: { brand: "HotCollect" },
};
const EVERY = 60_000;
let config = SAFE,
  started = false,
  last = 0;
const listeners = new Set();
const publish = (next) => {
  config = next;
  listeners.forEach((l) => l());
};
async function load() {
  last = Date.now();
  try {
    const response = await fetch("/api/v1/config", {
      headers: { "X-HotCollect": "1" },
    });
    if (!response.ok) throw new Error(String(response.status));
    const data = await response.json();
    const next = {
      ready: true,
      ads: ["live", "test"].includes(data.ads) ? data.ads : "off",
      analytics: /^G-[A-Z0-9]+$/.test(data.analytics?.measurementId || "")
        ? data.analytics
        : null,
      consentVersion: Number(data.consentVersion) || 1,
      // Null while unknown; the texts then name no number.
      scanLimit: Number.isInteger(data.scanLimit) ? data.scanLimit : null,
      site: { ...SAFE.site, ...data.site },
    };
    if (JSON.stringify(next) !== JSON.stringify(config)) publish(next);
  } catch {
    // Unreadable settings switch ads and measurement off; the app itself goes on.
    publish({ ...config, ready: true, ads: "off", analytics: null });
  }
}
function start() {
  if (started) return;
  started = true;
  load();
  // This is how quickly the emergency switch reaches a page that is already open.
  setInterval(() => !document.hidden && load(), EVERY);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && Date.now() - last > 15_000) load();
  });
}
export const siteConfig = () => config;
export const refreshSite = load;
export const subscribeSite = (l) => {
  start();
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useSite = () => useSyncExternalStore(subscribeSite, siteConfig);
