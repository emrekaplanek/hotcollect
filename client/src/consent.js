// The visitor's cookie choice. It lives in one first-party cookie, because the server also reads
// it: without consent the page is not even allowed to load Google's scripts.
import { useSyncExternalStore } from "react";
const COOKIE = "hotcollect.consent";
const DAYS = 180;
export const NONE = {
  analytics: false,
  advertising: false,
  preferences: false,
};
// Storage that only remembers a convenience. Everything else the app stores is needed for what the user asked for.
export const PREFERENCE = /^hotcollect-(theme|page-size|guide-)/;

const listeners = new Set();
let current = read();

function read() {
  // Unit tests read these modules without a page.
  const raw = (typeof document === "undefined" ? "" : document.cookie)
    .split("; ")
    .find((c) => c.startsWith(COOKIE + "="))
    ?.slice(COOKIE.length + 1);
  const [version, a, d, p] = (raw || "").split(".");
  if (!/^\d+$/.test(version) || ![a, d, p].every((v) => v === "0" || v === "1"))
    return { version: 0, ...NONE };
  return {
    version: Number(version),
    analytics: a === "1",
    advertising: d === "1",
    preferences: p === "1",
  };
}
export const consent = () => current;
// A choice made for an older version of the texts no longer counts.
export const allows = (kind, version) =>
  current.version === version && current[kind] === true;

export function saveConsent(choice, version) {
  const bit = (v) => (v ? "1" : "0");
  document.cookie =
    `${COOKIE}=${version}.${bit(choice.analytics)}.${bit(choice.advertising)}.${bit(choice.preferences)}` +
    `; Max-Age=${DAYS * 86400}; Path=/; SameSite=Lax` +
    (location.protocol === "https:" ? "; Secure" : "");
  current = read();
  if (!current.preferences) clearPreferences();
  if (!current.analytics) clearAnalytics();
  listeners.forEach((l) => l());
}
function clearPreferences() {
  try {
    for (const key of Object.keys(localStorage))
      if (PREFERENCE.test(key)) localStorage.removeItem(key);
  } catch {
    // Nothing was stored.
  }
}
function clearAnalytics() {
  for (const c of document.cookie.split("; ")) {
    const name = c.split("=")[0];
    if (!/^_ga(_|$)/.test(name)) continue;
    const parts = location.hostname.split(".");
    document.cookie = `${name}=; Max-Age=0; Path=/`;
    for (let i = 0; i < parts.length - 1; i++)
      document.cookie = `${name}=; Max-Age=0; Path=/; Domain=${parts.slice(i).join(".")}`;
  }
}
export const useConsent = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
