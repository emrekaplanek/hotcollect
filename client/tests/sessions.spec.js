import { test, expect } from "@playwright/test";

// Synthetic responses only; no real session is listed or ended.
const row = (id, over) => ({ id, kind: "web", device: "Chrome · macOS", created_at: "2026-12-20T09:00:00Z", last_used_at: "2026-12-23T09:00:00Z", current: false, ...over });
test("open sessions can be ended one by one or all at once", async ({ page }) => {
  let list = [row("a", { current: true }), row("b", { device: "Safari · iPhone" }), row("c", { kind: "mobile", device: "" })];
  const calls = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url()).pathname.replace("/api/v1", ""), method = route.request().method();
    if (url.startsWith("/sessions") && method !== "GET") {
      calls.push(method + " " + url);
      list = url.endsWith("revoke-others") ? list.filter((s) => s.current) : list.filter((s) => !url.endsWith("/" + s.id));
      return url.endsWith("revoke-others") ? route.fulfill({ json: { ended: 1 } }) : route.fulfill({ status: 204 });
    }
    const json = url === "/session" ? { authenticated: true, name: "Test" }
      : url === "/sessions" ? list
      : url === "/photo-storage" ? { used: 13002342, limit: 209715200 }
      : url === "/hot-points/history" ? { items: [], page: 1, hasMore: false }
      : url === "/hot-points" ? { total: 0 } : [];
    return route.fulfill({ json });
  });
  await page.goto("/#profile");
  const section = page.getByRole("region", { name: "Açık oturumlar" });
  await expect(section.getByRole("article")).toHaveCount(3);
  await expect(section.getByRole("article").first()).toContainText("Bu cihaz");
  await expect(section.getByRole("article").first().getByRole("button")).toHaveCount(0);
  await expect(page.getByText("12,4 / 200 MB dolu")).toBeVisible();
  for (const button of await section.getByRole("button").all()) expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.SHOT) await section.screenshot({ path: process.env.SHOT + test.info().project.name + ".png" });
  await section.getByRole("button", { name: "Oturumu Sonlandır: Safari · iPhone" }).click();
  await expect(section.getByRole("article")).toHaveCount(2);
  page.once("dialog", (dialog) => dialog.accept());
  await section.getByRole("button", { name: "Diğer Tüm Oturumları Kapat" }).click();
  await expect(section.getByRole("article")).toHaveCount(1);
  await expect(section.getByRole("button")).toHaveCount(0);
  expect(calls).toEqual(["DELETE /sessions/b", "POST /sessions/revoke-others"]);
});
