import { act, fireEvent, screen } from "@testing-library/react-native";
import React from "react";
import { router } from "expo-router";
import AdminHome from "@/app/admin/index";
import Notifications from "@/app/notifications";
import Stats from "@/app/stats";
import { AccessScreen } from "@/screens/access";
import { DeleteAccount } from "@/screens/delete-account";
import { ProblemsScreen, ReportProblem } from "@/screens/problems";
import { ScansScreen } from "@/screens/scans";
import { profileForm } from "@/screens/profile-settings";
import { Sessions } from "@/screens/sessions";
import { TopicCard } from "@/screens/social";
import { base, fakeBackend, member, show } from "./helpers";

const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 30))));
beforeEach(() => jest.clearAllMocks());

test("a moderator sees only the community queue, a member sees no admin links", async () => {
  fakeBackend({ ...base, "GET /session": { ...member, moderator: true, permissions: ["ModerationReview"] } });
  const view = await show(<AdminHome />);
  expect(screen.getByText("Topluluk moderasyonu")).toBeTruthy();
  expect(screen.queryByText("Araç ve fotoğraf doğrulama")).toBeNull();
  expect(screen.queryByText("Teknik sorun bildirimleri")).toBeNull();
  view.unmount();
  fakeBackend(base);
  await show(<AdminHome />);
  expect(screen.queryByText("Topluluk moderasyonu")).toBeNull();
});
test("the founder account offers no restriction or role action", async () => {
  const user = { public_id: "1", account_status: "Active", role: "Admin", active: true };
  fakeBackend({ ...base, "GET /session": { ...member, admin: true, owner: true }, "GET /access/appeals": [], "GET /access/users": { total: 2, items: [{ ...user, display_name: "Kurucu", protected_owner: true }, { ...user, public_id: "2", display_name: "Diğer" }] } });
  await show(<AccessScreen />);
  expect(screen.getByText("Kurucu Admin · Korunan hesap")).toBeTruthy();
  expect(screen.getAllByText("Pasife al")).toHaveLength(1);
  expect(screen.getAllByText("Admin yetkileri")).toHaveLength(1);
});
test("a notification opens its own target", async () => {
  const id = "11111111-2222-3333-4444-555555555555";
  fakeBackend({ ...base, "GET /community/notices": { items: [{ id: "n", message: "Yanıt geldi", created_at: "2026-01-01T00:00:00Z", destination: "#community?topic=" + id }] }, "GET /notifications": [] });
  await show(<Notifications />);
  fireEvent.press(screen.getByText("Görüntüle"));
  expect(router.push).toHaveBeenCalledWith("/topic/" + id);
});
test("a chart bar opens the filtered collection and unknown spending is not zero", async () => {
  const charts = { brand: [{ label: "Hot Wheels", count: 3 }], year: [], series: [], packaging: [], monthly: [], yearly: [] };
  fakeBackend({ ...base, "GET /statistics": { totals: { physical_count: 3, unpriced: 3 }, spending: [], charts, series: [] } });
  await show(<Stats />);
  expect(screen.getByText("Henüz alış fiyatı girilmedi.")).toBeTruthy();
  fireEvent.press(screen.getByText("Marka dağılımı"));
  fireEvent.press(screen.getByText("Hot Wheels"));
  const target = decodeURIComponent((router.navigate as jest.Mock).mock.calls[0][0]);
  expect(target).toContain("/collection?f=stat=brand&value=Hot%20Wheels");
});
test("a fast second tap on like sends one request", async () => {
  const api = fakeBackend(base);
  await show(<TopicCard post={{ id: "p", title: "Konu", body: "Metin", likes: 1, created_at: "2026-01-01T00:00:00Z" }} />);
  fireEvent.press(screen.getByText("1 beğeni"));
  fireEvent.press(screen.getByText("1 beğeni"));
  await settle();
  expect(api.sent("PUT", "/community/content/p/like")).toHaveLength(1);
});
test("another session can be closed, the current one cannot", async () => {
  const at = { created_at: "2026-01-01T00:00:00Z", last_used_at: "2026-01-02T00:00:00Z" };
  const api = fakeBackend({ ...base, "GET /sessions": [{ id: "own", kind: "mobile", device: "iOS uygulaması", current: true, ...at }, { id: "other", kind: "web", device: "", current: false, ...at }] });
  await show(<Sessions />);
  expect(screen.getByText("Bu cihaz")).toBeTruthy();
  expect(screen.getAllByText("Oturumu Sonlandır")).toHaveLength(1);
  fireEvent.press(screen.getByLabelText("Oturumu Sonlandır: Tarayıcı"));
  await settle();
  expect(api.sent("DELETE", "/sessions/").map((c) => c.path)).toEqual(["/sessions/other"]);
});
test("a new profile never shares the collection by default", () => {
  expect(profileForm({})).toMatchObject({ showCollection: false, showCounts: false, showSpending: false, rankSpending: false, commentsEnabled: false });
});
test("the account is deleted only after the typed confirmation", async () => {
  const api = fakeBackend(base);
  await show(<DeleteAccount />);
  fireEvent.press(screen.getByText("Hesabımı Sil"));
  fireEvent.press(screen.getByText("Hesabımı Kalıcı Olarak Sil"));
  fireEvent.changeText(screen.getByLabelText("Onaylamak için HESABIMI SİL yaz"), "sil");
  fireEvent.press(screen.getByText("Hesabımı Kalıcı Olarak Sil"));
  await settle();
  expect(api.sent("POST", "/account/delete")).toHaveLength(0);
  fireEvent.changeText(screen.getByLabelText("Onaylamak için HESABIMI SİL yaz"), "Hesabimi sil ");
  fireEvent.press(screen.getByText("Hesabımı Kalıcı Olarak Sil"));
  await settle();
  expect(api.sent("POST", "/account/delete").map((c) => c.body)).toEqual([{ confirmation: "HESABIMI SİL" }]);
});
test("a problem report goes to the backend and an administrator closes it", async () => {
  const report = fakeBackend({ ...base, "POST /problem-reports": { id: "1", status: "Open" } });
  const view = await show(<ReportProblem />);
  fireEvent.press(screen.getByText("Teknik Sorun Bildir"));
  fireEvent.changeText(screen.getByLabelText("Ne yaparken, ne oldu?"), "Katalog sayfası açılmıyor.");
  fireEvent.press(screen.getByText("Gönder"));
  await settle();
  expect(report.sent("POST", "/problem-reports")[0].body).toMatchObject({ message: "Katalog sayfası açılmıyor.", client: "ios" });
  view.unmount();
  const admin = fakeBackend({ ...base, "GET /session": { ...member, admin: true, permissions: ["ModerationReview"] }, "GET /admin/problem-reports": { total: 1, page: 1, pageSize: 20, items: [{ id: "7", message: "Katalog açılmıyor", client: "android", app_version: "1.0.0", status: "Open", created_at: "2026-12-20T12:00:00Z" }] }, "PUT /admin/problem-reports/7": null });
  await show(<ProblemsScreen />);
  fireEvent.press(screen.getByText("Sonuçlandır"));
  fireEvent.changeText(screen.getByLabelText("Kullanıcıya yanıt (isteğe bağlı)"), "Düzeltildi.");
  fireEvent.press(screen.getAllByText("Sonuçlandır").at(-1)!);
  await settle();
  expect(admin.sent("PUT", "/admin/problem-reports/7")[0].body).toEqual({ resolution: "Düzeltildi." });
});
const scan = { id: "s1", scan_type: "Loose", photo_count: 1, model_name: "Nissan Skyline", created_at: "2026-12-20T12:00:00Z", expires_at: "2027-01-19T12:00:00Z" };
const opened = { ...scan, photos: [{ mimeType: "image/jpeg", data: "AAAA" }], result: { ai: { isMock: false, features: {} }, matches: [] } };
test("a member sees the stored scans, their end date and no way to delete them", async () => {
  const api = fakeBackend({ ...base, "GET /recognitions": { total: 1, page: 1, pageSize: 20, items: [scan] }, "GET /recognitions/s1": opened });
  await show(<ScansScreen />);
  expect(screen.getByText(/2027 tarihinde silinir/)).toBeTruthy();
  fireEvent.press(screen.getByText("Nissan Skyline"));
  await settle();
  expect(screen.getByLabelText("Taranan fotoğraf 1")).toBeTruthy();
  expect(screen.queryByText(/^(Sil|Kaldır)/)).toBeNull();
  expect(api.sent("GET", "/admin/")).toHaveLength(0);
});
test("member scans open only with their own permission, one request per view", async () => {
  const listed = { ...scan, member_name: "Test Koleksiyoncu", username: "test" };
  const routes = { ...base, "GET /admin/scans": { total: 1, page: 1, pageSize: 20, items: [listed] }, "GET /admin/scans/s1": { ...opened, ...listed } };
  const closed = fakeBackend({ ...routes, "GET /session": { ...member, admin: true, permissions: ["ModerationReview"] } });
  const view = await show(<ScansScreen admin />);
  expect(screen.getByText("Bu alan için yönetici yetkisi gerekir.")).toBeTruthy();
  expect(closed.sent("GET", "/admin/scans")).toHaveLength(0);
  view.unmount();
  const api = fakeBackend({ ...routes, "GET /session": { ...member, admin: true, permissions: ["ScansRead"] } });
  await show(<ScansScreen admin />);
  fireEvent.press(screen.getByText("Test Koleksiyoncu · @test"));
  await settle();
  expect(screen.getByLabelText("Taranan fotoğraf 1")).toBeTruthy();
  expect(api.sent("GET", "/admin/scans/s1")).toHaveLength(1);
});
