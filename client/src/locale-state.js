// Lightweight state for consent-gated analytics and public SSR pages. No UI dictionaries or React dependency.
import { normalizeLanguage } from "../../localization/core.js";
let active = null,
  preferred = null;
export const getCulture = () =>
  active ||
  normalizeLanguage(globalThis.document?.documentElement?.lang) ||
  "en-US";
export const getPreferredLanguage = () => preferred;
export function setLanguageState(value, chosen = false) {
  active = normalizeLanguage(value) || "en-US";
  if (chosen) preferred = active;
}
export function setPreferredLanguage(value) {
  preferred = normalizeLanguage(value);
}
