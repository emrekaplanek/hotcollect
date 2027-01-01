import { act, fireEvent, screen } from "@testing-library/react-native";
import * as camera from "expo-camera";
import React from "react";
import { Linking } from "react-native";
import { CameraModal } from "@/screens/camera";
import { PostComposer } from "@/screens/composer";
import { ReportPerson } from "@/screens/problems";
import { Forum } from "@/screens/social";
import { writeJson } from "@/lib/storage";
import { base, fakeBackend, show } from "./helpers";

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));
const ACCEPT = /kabul ediyorum/;
beforeEach(async () => {
  jest.clearAllMocks();
  await writeJson("hotcollect-community-rules-me", false);
});

test("nothing is posted before the rules are accepted, and the next post does not ask again", async () => {
  const api = fakeBackend({ ...base, "GET /community/categories": [] });
  const write = async () => {
    fireEvent.changeText(screen.getByLabelText("Başlık"), "Rafım");
    fireEvent.changeText(screen.getByLabelText("Ne paylaşmak istersin?"), "Yeni rafım hazır.");
  };
  const view = await show(<PostComposer close={() => undefined} />);
  await write();
  fireEvent.press(screen.getByText("Paylaş"));
  await settle();
  expect(api.sent("POST", "/community/content")).toHaveLength(0);
  fireEvent.press(screen.getByText(ACCEPT));
  await settle();
  fireEvent.press(screen.getByText("Paylaş"));
  await settle();
  expect(api.sent("POST", "/community/content")[0].body).toMatchObject({ kind: "Topic", rulesAccepted: true });
  view.unmount();
  await show(<PostComposer close={() => undefined} />);
  expect(screen.queryByText(ACCEPT)).toBeNull();
});
test("a reply needs the rules too", async () => {
  const api = fakeBackend({ ...base, "GET /community/content": { items: [] } });
  await show(<Forum parent="p" />);
  fireEvent.changeText(screen.getByLabelText("Metin"), "Çok güzel.");
  fireEvent.press(screen.getByText("Gönder"));
  await settle();
  expect(api.sent("POST", "/community/content")).toHaveLength(0);
  fireEvent.press(screen.getByText(ACCEPT));
  await settle();
  fireEvent.press(screen.getByText("Gönder"));
  await settle();
  expect(api.sent("POST", "/community/content")[0].body).toMatchObject({ kind: "Reply", parent: "p", rulesAccepted: true });
});
test("a refused camera offers the gallery and the settings and takes no photo", async () => {
  jest.spyOn(camera, "useCameraPermissions").mockReturnValue([{ granted: false, canAskAgain: false }, jest.fn(), jest.fn()] as any);
  const settings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined as any);
  const api = fakeBackend(base);
  const gallery = jest.fn(), close = jest.fn(), capture = jest.fn();
  await show(<CameraModal type="Carded" angle="" capture={capture} close={close} gallery={gallery} />);
  fireEvent.press(screen.getByText("Galeriden Yükle"));
  fireEvent.press(screen.getByText("Ayarları Aç"));
  fireEvent.press(screen.getByLabelText("Kameradan Çık"));
  expect(gallery).toHaveBeenCalledTimes(1);
  expect(settings).toHaveBeenCalledTimes(1);
  expect(close).toHaveBeenCalledTimes(1);
  expect(capture).not.toHaveBeenCalled();
  expect(api.calls.filter((c) => c.method === "POST")).toHaveLength(0);
});
test("a person can be reported with a reason, and the admin list receives it", async () => {
  const api = fakeBackend(base);
  const close = jest.fn();
  await show(<ReportPerson username="ornek" close={close} />);
  fireEvent.press(screen.getByText("Gönder"));
  await settle();
  expect(api.sent("POST", "/problem-reports")).toHaveLength(0);
  fireEvent.changeText(screen.getByLabelText("Gerekçe"), "Uygunsuz ad");
  fireEvent.press(screen.getByText("Gönder"));
  await settle();
  expect(api.sent("POST", "/problem-reports")[0].body.message).toBe("Kullanıcı şikâyeti: @ornek\nUygunsuz ad");
  expect(close).toHaveBeenCalled();
});
test("after the first refusal the camera screen explains itself and can ask again", async () => {
  const ask = jest.fn().mockResolvedValue({ granted: false, canAskAgain: true });
  jest.spyOn(camera, "useCameraPermissions").mockReturnValue([{ granted: false, canAskAgain: true }, ask, jest.fn()] as any);
  fakeBackend(base);
  await show(<CameraModal type="Carded" angle="" capture={jest.fn()} close={jest.fn()} gallery={jest.fn()} />);
  await settle();
  expect(screen.getByText(/Kamera izni verilmedi/)).toBeTruthy();
  expect(screen.getByText("Galeriden Yükle")).toBeTruthy();
  fireEvent.press(screen.getByText("Kamera İznini Ver"));
  await settle();
  expect(ask).toHaveBeenCalledTimes(2);
});
