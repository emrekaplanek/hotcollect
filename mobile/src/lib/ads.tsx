import Constants from "expo-constants";
import React, { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { AdEventType, AdsConsent, BannerAd, BannerAdSize, InterstitialAd, MaxAdContentRating, MobileAds, TestIds } from "react-native-google-mobile-ads";
import { T } from "@/ui/kit";
import { request } from "./api";
import { useApp, type Session } from "./state";
import { readJson, writeJson } from "./storage";

export type Placement = "catalog" | "detail" | "collection" | "scan";
type Units = { appId: string; banner: string; interstitial: string };
export type Ads = {
  test: boolean; android: Units; ios: Units;
  placements: Record<Placement, boolean>;
  fullScreen: { everyScans: number; minMinutes: number; perDay: number };
};
/** Google wants the account's own app ID inside the app. A build without one may show only sample ads. */
const ownAppId = Constants.expoConfig?.extra?.admob?.[Platform.OS] === true;
const options = { requestNonPersonalizedAdsOnly: true };

/** The unit to show, or null. Pro members and administrators receive no ad settings, so they get null everywhere. */
export function unitFor(session: Session | null, kind: "banner" | "interstitial", own = ownAppId): string | null {
  const ads = session?.ads;
  if (!ads) return null;
  if (ads.test) return kind === "banner" ? TestIds.BANNER : TestIds.INTERSTITIAL;
  const unit = (Platform.OS === "ios" ? ads.ios : ads.android)[kind];
  return own && unit ? unit : null;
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
    <View style={{ alignItems: "center", gap: 4 }} accessibilityLabel="Reklam">
      <T kind="small" style={{ alignSelf: "flex-start" }}>Reklam</T>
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
    void ad?.show().catch(() => undefined);
  };
  return { finished, leave };
}
