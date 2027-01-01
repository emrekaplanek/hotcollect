import {t as _t} from "./locale-core";
import Constants from "expo-constants";
import React, { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { AdEventType, AdsConsent, AdsConsentPrivacyOptionsRequirementStatus, BannerAd, BannerAdSize, InterstitialAd, MaxAdContentRating, MobileAds, TestIds } from "react-native-google-mobile-ads";
import { T } from "@/ui/kit";
import { request } from "./api";
import { PRO_AND_ADS_HIDDEN } from "./config";
import { useApp, type Session } from "./state";
import { readJson, writeJson } from "./storage";

export type Placement = "home" | "catalog" | "feed" | "detail" | "collection" | "scan";
/** `mode` is the server's decision for this platform. Older servers do not send it. */
type Units = { mode?: "live" | "test" | "off"; appId: string; banner: string; interstitial: string };
export type Ads = {
  test: boolean; android: Units; ios: Units;
  placements: Partial<Record<Placement, boolean>>;
  fullScreen: { everyScans: number; minMinutes: number; perDay: number };
};
/** Google wants the account's own app ID inside the app. A build without one may show only sample ads. */
const ownAppId = Constants.expoConfig?.extra?.admob?.[Platform.OS] === true;
const options = { requestNonPersonalizedAdsOnly: true };

/** The unit to show, or null. Pro members and administrators receive no ad settings, so they get null everywhere. */
export function unitFor(session: Session | null, kind: "banner" | "interstitial", own = ownAppId): string | null {
  const ads = session?.ads;
  if (!ads || PRO_AND_ADS_HIDDEN) return null;
  const mine = Platform.OS === "ios" ? ads.ios : ads.android;
  // A value this app does not know means no ad.
  const mode = mine.mode ?? (ads.test ? "test" : "live");
  if (mode === "test") return kind === "banner" ? TestIds.BANNER : TestIds.INTERSTITIAL;
  return mode === "live" && own && mine[kind] ? mine[kind] : null;
}
const report = (placement: Placement, kind: "impression" | "click") =>
  void request("/ads/events", { platform: Platform.OS, placement, kind }).catch(() => undefined);

let started: Promise<boolean> | null = null;
/** Asks for consent where the law requires it (Google decides by region) and only then starts the ad service. */
const start = () => (started ??= (async () => {
  try {
    await AdsConsent.gatherConsent().catch(() => undefined);
    if (!(await AdsConsent.getConsentInfo()).canRequestAds) return false;
    await MobileAds().setRequestConfiguration({ maxAdContentRating: MaxAdContentRating.G });
    await MobileAds().initialize();
    return true;
  } catch {
    // Ads are optional: the app works the same without them. The next screen tries again.
    started = null;
    return false;
  }
})());

/** Google's own form for changing the advertising choice. It exists only where the law requires it. */
export function useAdPrivacy(): (() => void) | null {
  const { session } = useApp();
  const unit = unitFor(session, "banner");
  const [required, setRequired] = useState(false);
  useEffect(() => {
    if (!unit) return setRequired(false);
    let live = true;
    void start().then(() => AdsConsent.getConsentInfo()).then((i) => live && setRequired(i.privacyOptionsRequirementStatus === AdsConsentPrivacyOptionsRequirementStatus.REQUIRED)).catch(() => undefined);
    return () => void (live = false);
  }, [unit]);
  return required ? () => void AdsConsent.showPrivacyOptionsForm().catch(() => undefined) : null;
}

export function AdSlot({ placement }: { placement: Placement }) {
  const { session } = useApp();
  const unit = session?.ads?.placements?.[placement] ? unitFor(session, "banner") : null;
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!unit) return;
    let live = true;
    void start().then((ok) => live && setReady(ok));
    return () => void (live = false);
  }, [unit]);
  if (!unit || !ready || failed) return null;
  return (
    <View style={{ alignItems: "center", gap: 4 }} accessibilityLabel={_t("m_8e378c7d")}>
      <T kind="small" style={{ alignSelf: "flex-start" }}>{_t("m_8e378c7d")}</T>
      <BannerAd key={unit} unitId={unit} size={BannerAdSize.MEDIUM_RECTANGLE} requestOptions={options} onAdFailedToLoad={() => setFailed(true)} onAdImpression={() => report(placement, "impression")} onAdClicked={() => report(placement, "click")} />
    </View>
  );
}

type Shown = { scans: number; last: number; day: string; count: number };
const KEY = "hotcollect-ad-pace";
/** Whether a full-screen ad may appear after this scan, and what to remember. */
export function pace(old: Shown, rules: Ads["fullScreen"], now: number): { show: boolean; next: Shown } {
  const day = new Date(now).toDateString();
  const count = old.day === day ? old.count : 0;
  const scans = old.scans + 1;
  const show = rules.everyScans > 0 && scans >= rules.everyScans && now - old.last >= rules.minMinutes * 60_000 && count < rules.perDay;
  return { show, next: show ? { scans: 0, last: now, day, count: count + 1 } : { ...old, scans, day, count } };
}
/** Call `finished` when a scan has ended; the ad appears when the member leaves the result, never over it. */
export function useScanAd() {
  const { session } = useApp();
  const waiting = useRef<InterstitialAd | null>(null);
  const finished = async () => {
    const unit = session?.ads?.placements?.scan ? unitFor(session, "interstitial") : null;
    if (!unit || waiting.current) return;
    const old = await readJson<Shown>(KEY, { scans: 0, last: 0, day: "", count: 0 });
    const { show, next } = pace(old, session!.ads!.fullScreen, Date.now());
    if (!show) return void writeJson(KEY, next);
    if (!(await start())) return;
    const ad = InterstitialAd.createForAdRequest(unit, options);
    ad.addAdEventListener(AdEventType.LOADED, () => (waiting.current = ad));
    ad.addAdEventListener(AdEventType.OPENED, () => (report("scan", "impression"), void writeJson(KEY, next)));
    ad.addAdEventListener(AdEventType.CLICKED, () => report("scan", "click"));
    ad.load();
  };
  const leave = () => {
    const ad = waiting.current;
    waiting.current = null;
    // Ads may have been switched off, or the member may have moved to Pro, since this one was loaded.
    if (!session?.ads?.placements?.scan || !unitFor(session, "interstitial")) return;
    void ad?.show().catch(() => undefined);
  };
  return { finished, leave };
}
/** After an administrator saves the ad settings, this phone follows them at once instead of at its next start. */
export function useAdRefresh(version: number | undefined) {
  const { loadSession } = useApp();
  const before = useRef(version);
  useEffect(() => {
    if (before.current !== undefined && version !== undefined && before.current !== version) void loadSession();
    before.current = version ?? before.current;
  }, [version, loadSession]);
}
