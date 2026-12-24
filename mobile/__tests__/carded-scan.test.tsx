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
const analyze = async (button = "Fotoğrafı Analiz Et") => {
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
  expect(api.sent("GET", "/catalog")[0].path).toContain("ocrSku=CFH97");
});
test("without consent the photo is never sent", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [] } });
  await show(<Host allow={false} />);
  await analyze();
  await analyze("Gemini ile dene");
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
  expect(photoSent(api.calls)).toBe(false);
});
test("one photo causes at most one Gemini request, even after a failure and a new scan", async () => {
  says("");
  const api = fakeBackend({ ...base, "GET /catalog": { items: [] }, "POST /recognitions": { error: "limit", status: 429 } });
  await show(<Host />);
  await analyze();
  expect(screen.getByText("AI taraması · Kullanım sınırı")).toBeTruthy();
  await analyze();
  await analyze("Gemini ile dene");
  expect(api.sent("POST", "/recognitions")).toHaveLength(1);
  expect(api.sent("POST", "/recognitions")[0].body).toEqual({ scanType: "Carded", images: [{ mimeType: "image/jpeg", data: photo.data }], aiConsent: true });
});
test("an unreachable catalog does not fall back to Gemini", async () => {
  says("CFH97");
  const api = fakeBackend({ ...base, "GET /catalog": { error: "x", status: 400 } });
  await show(<Host />);
  await analyze();
  expect(screen.getByText("Kataloğa ulaşılamadı.")).toBeTruthy();
  expect(api.sent("POST", "/recognitions")).toHaveLength(0);
});
