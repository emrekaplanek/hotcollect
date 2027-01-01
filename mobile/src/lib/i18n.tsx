import { readContentPages } from "../../../localization/content";
import { legacyMessageKey } from "../../../localization/legacy";
import React, { useState, useSyncExternalStore } from "react";
import { Alert, Pressable, Text } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import i18next from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import { setContentTranslations } from "../../../localization/metadata";
import manifest from "../../../localization/manifest.json";
import { languages, normalizeLanguage } from "../../../localization/core";
import en from "../../../localization/en-US/common.json";
import tr from "../../../localization/tr-TR/common.json";
import { resources } from "./locale-resources";
import {
  configureLocale,
  getCulture,
  publishLocale,
  subscribeLocale,
} from "./locale-core";
import { request } from "./api";
import { fonts, radius, space, TOUCH } from "@/ui/theme";
import { Globe2, ChevronDown } from "lucide-react-native";
const loaded = new Set(["common"]);
let profile: {
  authenticated: boolean;
  locale?: string | null;
  localeVersion?: number;
} | null = null;
let explicit = false;
export const i18n = i18next.createInstance();
const backend = {
  type: "backend" as const,
  init() {},
  read(
    language: string,
    ns: string,
    done: (error: unknown, data: Record<string, string> | false) => void,
  ) {
    const load = resources[language + ":" + ns];
    if (!load) return done(null, {});
    load()
      .then((data) => done(null, data))
      .catch((e) => done(e, false));
  },
};
void i18n
  .use(backend)
  .use(initReactI18next)
  .init({
    lng: getCulture(),
    supportedLngs: languages.map((l) => l.code),
    fallbackLng: "en-US",
    load: "currentOnly",
    ns: ["common"],
    defaultNS: "common",
    keySeparator: false,
    interpolation: { escapeValue: false },
    initAsync: false,
    resources: { "en-US": { common: en }, "tr-TR": { common: tr } },
    partialBundledLanguages: true,
    react: { useSuspense: true },
  });
configureLocale((key, values, source) => {
  if (source && !(manifest.keys as Record<string, string>)[key]) {
    const alias = legacyMessageKey(i18n.getDataByLanguage("en-US"), source);
    if (alias) return String(i18n.t(alias, values ?? {}));
  }
  const ns = (manifest.keys as Record<string, string>)[key];
  if (!ns) return source ?? key;
  if (!i18n.hasResourceBundle(getCulture(), ns))
    throw prepare(getCulture(), [ns]);
  return String(i18n.t(ns + ":" + key, values ?? {}));
});
async function prepare(language: string, namespaces = [...loaded]) {
  for (const ns of namespaces) loaded.add(ns);
  await Promise.all(
    namespaces.flatMap((ns) =>
      [language, "en-US"].map(async (code) => {
        if (!i18n.hasResourceBundle(code, ns)) {
          const load = resources[code + ":" + ns];
          i18n.addResourceBundle(
            code,
            ns,
            load ? await load() : {},
            true,
            true,
          );
        }
      }),
    ),
  );
}
export function useLocale(namespaces: string | string[] = "common") {
  for (const ns of Array.isArray(namespaces) ? namespaces : [namespaces])
    loaded.add(ns);
  return useTranslation(namespaces);
}
export async function changeLanguage(
  value: string,
  save = true,
  chosen = true,
) {
  const language = normalizeLanguage(value);
  if (!language) return;
  await prepare(language);
  if (profile?.authenticated) {
    try {
      const rows = await readContentPages((page) =>
        request("/localization/content?culture=" + language + "&page=" + page),
      );
      setContentTranslations(rows);
    } catch {
      setContentTranslations();
    }
  } else setContentTranslations();
  await i18n.changeLanguage(language);
  publishLocale(language);
  explicit ||= chosen;
  await AsyncStorage.setItem("hotcollect-locale", language);
  if (save && profile?.authenticated) {
    const saved = await request<{ locale: string; localeVersion: number }>(
      "/preferences/locale",
      { culture: language, version: profile.localeVersion ?? 0 },
      "PUT",
    );
    profile = { ...profile, ...saved };
  }
}
export const refreshContentTranslations = () =>
  changeLanguage(getCulture(), false, false);
export async function synchronizeLocale(session: NonNullable<typeof profile>) {
  const previous = profile;
  profile = session;
  if (
    session.authenticated &&
    session.locale &&
    (!explicit || (previous?.authenticated && (session.localeVersion ?? 0) > (previous.localeVersion ?? 0)))
  )
    await changeLanguage(session.locale, false, false);
  else await changeLanguage(getCulture(), false, false);
}
void AsyncStorage.getItem("hotcollect-locale")
  .then((saved) => {
    if (saved && !explicit && !profile?.locale)
      return changeLanguage(saved, false, false);
  })
  .catch(() => {});
export function LanguagePicker({ color, borderColor = color, backgroundColor = "transparent" }: { color: string; borderColor?: string; backgroundColor?: string }) {
  const language = useSyncExternalStore(
    subscribeLocale,
    getCulture,
    getCulture,
  );
  const [busy, setBusy] = useState(false);
  const choose = async (value: string) => {
    setBusy(true);
    try {
      await changeLanguage(value);
    } catch {
      Alert.alert(
        language === "tr-TR"
          ? "Dil tercihi eşitlenemedi"
          : "Language could not be synced",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={language === "tr-TR" ? "Dil" : "Language"}
      accessibilityValue={{text:languages.find(l=>l.code===language)?.name}}
      accessibilityState={{disabled:busy, busy}}
      disabled={busy}
      style={{
        minWidth: 76,
        minHeight: TOUCH,
        flexDirection: "row",
        gap: 6,
        paddingHorizontal: space.s,
        borderWidth: 1,
        borderColor,
        backgroundColor,
        borderRadius: radius.m,
        opacity: busy ? 0.6 : 1,
        alignItems: "center",
        justifyContent: "center",
      }}
      onPress={() =>
        Alert.alert(language === "tr-TR" ? "Dil" : "Language", undefined, [
          ...languages.map((l) => ({
            text: l.name,
            onPress: () => {
              void choose(l.code);
            },
          })),
          { text: language === "tr-TR" ? "İptal" : "Cancel", style: "cancel" },
        ])
      }
    >
      <Globe2 size={14} color={color} accessible={false} />
      <Text style={{ color, fontFamily: fonts.bold }}>
        {language === "tr-TR" ? "TR" : "EN"}
      </Text>
      <ChevronDown size={14} color={color} accessible={false} />
    </Pressable>
  );
}
