import { act, fireEvent, screen } from "@testing-library/react-native";
import * as Iap from "expo-iap";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import CardOcr from "../modules/card-ocr";
import ScanScreen from "@/app/(tabs)/scan";
import Menu from "@/app/menu";
import Pro from "@/app/pro";
import { AdSlot, pace, unitFor } from "@/lib/ads";
import { toRoute } from "@/lib/links";
import * as photo from "@/lib/photo";
import { writeJson } from "@/lib/storage";
import { AccessScreen } from "@/screens/access";
import { AdsScreen, PlansScreen } from "@/screens/admin-plans";
import { base, fakeBackend, member, show } from "./helpers";

const settle = (ms = 60) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const picture = { mimeType: "image/jpeg", data: "UEhPVE8=", width: 900, height: 1200 } as photo.Photo;
const standard = { plan: "Standard", aiLimit: 5, aiUsed: 5, aiLeft: 0, subscription: null, accountToken: "11111111-2222-4333-8444-555555555555", stores: { web: false, ios: null, android: null } };
const pro = { ...standard, plan: "Pro", aiLeft: null };
const pricing = { amount: 250, listAmount: 350, currency: "TRY", percent: 28, showOldPrice: false, termsUrl: null, privacyUrl: null };
const units = { appId: "a", banner: "own-banner", interstitial: "own-full" };
const ads = { test: true, android: units, ios: units, placements: { catalog: true, detail: true, collection: true, scan: true }, fullScreen: { everyScans: 3, minMinutes: 10, perDay: 4 } };
const says = (text: string) => (CardOcr.recognize as jest.Mock).mockResolvedValue(text ? [{ text, words: text.split(" ").map((t) => ({ text: t, confidence: 95 })) }] : []);
const params = useLocalSearchParams() as Record<string, string>;
beforeEach(() => {
  jest.clearAllMocks();
  for (const key of Object.keys(params)) delete params[key];
});

const openLoose = async () => {
  await writeJson("hotcollect-guide-Loose", "done");
  jest.spyOn(photo, "pickPhoto").mockResolvedValue(picture);
  await show(<ScanScreen />);
  fireEvent.press(screen.getAllByText("Galeriden Yükle")[1]);
  await settle();
  fireEvent.press(screen.getByText("Analizi Başlat"));
  await settle();
};
describe("uncarded scan", () => {
  test("text on the car is read on the phone first and costs no AI scan", async () => {
    says("CFH97");
    const api = fakeBackend({ ...base, "GET /membership": { ...standard, aiLeft: 5, aiUsed: 0 }, "GET /catalog": { items: [{ variant_id: "v1", catalog: { title: "'68 COPO Camaro" } }] } });
    await openLoose();
    expect(screen.getByText("Görsel tarama · Eşleşme bulundu")).toBeTruthy();
    expect(api.sent("POST", "/recognitions")).toHaveLength(0);
    expect(api.sent("POST", "/ocr-diagnostics")[0].body).toMatchObject({ kind: "Loose", outcome: "matched" });
  });
  test("with no scans left an unread photo leads to Pro, and nothing is sent", async () => {
    says("");
    const api = fakeBackend({ ...base, "GET /membership": standard });
    await openLoose();
    expect(screen.getByText("Maalesef fotoğraf çözümlenemedi")).toBeTruthy();
    expect(api.sent("POST", "/recognitions")).toHaveLength(0);
    fireEvent.press(screen.getAllByText("Pro'ya yükselt")[1]);
    expect(router.push).toHaveBeenCalledWith("/pro");
  });
  test("rejecting the phone's results without scans left puts the offer in their place", async () => {
    says("CFH97");
    const api = fakeBackend({ ...base, "GET /membership": standard, "GET /catalog": { items: [{ variant_id: "v1", catalog: { title: "'68 COPO Camaro" } }] } });
    await openLoose();
    fireEvent.press(screen.getByText("Yeniden tara"));
    await settle();
    expect(screen.getByText("Maalesef fotoğraf çözümlenemedi")).toBeTruthy();
    expect(screen.queryByText("Aracını seç")).toBeNull();
    expect(api.sent("POST", "/recognitions")).toHaveLength(0);
  });
  test("the server's own limit answer shows the same offer", async () => {
    says("");
    fakeBackend({ ...base, "GET /membership": { ...standard, aiLeft: 1 }, "POST /recognitions": { error: "Hakkın doldu.", code: "pro_required", status: 402 } });
    await openLoose();
    expect(screen.getByText("Maalesef fotoğraf çözümlenemedi")).toBeTruthy();
  });
  test("a withdrawn permission is remembered and the trial's data use is explained", async () => {
    says("");
    await writeJson("hotcollect-ai-trial-consent", false);
    const api = fakeBackend({ ...base, "GET /session": { ...member, aiTrial: true }, "GET /membership": { ...standard, aiLeft: 5 } });
    await openLoose();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByText(/18 yaşından büyüğüm/)).toBeTruthy();
    expect(api.sent("POST", "/recognitions")).toHaveLength(0);
  });
});
describe("home-screen widget", () => {
  test("its address opens the right scan and nothing else", () => {
    expect(toRoute("hotcollect://scan?type=carded&from=widget")).toMatch(/^\/scan\?type=Carded&k=\d+&from=widget$/);
    expect(toRoute("hotcollect://scan?type=loose&from=widget")).toMatch(/^\/scan\?type=Loose&k=\d+&from=widget$/);
    expect(toRoute("hotcollect://scan?type=other")).toBe("/scan");
  });
  test("a Standard member is led to Pro, a Pro member to the camera", async () => {
    Object.assign(params, { type: "Carded", k: "1", from: "widget" });
    fakeBackend({ ...base, "GET /session": { ...member, plan: "Standard" }, "GET /membership": standard });
    const first = await show(<ScanScreen />);
    await settle(500);
    expect(router.push).toHaveBeenCalledWith("/pro?from=widget");
    first.unmount();
    (router.push as jest.Mock).mockClear();
    fakeBackend({ ...base, "GET /session": { ...member, plan: "Pro" }, "GET /membership": pro });
    await show(<ScanScreen />);
    await settle(500);
    expect(router.push).not.toHaveBeenCalled();
    expect(screen.getByText("Kartonetli araç")).toBeTruthy();
  });
});
describe("ads", () => {
  test("Pro members get none, and a build without its own app ID shows only samples", async () => {
    expect(unitFor({ authenticated: true, ads: null }, "banner")).toBeNull();
    expect(unitFor({ authenticated: true, ads }, "banner")).toBe("test-banner");
    expect(unitFor({ authenticated: true, ads: { ...ads, test: false } }, "banner", false)).toBeNull();
    expect(unitFor({ authenticated: true, ads: { ...ads, test: false } }, "banner", true)).toBe("own-banner");
    fakeBackend({ ...base, "GET /session": { ...member, ads: null } });
    const none = await show(<AdSlot placement="catalog" />);
    expect(screen.queryByText(/^ad:/)).toBeNull();
    none.unmount();
    fakeBackend({ ...base, "GET /session": { ...member, ads } });
    await show(<AdSlot placement="catalog" />);
    await settle();
    expect(screen.getByText("ad:test-banner")).toBeTruthy();
  });
  test("a full-screen ad keeps to the set pace", () => {
    const rules = ads.fullScreen, now = Date.UTC(2026, 11, 28, 9);
    let state = { scans: 0, last: 0, day: "", count: 0 };
    const scan = (at: number) => {
      const { show: shown, next } = pace(state, rules, at);
      state = next;
      return shown;
    };
    expect([scan(now), scan(now), scan(now)]).toEqual([false, false, true]);
    expect([scan(now + 60_000), scan(now + 120_000), scan(now + 180_000)]).toEqual([false, false, false]);
    expect(scan(now + 11 * 60_000)).toBe(true);
    expect(pace({ scans: 9, last: 0, day: new Date(now).toDateString(), count: 4 }, rules, now).show).toBe(false);
    expect(pace({ scans: 9, last: 0, day: "", count: 0 }, { ...rules, everyScans: 0 }, now).show).toBe(false);
  });
});
describe("pricing", () => {
  test("shows the price, what Pro offers and that payment is not open yet", async () => {
    fakeBackend({ ...base, "GET /membership": standard, "GET /pricing": pricing });
    await show(<Pro />);
    await settle();
    expect(screen.getByText(/₺250/)).toBeTruthy();
    expect(screen.getByText("%28 indirim")).toBeTruthy();
    expect(screen.getByText("Lansman indirimi. Lansman sonrası ₺350.")).toBeTruthy();
    expect(screen.getByText("Sınırsız yapay zekâ taraması")).toBeTruthy();
    expect(screen.getByText("Kalan yapay zekâ tarama hakkın: 0/5")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pro'ya yükselt" })).toBeDisabled();
  });
  test("a purchase is finished in the store only after the server accepted it", async () => {
    const product = { id: "pro.yearly", platform: "ios", displayPrice: "₺249,99", price: 249.99, type: "subs" };
    (Iap.fetchProducts as jest.Mock).mockResolvedValue([product]);
    const api = fakeBackend({ ...base, "GET /membership": { ...standard, stores: { web: false, ios: "pro.yearly", android: null } }, "GET /pricing": pricing, "POST /membership/store": { error: "Doğrulanamadı.", status: 400 } });
    await show(<Pro />);
    await settle();
    expect(screen.getByText(/₺249,99 \/ yıl/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Pro'ya yükselt" }));
    await settle();
    expect((Iap.requestPurchase as jest.Mock).mock.calls[0][0].request.apple).toEqual({ sku: "pro.yearly", appAccountToken: standard.accountToken });
    const bought = (Iap.purchaseUpdatedListener as jest.Mock).mock.calls.at(-1)[0];
    await act(async () => bought({ productId: "pro.yearly", purchaseToken: "signed", purchaseState: "purchased" }));
    await settle();
    expect(api.sent("POST", "/membership/store")[0].body).toEqual({ store: "apple", token: "signed" });
    expect(Iap.finishTransaction).not.toHaveBeenCalled();
    fakeBackend({ ...base, "GET /membership": pro, "GET /pricing": pricing, "POST /membership/store": pro });
    await act(async () => bought({ productId: "pro.yearly", purchaseToken: "signed", purchaseState: "purchased" }));
    await settle();
    expect(Iap.finishTransaction).toHaveBeenCalledTimes(1);
  });
  test("the menu offers Pro only to those without it", async () => {
    fakeBackend({ ...base, "GET /membership": standard });
    const first = await show(<Menu />);
    expect(screen.getByText("Pro'ya yükselt")).toBeTruthy();
    first.unmount();
    fakeBackend({ ...base, "GET /membership": pro });
    await show(<Menu />);
    expect(screen.getByText("Pro üyeliğim")).toBeTruthy();
  });
});
describe("administration", () => {
  const owner = { ...member, admin: true, owner: true, plan: "Pro" };
  const user = { public_id: "u1", display_name: "Sentetik Üye", verified_email: "uye@example.test", account_status: "Active", pro: false, plan_source: null, plan_until: null, ai_used: 3, days_used: 12, device_scans: 40, last_day: "2026-12-27", created_at: "2026-11-01T10:00:00Z", vehicles: 81, copies: 90, lists: 2, list_vehicles: 7, access_version: 4 };
  test("users are filtered by plan, show their use and can be moved to Pro", async () => {
    const api = fakeBackend({ ...base, "GET /session": owner, "GET /access/summary": { members: 9, pro: 2, standard: 7 }, "GET /access/users": { items: [user], total: 1 }, "GET /access/appeals": [] });
    await show(<AccessScreen />);
    await settle();
    for (const text of ["3/5", "12", "81 (90 kopya)", "7 (2 liste)"]) expect(screen.getByText(text)).toBeTruthy();
    fireEvent.press(screen.getAllByText("Pro").at(-1)!);
    await settle();
    expect(api.sent("GET", "/access/users").at(-1)!.path).toContain("plan=Pro");
    fireEvent.press(screen.getByText("Pro yap"));
    fireEvent.changeText(screen.getByLabelText("Gerekçe"), "Hediye");
    fireEvent.press(screen.getByText("Kaydet"));
    await settle();
    expect(api.sent("PUT", "/access/users/u1/plan")[0].body).toEqual({ plan: "Pro", reason: "Hediye", version: 4, until: null });
  });
  test("ad settings are saved with their version and as numbers", async () => {
    const value = { enabled: false, testMode: true, catalog: true, detail: true, collection: true, scan: true, everyScans: 3, minMinutes: 10, perDay: 4, web: { clientId: "", slot: "" }, android: units, ios: units };
    const api = fakeBackend({ ...base, "GET /session": owner, "GET /admin/ads": { value, version: 2, days: [{ day: "2026-12-28", impressions: 10, clicks: 1 }], places: [{ platform: "ios", placement: "catalog", impressions: 10, clicks: 1 }] } });
    await show(<AdsScreen />);
    await settle();
    fireEvent.changeText(screen.getByLabelText("Kaç taramada bir?"), "5");
    fireEvent.press(screen.getByText("Kaydet"));
    await settle();
    expect(api.sent("PUT", "/admin/ads")[0].body).toEqual({ value: { ...value, everyScans: 5 }, version: 2 });
  });
  test("a stored secret is never shown, only that it exists", async () => {
    const value = { iyzico: { enabled: false, sandbox: true, planCode: "" }, apple: { enabled: false, bundleId: "", productId: "" }, google: { enabled: false, packageName: "", productId: "" } };
    fakeBackend({ ...base, "GET /session": owner, "GET /admin/pricing": { value: pricing, version: 0 }, "GET /admin/payments": { settings: { value, version: 0, saved: { apiKey: true } }, subscriptions: [] } });
    await show(<PlansScreen />);
    await settle();
    expect(screen.getByLabelText("API anahtarı").props).toMatchObject({ value: "", placeholder: "Kayıtlı · değiştirmek için yaz", secureTextEntry: true });
  });
  test("a member without the permission loads nothing", async () => {
    const api = fakeBackend(base);
    await show(<PlansScreen />);
    expect(screen.getByText("Bu alan için yönetici yetkisi gerekir.")).toBeTruthy();
    expect(api.sent("GET", "/admin")).toHaveLength(0);
  });
});
