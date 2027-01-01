import { readContentPages } from "../../localization/content.js";
import { legacyMessageKey } from "../../localization/legacy.js";
import React, { useEffect, useState, useSyncExternalStore } from "react";
import i18next from "i18next";
import { Languages, ChevronDown } from "lucide-react";
import { initReactI18next, useTranslation } from "react-i18next";
import { setContentTranslations } from "../../localization/metadata.js";
import manifest from "../../localization/manifest.json";
import {
  normalizeLanguage,
  languages,
  fallbackLanguage,
} from "../../localization/core.js";
import {
  configureLocale,
  getCulture,
  initialLanguage,
  publishLocale,
  rememberLocale,
  subscribeLocale,
  setProfileLocale,
  getProfileLocale,
  hasExplicitLocale,
} from "./locale.js";
const files = import.meta.glob("../../localization/{tr-TR,en-US}/*.json");
const ready = new Set(["common"]);
const pending = new Map();
export const i18n = i18next.createInstance();
const backend = {
  type: "backend",
  init() {},
  read(language, ns, done) {
    const file = files[`../../localization/${language}/${ns}.json`];
    if (!file) return done(null, {});
    file()
      .then((m) => done(null, m.default))
      .catch((e) => done(e, false));
  },
};
export async function prepareLanguage(language, namespaces = [...ready]) {
  for (const ns of namespaces) ready.add(ns);
  await Promise.all(
    namespaces.flatMap((ns) =>
      [language, fallbackLanguage].map((lang) => {
        const key = lang + ":" + ns;
        if (i18n.hasResourceBundle(lang, ns)) return;
        if (!pending.has(key))
          pending.set(
            key,
            (async () => {
              const load = files[`../../localization/${lang}/${ns}.json`];
              const data = load ? (await load()).default : {};
              i18n.addResourceBundle(lang, ns, data, true, true);
            })().catch((e) => {
              pending.delete(key);
              throw e;
            }),
          );
        return pending.get(key);
      }),
    ),
  );
}
export async function initializeLocale() {
  const language = initialLanguage();
  await i18n
    .use(backend)
    .use(initReactI18next)
    .init({
      lng: language,
      supportedLngs: languages.map((l) => l.code),
      fallbackLng: fallbackLanguage,
      load: "currentOnly",
      ns: ["common"],
      defaultNS: "common",
      keySeparator: false,
      interpolation: { escapeValue: false },
      react: { useSuspense: true },
      returnEmptyString: false,
    });
  configureLocale((key, values = {}, source) => {
    if (source && !manifest.keys[key]) {
      const alias = legacyMessageKey(i18n.getDataByLanguage("en-US"), source);
      if (alias) return String(i18n.t(alias, values));
    }
    const ns = manifest.keys[key];
    if (!ns) return source ?? key;
    if (!i18n.hasResourceBundle(getCulture(), ns))
      throw prepareLanguage(getCulture(), [ns]);
    return i18n.t(ns + ":" + key, values);
  });
  publishLocale(language);
}
export function useLocale(namespaces = "common") {
  const ns = Array.isArray(namespaces) ? namespaces : [namespaces];
  ns.forEach((n) => ready.add(n));
  return useTranslation(ns);
}
async function contentLanguage(language) {
  if (!getProfileLocale()?.authenticated) {
    setContentTranslations();
    return;
  }
  try {
    const rows = await readContentPages(async (page) => {
      const response = await fetch(
        "/api/v1/localization/content?culture=" + language + "&page=" + page,
        { headers: { "X-HotCollect": "1", "X-HotCollect-Locale": language } },
      );
      if (!response.ok) throw new Error("Localization unavailable");
      return response.json();
    });
    setContentTranslations(rows);
  } catch {
    setContentTranslations();
  }
}
export async function changeLanguage(
  value,
  { save = true, explicit = true } = {},
) {
  const language = normalizeLanguage(value);
  if (!language) return;
  await prepareLanguage(language);
  await contentLanguage(language);
  await i18n.changeLanguage(language);
  publishLocale(language, explicit);
  rememberLocale(language);
  document.documentElement.lang = language;
  const short = language === "tr-TR" ? "tr" : "en";
  const p = location.pathname;
  // App paths are non-indexable. Public SEO pages retain their server-generated equivalents.
  if (p === "/" || /^\/(tr|en)\/app\/?$/.test(p))
    history.replaceState(
      history.state,
      "",
      `/${short}/app` + location.search + location.hash,
    );
  else if (/^\/(tr|en)\/(u|garaj)\//.test(p))
    history.replaceState(
      history.state,
      "",
      p.replace(/^\/(tr|en)/, "/" + short) + location.search + location.hash,
    );
  if (explicit)
    void import("./analytics.js").then((m) =>
      m.track("language_changed", { language }),
    );
  const profile = getProfileLocale();
  if (save && profile?.authenticated) {
    const response = await fetch("/api/v1/preferences/locale", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-HotCollect": "1",
        "Accept-Language": language,
        "X-HotCollect-Locale": language,
      },
      body: JSON.stringify({
        culture: language,
        version: profile.localeVersion ?? 0,
      }),
    });
    if (!response.ok)
      throw new Error(
        language === "tr-TR"
          ? "Dil bu cihazda değişti; hesapla eşitlenemedi."
          : "Language changed on this device but could not be synced to your account.",
      );
    const saved = await response.json();
    setProfileLocale({ ...profile, ...saved });
  }
}
export const refreshContentTranslations = () =>
  changeLanguage(getCulture(), { save: false, explicit: false });
export async function synchronizeLocale(session) {
  setProfileLocale(session);
  if (session?.authenticated && session.locale && !hasExplicitLocale())
    await changeLanguage(session.locale, { save: false, explicit: false });
  else {
    await contentLanguage(getCulture());
    await i18n.changeLanguage(getCulture());
  }
}
export function LocaleRoot({ children }) {
  const language = useSyncExternalStore(
    subscribeLocale,
    getCulture,
    getCulture,
  );
  useEffect(() => {
    document.documentElement.lang = language;
    const manifest = document.querySelector('link[rel="manifest"]');
    if (manifest)
      manifest.href =
        "/" + (language === "tr-TR" ? "tr" : "en") + "/manifest.webmanifest";
    document.title = i18n.t("common:m_eb61d256");
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = i18n.t("common:m_0c13157e");
  }, [language]);
  useEffect(() => {
    const sync = async () => {
      const p = getProfileLocale();
      if (document.hidden || !p?.authenticated) return;
      try {
        const r = await fetch("/api/v1/preferences/locale", {
          headers: { "X-HotCollect": "1", "Accept-Language": getCulture() },
        });
        if (r.ok) {
          const s = await r.json();
          if ((s.localeVersion ?? 0) > (p.localeVersion ?? 0)) {
            setProfileLocale({ ...p, ...s });
            if (s.locale)
              await changeLanguage(s.locale, { save: false, explicit: false });
          }
        }
      } catch {}
    };
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, []);
  return children;
}
export function LanguagePicker() {
  const language = useSyncExternalStore(
    subscribeLocale,
    getCulture,
    getCulture,
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <span className="language-picker">
      <label className="language-picker-control">
        <Languages size={16} aria-hidden="true" />
        <span className="language-picker-code" aria-hidden="true">
          {languages.find((l) => l.code === language)?.short.toUpperCase()}
        </span>
        <ChevronDown size={12} aria-hidden="true" />
        <span className="sr-only">
          {language === "tr-TR" ? "Dil" : "Language"}
        </span>
        <select
          aria-label={language === "tr-TR" ? "Dil" : "Language"}
          title={languages.find((l) => l.code === language)?.name}
          value={language}
          disabled={busy}
          onChange={async (e) => {
            setBusy(true);
            setError("");
            try {
              await changeLanguage(e.target.value);
            } catch (e) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {languages.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      {error && <small role="alert">{error}</small>}
    </span>
  );
}
