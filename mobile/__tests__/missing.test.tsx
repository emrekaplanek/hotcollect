import { act, fireEvent, screen } from "@testing-library/react-native";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import CardOcr from "../modules/card-ocr";
import AdminHome from "@/app/admin/index";
import { toRoute } from "@/lib/links";
import * as photo from "@/lib/photo";
import { CardedScan } from "@/screens/carded-scan";
import { MissingReport, MissingScreen } from "@/screens/missing";
import { base, fakeBackend, member, show } from "./helpers";

const ID = "11111111-2222-4333-8444-555555555555";
const picture = { mimeType: "image/jpeg", data: "UEhPVE8=", width: 900, height: 1200 };
const settle = (ms = 60) => act(async () => void (await new Promise((done) => setTimeout(done, ms))));
const press = async (name: string | RegExp) => (fireEvent.press(screen.getByRole("button", { name })), settle());
const Host = () => {
  const [consent, setConsent] = useState(true);
  return <CardedScan image={picture} consent={consent} setConsent={setConsent} onBusy={() => undefined} replace={() => undefined} />;
};
const admin = { ...member, admin: true, permissions: ["CatalogManage"] };
const report = { id: ID, packaging: "Carded", sku: "JKL02", model_name: "Supra", note: "Marketten", share_consent: false, client: "ios", app_version: "1.0", status: "Open", created_at: "2026-12-29T12:00:00Z", reporter_name: "Uye", suggestion: null, photos: [{ id: "p1", from_member: true }, { id: "p2", from_member: false }] };
const path = `/admin/catalog/missing-vehicles/${ID}`;

test("a car AI names but the catalog lacks is reported with that name; both permissions are required", async () => {
  (CardOcr.recognize as jest.Mock).mockResolvedValue([]);
  const api = fakeBackend({ ...base, "GET /catalog": { items: [] }, "POST /recognitions": { cached: false, result: { ai: { isMock: false, features: { modelName: "Fiat 500 Topolino", productCode: null } }, matches: [] } }, "POST /missing-vehicles": { id: ID } });
  await show(<Host />);
  await press("Analizi Başlat");
  expect(screen.getByText(/Katalogda güvenilir bir eşleşme bulunamadı/)).toBeTruthy();
  await press("Hemen bildir");
  expect(screen.getByLabelText("Araç adı").props.value).toBe("Fiat 500 Topolino");
  fireEvent.changeText(screen.getByLabelText("Araç adı"), "Fiat 500 Topolino (1936)");
  fireEvent.press(screen.getByText(/yöneticilerin incelemesine/));
  await press("Bildir");
  expect(api.sent("POST", "/missing-vehicles")).toHaveLength(0);
  fireEvent.press(screen.getByText(/katalogda herkese/));
  await press("Bildir");
  expect(api.sent("POST", "/missing-vehicles")[0].body).toMatchObject({ packaging: "Carded", modelName: "Fiat 500 Topolino (1936)", reviewConsent: true, shareConsent: true, images: [{ mimeType: "image/jpeg", data: picture.data }] });
  expect(api.sent("POST", "/recognitions")).toHaveLength(1);
});
test("Gemini runs only on the administrator's button; typed values stay and approval sends the chosen photo", async () => {
  const suggestion = { isMock: false, notes: [], fields: { title: { value: "Toyota Supra", basis: "photo" }, release_year: { value: 2026, basis: "knowledge" } } };
  const api = fakeBackend({ ...base, "GET /session": admin, "GET /catalog": { items: [] }, [`GET ${path}`]: report, [`POST ${path}/evaluate`]: suggestion, [`PUT ${path}/review`]: { variantId: "v9" } });
  await show(<MissingReport id={ID} />);
  await settle();
  expect(api.calls.filter((c) => c.method !== "GET")).toHaveLength(0);
  fireEvent.changeText(screen.getByLabelText("Araç adı"), "Toyota Supra GR");
  await press("Gemini ile değerlendir");
  expect(api.sent("POST", `${path}/evaluate`)).toHaveLength(1);
  expect(screen.getByLabelText("Araç adı").props.value).toBe("Toyota Supra GR");
  expect(screen.getByLabelText("Çıkış yılı").props.value).toBe("2026");
  // The member did not allow publishing the first photo.
  expect(screen.getByRole("checkbox", { name: "Fotoğraf 1: katalogda göster" })).toBeDisabled();
  fireEvent.press(screen.getByRole("checkbox", { name: "Fotoğraf 2: katalogda göster" }));
  fireEvent.press(screen.getByRole("checkbox", { name: /Bilgileri kontrol ettim/ }));
  expect(screen.getByRole("button", { name: "Onayla ve kataloğa ekle" })).toBeDisabled();
  fireEvent.press(screen.getByRole("checkbox", { name: /Seçtiğim 1 fotoğraf/ }));
  await press("Onayla ve kataloğa ekle");
  await press("Kataloğa ekle");
  const body = api.sent("PUT", `${path}/review`)[0].body;
  expect(body).toMatchObject({ decision: "Approved", photos: ["p2"], confirmed: true, photosConfirmed: true });
  expect(body.catalog).toMatchObject({ title: "Toyota Supra GR", sku: "JKL02", release_year: 2026, body_color: null });
  expect(useRouter().replace).toHaveBeenCalledWith("/vehicle/v9");
});
test("an administrator adds an extra photo", async () => {
  jest.spyOn(photo, "pickPhoto").mockResolvedValue(picture);
  const api = fakeBackend({ ...base, "GET /session": admin, "GET /catalog": { items: [] }, [`GET ${path}`]: report, [`POST ${path}/photos`]: { id: "p2" } });
  await show(<MissingReport id={ID} />);
  await settle();
  await press("Ek fotoğraf ekle");
  expect(api.sent("POST", `${path}/photos`)[0].body).toEqual({ image: { mimeType: "image/jpeg", data: picture.data } });
  expect(screen.getByRole("checkbox", { name: "Fotoğraf 2: katalogda göster" })).toBeChecked();
});
test("without the catalog permission nothing is asked; with it the panel shows what waits", async () => {
  const none = fakeBackend({ ...base, "GET /session": { ...admin, permissions: [] } });
  const first = await show(<MissingScreen />);
  expect(screen.getByText(/katalog yönetme yetkisi/)).toBeTruthy();
  expect(none.sent("GET", "/admin")).toHaveLength(0);
  first.unmount();
  fakeBackend({ ...base, "GET /session": admin, "GET /admin/catalog/missing-vehicles": { items: [], total: 3, page: 1, pageSize: 20 } });
  await show(<AdminHome />);
  await settle();
  expect(screen.getByText("Eksik araç bildirimleri")).toBeTruthy();
  expect(screen.getByText("3 bekliyor")).toBeTruthy();
  expect(toRoute(`#admin-missing/${ID}`)).toBe(`/admin/missing/${ID}`);
  expect(toRoute("#admin-missing")).toBe("/admin/missing");
});
