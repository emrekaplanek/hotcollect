import { act, fireEvent, screen } from "@testing-library/react-native";
import React, { useState } from "react";
import CardOcr from "../modules/card-ocr";
import { CardedScan } from "@/screens/carded-scan";
import { base, fakeBackend, show } from "./helpers";

const photo = { mimeType: "image/jpeg", data: "UEhPVE8=", width: 900, height: 1200 };
const car = { variant_id: "v1", catalog: { title: "'68 COPO Camaro", sku: "CFH97" } };
const says = (text: string) => (CardOcr.recognize as jest.Mock).mockResolvedValue(text ? [{ text, words: text.split(" ").map((t) => ({ text: t, confidence: 95 })) }] : []);
const Host = ({ allow = true }) => {
  const [consent, setConsent] = useState(allow);
  return <CardedScan image={photo} consent={consent} setConsent={setConsent} onBusy={() => undefined} replace={() => undefined} />;
};
const analyze = async (button = "Analizi Başlat") => {
  fireEvent.press(screen.getByText(button));
  await act(async () => void (await new Promise((done) => setTimeout(done, 60))));
};
const photoSent = (calls: { body: any; path: string }[]) => calls.some((c) => JSON.stringify(c.body ?? "").includes(photo.data) || c.path.includes(photo.data));

test("a match read on the device uploads nothing and asks Gemini nothing", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [car] } });
  await show(<Host />);
  await analyze();
  expect(screen.getByText("Bu araç")).toBeTruthy();
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
  expect(photoSent(api.calls)).toBe(false);
  const report = api.sent("POST", "/ocr-diagnostics");
  expect(report).toHaveLength(1);
  expect(report[0].body.outcome).toBe("matched");
  expect(report[0].body.searches).toEqual([{ mode: "sku", status: 200, count: 1 }]);
  expect(JSON.stringify(report[0].body)).not.toContain("CFH97");
  expect(api.sent("GET", "/catalog")[0].path).toContain("ocrSku=CFH97");
});
test("without consent the photo is never sent", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [] } });
  await show(<Host allow={false} />);
  await analyze();
  expect(screen.getByText(/izin kutusunu işaretle/)).toBeTruthy();
  await analyze("Yeniden tara");
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
  expect(photoSent(api.calls)).toBe(false);
});
test("wrong matches can still be looked at by AI once the permission is given", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [car] }, "POST /recognitions": { result: { ai: { isMock: false, features: {} }, matches: [] } } });
  await show(<Host allow={false} />);
  await analyze();
  expect(photoSent(api.calls)).toBe(false);
  fireEvent.press(screen.getByRole("checkbox"));
  await analyze("Yeniden tara");
  expect(api.sent("POST", "/recognitions")).toHaveLength(1);
});
test("without scans left the Pro offer appears even before the permission is given", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [] }, "GET /membership": { plan: "Standard", aiLimit: 5, aiUsed: 5, aiLeft: 0, stores: {} } });
  await show(<Host allow={false} />);
  await analyze();
  expect(screen.getByText("Maalesef fotoğraf çözümlenemedi")).toBeTruthy();
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
});
test("one photo causes at most one Gemini request, even after a failure and a new scan", async () => {
  says("");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [] }, "POST /recognitions": { error: "limit", status: 429 } });
  await show(<Host />);
  await analyze();
  expect(screen.getByText("AI taraması · Kullanım sınırı")).toBeTruthy();
  await analyze("Yeniden tara");
  await analyze("Yeniden tara");
  expect(api.sent("POST", "/recognitions")).toHaveLength(1);
  expect(api.sent("POST", "/recognitions")[0].body).toEqual({ scanType: "Carded", images: [{ mimeType: "image/jpeg", data: photo.data }], aiConsent: true, useHotPoint: false });
});
test("an unreachable catalog does not fall back to Gemini", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { error: "x", status: 400 } });
  await show(<Host />);
  await analyze();
  expect(screen.getByText("Kataloğa ulaşılamadı")).toBeTruthy();
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
});
test("a hard card is read again enlarged and as light print, all on the device", async () => {
  const read = CardOcr.recognize as jest.Mock;
  read.mockReset();
  read.mockImplementation(async (_photo: string, _area: number[], _scale: number, mode: string) => (mode === "light" ? [{ text: "CFH97", words: [{ text: "CFH97", confidence: 95 }] }] : []));
  const api = fakeBackend({ ...base, "GET /catalog": { items: [car] } });
  await show(<Host />);
  await analyze();
  expect(screen.getByText("Bu araç")).toBeTruthy();
  expect(read.mock.calls.map((c) => c[3])).toEqual(["plain", "plain", "plain", "light"]);
  expect(read.mock.calls.every((c) => c[2] >= 1 && c[2] <= 3)).toBe(true);
  expect(photoSent(api.calls)).toBe(false);
});
test("a slow phone stops reading in time and still compares what it read", async () => {
  const read = CardOcr.recognize as jest.Mock;
  read.mockReset();
  const real = Date.now.bind(Date);
  let spent = 0;
  const clock = jest.spyOn(Date, "now").mockImplementation(() => real() + spent);
  read.mockImplementation(async () => {
    spent += 15_000;
    return [{ text: "SCOGPA DI FUES0", words: ["SCOGPA", "DI", "FUES0"].map((text) => ({ text, confidence: 40 })) }];
  });
  const api = fakeBackend({ ...base, "GET /catalog": { items: [car] } });
  await show(<Host />);
  await analyze();
  clock.mockRestore();
  // Label, whole photo and the enlarged step; the last step would start after 60 seconds.
  expect(read).toHaveBeenCalledTimes(4);
  expect(api.sent("GET", "/catalog").map((c) => decodeURIComponent(c.path))).toEqual([expect.stringContaining("ocrLoose=SCOGPA DI FUES0")]);
  expect(screen.getByText("Bu araç")).toBeTruthy();
});
test("a wrong match is looked at again by AI, only when the member asks", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [car] }, "POST /recognitions": { cached: false, result: { ai: { isMock: false, features: {} }, matches: [] } } });
  await show(<Host />);
  expect(screen.queryByText("Görsel tarama")).toBeNull();
  await analyze();
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
  expect(screen.getByText("Bu kez yapay zekâ incelesin")).toBeTruthy();
  await analyze("Yeniden tara");
  expect(api.sent("POST", "/recognitions")).toHaveLength(1);
  expect(screen.getByText("Eşleşme bulunamadı")).toBeTruthy();
});
test("after the free scans a Hot Point pays, and the screen says so first", async () => {
  says("");
  const api = fakeBackend({ ...base, "GET /membership": { plan: "Standard", aiLimit: 5, aiUsed: 5, aiLeft: 0, hotPoints: 2, stores: {} }, "POST /recognitions": { cached: false, result: { ai: { isMock: false, features: {} }, matches: [] } } });
  await show(<Host />);
  expect(screen.getByText(/1 Hot Point kullanılır; 2 puanın var/)).toBeTruthy();
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
  await analyze();
  expect(api.sent("POST", "/recognitions")[0].body.useHotPoint).toBe(true);
});
