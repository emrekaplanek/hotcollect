import { act, fireEvent, screen } from "@testing-library/react-native";
import { router, useLocalSearchParams } from "expo-router";
import React from "react";
import CardOcr from "../modules/card-ocr";
import ScanScreen from "@/app/(tabs)/scan";
import Help from "@/app/help";
import Menu from "@/app/menu";
import Pro from "@/app/pro";
import Settings from "@/app/settings";
import Welcome from "@/app/welcome";
import { AdSlot, unitFor } from "@/lib/ads";
import * as photo from "@/lib/photo";
import { writeJson } from "@/lib/storage";
import { base, fakeBackend, member, show } from "./helpers";

// The build made with EXPO_PUBLIC_HIDE_PRO_AND_ADS=1. The ordinary build is covered by membership.test.tsx.
jest.mock("@/lib/config", () => ({ ...jest.requireActual("@/lib/config"), PRO_AND_ADS_HIDDEN: true }));
jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  const router = { push: jest.fn(), navigate: jest.fn(), replace: jest.fn(), back: jest.fn(), setParams: jest.fn() };
  const params = {};
  return { __esModule: true, router, useRouter: () => router, useLocalSearchParams: () => params, usePathname: () => "/", useFocusEffect: (fn: () => void) => React.useEffect(fn, []), Stack: { Screen: () => null },
    Redirect: ({ href }: { href: string }) => React.createElement(Text, null, "redirect:" + href) };
});

const settle = (ms = 60) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const units = { appId: "a", banner: "own-banner", interstitial: "own-full", mode: "live" as const };
const ads = { test: false, android: units, ios: units, placements: { catalog: true, scan: true }, fullScreen: { everyScans: 1, minMinutes: 0, perDay: 9 } };
const standard = { plan: "Standard", aiLimit: 5, aiUsed: 5, aiLeft: 0, hotPoints: 0, subscription: null, stores: { web: false, ios: "pro.yearly", android: "pro.yearly" } };
const session = { ...member, plan: "Standard", ads };
const noPro = () => expect(screen.queryByText(/\bPro\b|₺/)).toBeNull();
const params = useLocalSearchParams() as Record<string, string>;
beforeEach(() => {
  jest.clearAllMocks();
  for (const key of Object.keys(params)) delete params[key];
});

test("no ad is shown even when the server allows real ones", async () => {
  expect(unitFor({ authenticated: true, ads }, "banner", true)).toBeNull();
  expect(unitFor({ authenticated: true, ads }, "interstitial", true)).toBeNull();
  fakeBackend({ ...base, "GET /session": session });
  await show(<AdSlot placement="catalog" />);
  await settle();
  expect(screen.queryByText(/^ad:/)).toBeNull();
});
test("the menu, the settings and the help page do not name Pro", async () => {
  fakeBackend({ ...base, "GET /session": session, "GET /membership": standard, "GET /config": { scanLimit: 5 } });
  for (const page of [<Menu />, <Settings />, <Help />]) {
    const view = await show(page);
    await settle();
    expect(view.toJSON()).toBeTruthy();
    noPro();
    view.unmount();
  }
});
test("an old link to the Pro screen leads home instead of to a price", async () => {
  const api = fakeBackend({ ...base, "GET /session": session, "GET /membership": standard });
  await show(<Pro />);
  expect(screen.getByText("redirect:/")).toBeTruthy();
  expect(api.sent("GET", "/pricing")).toHaveLength(0);
});
test("the widget opens the camera for a Standard member too", async () => {
  Object.assign(params, { type: "Carded", k: "1", from: "widget" });
  fakeBackend({ ...base, "GET /session": session, "GET /membership": standard });
  await show(<ScanScreen />);
  await settle(500);
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getByText("Kartonetli araç")).toBeTruthy();
});
const scanLoose = async () => {
  (CardOcr.recognize as jest.Mock).mockResolvedValue([]);
  await writeJson("hotcollect-guide-Loose", "done");
  jest.spyOn(photo, "pickPhoto").mockResolvedValue({ mimeType: "image/jpeg", data: "UEhPVE8=", width: 900, height: 1200 } as photo.Photo);
  await show(<ScanScreen />);
  fireEvent.press(screen.getAllByText("Galeriden Yükle")[1]);
  await settle();
  fireEvent.press(screen.getByText("Analizi Başlat"));
  await settle();
};
test("with no AI scans left the catalog search is offered instead of Pro", async () => {
  fakeBackend({ ...base, "GET /session": session, "GET /membership": standard });
  await scanLoose();
  expect(screen.getByText("Maalesef fotoğraf çözümlenemedi")).toBeTruthy();
  noPro();
  fireEvent.press(screen.getByText("Katalogda ara"));
  expect(router.navigate).toHaveBeenCalledWith("/catalog");
});
test("the server's own advice to buy Pro is not repeated", async () => {
  await writeJson("hotcollect-ai-trial-consent", true);
  fakeBackend({ ...base, "GET /session": session, "GET /membership": { ...standard, aiLeft: 1 }, "POST /recognitions": { error: "Pro ile sınırsız tarayabilirsin.", code: "pro_required", status: 402 } });
  await scanLoose();
  expect(screen.getByText("Katalogda ara")).toBeTruthy();
  noPro();
});
test("the welcome and help screens say that the app is independent of Mattel", async () => {
  fakeBackend({ ...base, "GET /session": { authenticated: false, google: true } });
  for (const page of [<Welcome />, <Help />]) {
    const view = await show(page);
    expect(screen.getByText(/Mattel ile bağlantısı yoktur/)).toBeTruthy();
    view.unmount();
  }
});
