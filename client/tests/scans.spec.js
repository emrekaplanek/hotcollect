import { test, expect } from "@playwright/test";

// Synthetic responses only.
const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const scan = { id: "one", scan_type: "Loose", photo_count: 1, model_name: "Nissan <b>Skyline</b>", created_at: "2026-12-20T12:00:00Z", expires_at: "2027-01-19T12:00:00Z" };
async function setup(page, session = {}) {
  const calls = [];
  await page.route("**/api/v1/**", (route) => {
    const r = route.request();
    const url = new URL(r.url());
    const path = url.pathname.replace("/api/v1", "");
    calls.push(`${r.method()} ${path}${url.search}`);
    const own = { member_name: "Test Koleksiyoncu", username: "testkoleksiyoncu" };
    const list = (items) => ({ items, total: items.length, page: 1, pageSize: 20 });
    const detail = { ...scan, photos: [{ mimeType: "image/png", data: pixel }], result: { ai: { isMock: false, features: { modelName: "Skyline" } }, matches: [] } };
    const json = {
      "/session": { authenticated: true, accountStatus: "Active", name: "Test", permissions: [], ...session },
      "/hot-points": { total: 0 },
      "/recognitions": list([scan]),
      "/recognitions/one": detail,
      "/admin/scans": list([{ ...scan, ...own }]),
      "/admin/scans/one": { ...detail, ...own },
    }[path];
    return route.fulfill({ json: json ?? [] });
  });
  return calls;
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("a member sees the stored scans and has no way to delete them", async ({ page }) => {
  const calls = await setup(page);
  await page.goto("/#scans");
  await expect(page.getByRole("heading", { name: "Taramalarım" })).toBeVisible();
  await expect(page.getByText(/yetkili yöneticiler inceleyebilir/)).toBeVisible();
  await expect(page.getByText("19 Oca 2027 tarihinde silinir")).toBeVisible();
  expect(await fits(page)).toBe(true);
  // The recognised name stays text.
  await page.getByRole("button", { name: /Nissan <b>Skyline<\/b>/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByAltText("Taranan fotoğraf 1")).toBeVisible();
  await expect(page.getByRole("button", { name: /^(şimdi )?(sil|kaldır)/i })).toHaveCount(0);
  expect(calls.every((c) => c.startsWith("GET "))).toBe(true);
  expect(calls.some((c) => c.includes("/admin/"))).toBe(false);
});
test("an administrator with the permission opens a member's scan once", async ({ page }) => {
  const calls = await setup(page, { admin: true, permissions: ["ScansRead"] });
  await page.goto("/#admin");
  await page.getByRole("link", { name: "Üye taramaları" }).click();
  await page.getByLabel("Üye ara").fill("test");
  await page.getByRole("button", { name: "Ara", exact: true }).click();
  await page.getByRole("button", { name: /@testkoleksiyoncu/ }).click();
  await expect(page.getByRole("dialog").getByAltText("Taranan fotoğraf 1")).toBeVisible();
  expect(await fits(page)).toBe(true);
  expect(calls).toContain("GET /admin/scans?page=1&q=test");
  expect(calls.filter((c) => c === "GET /admin/scans/one")).toHaveLength(1);
});
test("other administrator permissions do not open member scans", async ({ page }) => {
  const calls = await setup(page, { admin: true, permissions: ["ModerationReview", "UsersRead"] });
  await page.goto("/#admin");
  await expect(page.getByRole("link", { name: "Kullanıcılar" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Üye taramaları" })).toHaveCount(0);
  await page.goto("/#admin-scans");
  await expect(page.getByText("Bu alan için yönetici yetkisi gerekir.")).toBeVisible();
  expect(calls.some((c) => c.includes("/admin/scans"))).toBe(false);
});
