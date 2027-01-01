import { test, expect } from "@playwright/test";
async function mock(page, { seen = false } = {}) {
  const state = { seen, writes: 0, authenticated: true };
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      p = new URL(r.url()).pathname;
    if (p === "/api/v1/local-images/lookup") return route.fulfill({ json: {} });
    if (r.method() !== "GET") {
      if (p.endsWith("/mine/guide-seen")) {
        state.seen = true;
        state.writes++;
      }
      if (p.endsWith("/logout")) state.authenticated = false;
      return route.fulfill({ status: 204 });
    }
    let json = [];
    if (p.endsWith("/session"))
      json = state.authenticated
        ? { authenticated: true, name: "Sema Test", accountStatus: "Active" }
        : { authenticated: false };
    else if (p === "/api/v1/community/mine")
      json = {
        username: "sema-garaj",
        slug: "sema-garaj",
        generated: false,
        guide_seen: state.seen,
        featured: [],
        public_lists: [],
      };
    else if (p === "/api/v1/statistics")
      json = { totals: { physical_count: 0, variant_count: 0 } };
    else if (p === "/api/v1/catalog" || p === "/api/v1/collection")
      json = { items: [], total: 0, page: 1 };
    return route.fulfill({ json });
  });
  return state;
}
const notice = (page) => page.locator(".guide-notice");
test("rehber bildirimi ilk girişte çıkar, tıklanınca rehberi açar", async ({ page }) => {
  const state = await mock(page);
  await page.goto("/#home");
  await expect(notice(page)).toContainText("Kullanım rehberi");
  // The guide itself no longer takes over the home page.
  await expect(page.locator(".getting-started")).toHaveCount(0);
  const box = await notice(page).boundingBox(),
    view = page.viewportSize();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width);
  expect(box.y).toBeLessThan(view.height / 3);
  await page.screenshot({ path: test.info().outputPath("guide-notice.png") });
  await notice(page).getByRole("link").click();
  await expect(page.locator(".getting-started")).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
  expect(state.writes).toBe(1);
});
test("kapatılan bildirim çıkış ve yeniden girişte gelmez", async ({ page }) => {
  const state = await mock(page);
  await page.goto("/#home");
  await notice(page).getByRole("button").click();
  await expect(notice(page)).toHaveCount(0);
  state.authenticated = false;
  await page.reload();
  await expect(page.locator(".landing-page")).toBeVisible();
  state.authenticated = true;
  await page.reload();
  await expect(page.locator(".app-shell")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(notice(page)).toHaveCount(0);
  expect(state.writes).toBe(1);
});
