import { test, expect } from "@playwright/test";

// Synthetic responses only.
async function setup(page, session) {
  const writes = [];
  let open = true;
  await page.route("**/api/v1/**", (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname.replace("/api/v1", "");
    if (r.method() !== "GET") {
      writes.push([r.method(), path, r.postDataJSON()]);
      if (r.method() === "PUT") open = false;
      return r.method() === "PUT"
        ? route.fulfill({ status: 204 })
        : route.fulfill({ json: { id: "new", status: "Open" } });
    }
    const json =
      path === "/session"
        ? { authenticated: true, accountStatus: "Active", name: "Test", permissions: [], ...session }
        : path === "/hot-points"
          ? { total: 0 }
          : path === "/admin/problem-reports"
            ? {
                items: open
                  ? [{ id: "one", message: "Katalog <img src=x onerror=alert(1)> açılmıyor", client: "ios", app_version: "1.0.0", status: "Open", created_at: "2026-12-20T12:00:00Z", reporter_name: "Test Koleksiyoncu" }]
                  : [],
                total: open ? 1 : 0,
                page: 1,
                pageSize: 20,
              }
            : [];
    return route.fulfill({ json });
  });
  return writes;
}
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("a member sends a technical problem from the help page", async ({ page }) => {
  const writes = await setup(page, {});
  await page.goto("/#help");
  await page.getByRole("button", { name: "Teknik Sorun Bildir" }).click();
  const dialog = page.getByRole("dialog");
  const send = dialog.getByRole("button", { name: "Gönder" });
  await dialog.getByRole("textbox").fill("kısa");
  await expect(send).toBeDisabled();
  await dialog.getByRole("textbox").fill("Koleksiyon sayfası açılmıyor.");
  expect(await fits(page)).toBe(true);
  await send.click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([["POST", "/problem-reports", { message: "Koleksiyon sayfası açılmıyor.", client: "web" }]]);
  await expect(page.locator('a[href*="github.com"]')).toHaveCount(0);
});
test("an administrator reads and closes the report", async ({ page }) => {
  const writes = await setup(page, { admin: true, permissions: ["ModerationReview"] });
  await page.goto("/#admin");
  await page.getByRole("link", { name: /Teknik sorun bildirimleri/ }).click();
  // The text stays text: no element is created from it.
  await expect(page.getByText("Katalog <img src=x onerror=alert(1)> açılmıyor")).toBeVisible();
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "Sonuçlandır" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill("Düzeltildi.");
  await page.getByRole("dialog").getByRole("button", { name: "Sonuçlandır" }).click();
  await expect(page.getByText("Bekleyen bildirim yok.")).toBeVisible();
  expect(writes).toEqual([["PUT", "/admin/problem-reports/one", { resolution: "Düzeltildi." }]]);
});
test("a moderator without the admin role sees no problem reports", async ({ page }) => {
  await setup(page, { moderator: true, permissions: ["ModerationReview"] });
  await page.goto("/#admin");
  await expect(page.getByRole("link", { name: /Topluluk moderasyonu/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Teknik sorun bildirimleri/ })).toHaveCount(0);
  await page.goto("/#admin-problems");
  await expect(page.getByText("Bu alan için yönetici yetkisi gerekir.")).toBeVisible();
});
