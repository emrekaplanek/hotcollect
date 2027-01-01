import { act, fireEvent, screen } from "@testing-library/react-native";
import React from "react";
import CollectionScreen from "@/app/(tabs)/collection";
import ScanScreen from "@/app/(tabs)/scan";
import Settings from "@/app/settings";
import { UsernameSetup } from "@/screens/gates";
import { RestrictedAccount } from "@/screens/standing";
import * as photo from "@/lib/photo";
import { base, fakeBackend, member, show } from "./helpers";

const settle = (ms = 40) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const picture = { mimeType: "image/jpeg", data: "UEhPVE8=", width: 900, height: 1200 };

test("the first username is saved and the profile is loaded again", async () => {
  const api = fakeBackend(base);
  await show(<UsernameSetup />);
  fireEvent.changeText(screen.getByPlaceholderText("@kullanici-adi"), " @ali-34 ");
  fireEvent.press(screen.getByText("Devam et"));
  await settle();
  expect(api.sent("PUT", "/community/mine/username")[0].body).toEqual({ username: "ali-34" });
  expect(api.sent("GET", "/community/mine").length).toBeGreaterThan(1);
});
test("a restricted account sends one appeal and can check its status again", async () => {
  const status = { account: { account_status: "Suspended", status_reason: "Neden" }, appeal: { canSubmit: true }, appeals: [] };
  const api = fakeBackend({ ...base, "GET /session": { ...member, accountStatus: "Suspended" }, "GET /access/status": status });
  await show(<RestrictedAccount />);
  expect(screen.getByText("Hesabın askıya alınmış")).toBeTruthy();
  expect(api.sent("GET", "/lists")).toHaveLength(0);
  fireEvent.changeText(screen.getByPlaceholderText("Karara neden itiraz ettiğini yaz."), "Yanlış karar");
  fireEvent.press(screen.getByText("İtiraz gönder"));
  fireEvent.press(screen.getByText("İtiraz gönder"));
  await settle();
  expect(api.sent("POST", "/access/appeals")).toHaveLength(1);
  const before = api.sent("GET", "/session").length;
  fireEvent.press(screen.getByText("Hesap durumunu kontrol et"));
  await settle();
  expect(api.sent("GET", "/session")).toHaveLength(before + 1);
});
test("variants with the same product code stay separate in the collection", async () => {
  const item = (n: number, body_color: string) => ({ id: "c" + n, variant_id: "v" + n, quantity: 1, catalog: { title: "'68 COPO Camaro", sku: "CFH97", body_color } });
  fakeBackend({ ...base, "GET /collection": { items: [item(1, "Kırmızı"), item(2, "Mavi")], total: 2 }, "GET /collection/facets": {} });
  await show(<CollectionScreen />);
  await settle();
  expect(screen.getAllByText("'68 COPO Camaro")).toHaveLength(2);
  expect(screen.getByText("Kırmızı")).toBeTruthy();
  expect(screen.getByText("Mavi")).toBeTruthy();
});
describe("loose scan", () => {
  const open = async () => {
    jest.spyOn(photo, "pickPhoto").mockResolvedValue(picture);
    await show(<ScanScreen />);
    fireEvent.press(screen.getAllByText("Galeriden Yükle")[1]);
    await settle();
    fireEvent.press(screen.getByText("Anladım, Devam Et"));
    await settle(550);
  };
  const consent = /fotoğraflarımın araç tanıma/;
  test("asks for consent, offers verification when nothing matches, and never turns consent on again", async () => {
    const result = { id: "a1", result: { ai: { isMock: true, features: {} }, matches: [] } };
    const api = fakeBackend({ ...base, "POST /recognitions": result, "POST /verifications": { id: "r" } });
    await open();
    // The box starts empty: the first scan stays on the device and says what AI needs.
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    fireEvent.press(screen.getByText("Analizi Başlat"));
    await settle();
    expect(api.sent("POST", "/recognitions")).toHaveLength(0);
    expect(screen.getByText(/yukarıdaki izni işaretleyip/)).toBeTruthy();
    fireEvent.press(screen.getByText(consent));
    fireEvent.press(screen.getByText("Analizi Başlat"));
    await settle();
    expect(api.sent("POST", "/recognitions")[0].body).toMatchObject({ scanType: "Loose", aiConsent: true });
    expect(screen.getByText("AI taraması yapılmadı · Demo sonucu")).toBeTruthy();
    fireEvent.press(screen.getByText("Hiçbiri · Doğrulama Talebi Oluştur"));
    await settle();
    expect(api.sent("POST", "/verifications")[0].body).toEqual({ analysisId: "a1", description: "" });
    fireEvent.press(screen.getByText(consent));
    fireEvent.press(screen.getAllByText("Galeriden Yükle")[1]);
    await settle();
    expect(screen.queryByText("Katalog adayları")).toBeNull();
    fireEvent.press(screen.getByText("Analizi Başlat"));
    await settle();
    expect(api.sent("POST", "/recognitions")).toHaveLength(1);
  });
});
test("saving the profile keeps the fields that have no control", async () => {
  const mine = { username: "test", generated: false, display_name: "Test", slug: "eski", share_activity: true, public: true, version: 4, featured: ["v1"] };
  const api = fakeBackend({ ...base, "GET /community/mine": mine, "GET /community/spaces": { items: [] }, "GET /community/blocks": [], "GET /my-photos": [], "GET /hot-points/history": { items: [] } });
  await show(<Settings />);
  await settle();
  fireEvent.press(screen.getByText("Tercihleri kaydet"));
  await settle();
  expect(api.sent("PUT", "/community/mine")[0].body).toMatchObject({ slug: "eski", shareActivity: true, version: 4, featured: ["v1"], showCollection: false });
});
