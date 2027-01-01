import React from "react";
import { act, fireEvent, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { changeLanguage } from "@/lib/i18n";
import Scan from "@/app/(tabs)/scan";
import AdminHome from "@/app/admin/index";
import { LegalLinks } from "@/screens/legal";
import { AiConsent } from "@/screens/scan-options";
import { MissingReport } from "@/screens/missing";
import { Steps } from "@/ui/kit";
import * as photo from "@/lib/photo";
import { base, fakeBackend, member, show } from "./helpers";
const pause = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 60));
  });
beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  fakeBackend(base);
  await act(async () => changeLanguage("tr-TR", false, false));
});
afterEach(async () => {
  await act(async () => changeLanguage("tr-TR", false, false));
});
test("underside can be the first photo, one photo is accepted, and adding the other angle sends both without slot metadata", async () => {
  const pick = jest.spyOn(photo, "pickPhoto");
  const api = fakeBackend({
    ...base,
    "GET /membership": { aiLeft: 5, hotPoints: 0 },
    "POST /recognitions": {
      id: "a",
      result: {
        ai: {
          isMock: false,
          features: { modelName: "Jaguar MK1", suggestedAngles: [] },
        },
        matches: [],
      },
    },
  });
  const view = await show(<Scan />);
  fireEvent.press(view.getAllByText("Galeriden Yükle")[1]);
  await pause();
  fireEvent.press(view.getByLabelText("Kapat"));
  await pause();
  expect(view.getByText("İki açı önerilir")).toBeTruthy();
  pick.mockResolvedValueOnce({
    mimeType: "image/jpeg",
    data: "BASE",
    width: 900,
    height: 800,
  });
  fireEvent.press(view.getAllByText("Galeriden Yükle")[1]);
  await pause();
  fireEvent.press(view.getByRole("checkbox"));
  fireEvent.press(view.getByText("Analizi Başlat"));
  await waitFor(() =>
    expect(api.sent("POST", "/recognitions")).toHaveLength(1),
  );
  expect(api.sent("POST", "/recognitions")[0].body.images).toEqual([
    { mimeType: "image/jpeg", data: "BASE" },
  ]);
  expect(
    await view.findByText("Katalogda güvenilir bir eşleşme bulunamadı"),
  ).toBeTruthy();
  pick.mockResolvedValueOnce({
    mimeType: "image/jpeg",
    data: "FRONT",
    width: 900,
    height: 800,
  });
  fireEvent.press(view.getAllByText("Galeriden Yükle")[0]);
  await pause();
  fireEvent.press(view.getByText("Analizi Başlat"));
  await waitFor(() =>
    expect(api.sent("POST", "/recognitions")).toHaveLength(2),
  );
  expect(api.sent("POST", "/recognitions")[1].body.images).toEqual([
    { mimeType: "image/jpeg", data: "BASE" },
    { mimeType: "image/jpeg", data: "FRONT" },
  ]);
  pick.mockRestore();
});
test("the three-line consent expands without granting permission", async () => {
  const changed = jest.fn();
  const view = await show(
    <AiConsent
      text="Google Gemini ile araç tanıma"
      value={false}
      onChange={changed}
    />,
  );
  const body = view.getByText(/Google Gemini ile araç tanıma/);
  expect(body.props.numberOfLines).toBe(3);
  fireEvent.press(view.getByText("Devamını oku"));
  expect(
    view.getByText(/Google Gemini ile araç tanıma/).props.numberOfLines,
  ).toBeUndefined();
  expect(changed).not.toHaveBeenCalled();
  expect(view.getByRole("checkbox").props.accessibilityState.checked).toBe(
    false,
  );
});
test("legal links use English labels in English", async () => {
  fakeBackend(base);
  await act(async () => changeLanguage("en-US", false, false));
  const view = await show(<LegalLinks />);
  expect(view.getByText("Privacy policy")).toBeTruthy();
  expect(view.getByText("Terms of use")).toBeTruthy();
  expect(view.getByText("Personal data notice (KVKK)")).toBeTruthy();
  expect(view.queryByText("Gizlilik politikası")).toBeNull();
});
test("admin tools can be filtered by their visible label", async () => {
  fakeBackend({
    ...base,
    "GET /session": {
      ...member,
      admin: true,
      permissions: ["CatalogManage", "UsersRead"],
    },
  });
  const view = await show(<AdminHome />);
  fireEvent.changeText(
    view.getByLabelText("Yönetim araçlarında ara"),
    "Kullanıcı",
  );
  expect(view.getByText("Kullanıcılar ve planlar")).toBeTruthy();
  expect(view.queryByText("Eksik araç bildirimleri")).toBeNull();
});
test("empty profile-style pagination does not show previous or next", async () => {
  const view = await show(<Steps page={1} more={false} setPage={() => {}} />);
  expect(view.queryByText("Sonraki")).toBeNull();
  expect(view.queryByText("Önceki")).toBeNull();
});
test("a moderation candidate opens all approved photos without making a review decision", async () => {
  const id = "11111111-2222-4333-8444-555555555555",
    variant = "11111111-2222-4333-8444-555555555556";
  const path = "/admin/catalog/missing-vehicles/" + id;
  const item = {
    variant_id: variant,
    catalog: { title: "Jaguar MK1", sku: "ABC12" },
    photo_id: "p1",
    gallery: ["p2"],
  };
  const api = fakeBackend({
    ...base,
    "GET /session": { ...member, admin: true, permissions: ["CatalogManage"] },
    ["GET " + path]: {
      id,
      status: "Open",
      model_name: "Jaguar MK1",
      sku: "ABC12",
      photos: [],
      suggestion: null,
    },
    "GET /catalog": { items: [item] },
    ["GET /catalog/" + variant]: item,
    "GET /local-images/gallery": [],
    "POST /local-images/lookup": {},
  });
  const view = await show(<MissingReport id={id} />);
  fireEvent.press(
    await view.findByLabelText("Jaguar MK1 fotoğraflarını görüntüle"),
  );
  expect(await view.findByText("1 / 2")).toBeTruthy();
  fireEvent.press(view.getByLabelText("Sonraki fotoğraf"));
  expect(view.getByText("2 / 2")).toBeTruthy();
  expect(api.sent("PUT", path + "/review")).toHaveLength(0);
});
