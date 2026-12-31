import {percentText} from "../../localization/core.js";
import {systemListKey} from '../../localization/core.js';
import { metadataLabel } from "../../localization/metadata.js";
import englishCommon from "../../localization/en-US/common.json" with { type: "json" };
import {
  browserLanguage,
  normalizeLanguage,
  messageKey,
} from "../../localization/core.js";
import { setLanguageState, setPreferredLanguage } from "./locale-state.js";
let culture = "en-US",
  translate = (key, values, source) => englishCommon[key] ?? source ?? key,
  profile = null,
  explicit = false;
const listeners = new Set();
export const getCulture = () => culture;
export const subscribeLocale = (fn) => (
  listeners.add(fn),
  () => listeners.delete(fn)
);
export function configureLocale(fn) {
  translate = fn;
}
/** @param {import('../../localization/keys').MessageKey} key */
export function t(key, values = {}) {
  return translate(key, values);
}
// Only for existing UI-label dictionaries, never catalogue or member-provided fields.
export function ui(source) {
  return typeof source === "string"
    ? translate(messageKey(source), {}, source)
    : source;
}
export function initialLanguage() {
  if (typeof window === "undefined") return "en-US";
  const url = normalizeLanguage(
    location.pathname.match(/^\/(tr|en)(?:\/|$)/)?.[1],
  );
  if (url) {
    explicit = true;
    return url;
  }
  try {
    const stored = normalizeLanguage(localStorage.getItem("hotcollect-locale"));
    if (stored) return stored;
  } catch {}
  return browserLanguage(navigator.languages || [navigator.language]);
}
export function publishLocale(value, chosen = false) {
  culture = normalizeLanguage(value) || "en-US";
  setLanguageState(culture, chosen);
  explicit ||= chosen;
  listeners.forEach((fn) => fn());
}
export function rememberLocale(value) {
  try {
    localStorage.setItem("hotcollect-locale", value);
  } catch {}
  document.cookie =
    "hc.locale=" +
    encodeURIComponent(value) +
    "; Path=/; SameSite=Lax; Max-Age=31536000" +
    (location.protocol === "https:" ? "; Secure" : "");
}
export function setProfileLocale(value) {
  profile = value;
  setPreferredLanguage(value?.locale);
}
export const getProfileLocale = () => profile;
export const hasExplicitLocale = () => explicit;
export function localNumber(value, options = {}) {
  return new Intl.NumberFormat(culture, options).format(value);
}
export function localDate(value, options = {}) {
  return new Intl.DateTimeFormat(culture, options).format(new Date(value));
}
export function localRelative(value, unit = "day") {
  return new Intl.RelativeTimeFormat(culture, { numeric: "auto" }).format(
    value,
    unit,
  );
}

export const metadata = (kind, value) => metadataLabel(kind, value, culture);

export function listDisplayName(list){const key=systemListKey(list);return key?t(key):list?.name||"";}

export const formatPercent=(value)=>percentText(value,getCulture());
