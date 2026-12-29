import { test, expect } from "@playwright/test";
import { join } from "node:path";

const id =
  process.env.IMAGE_TEST_READY || "00000000-0000-0000-0000-000000000001";
const order = process.env.IMAGE_TEST_ORDER?.split(",") || [
  "a".repeat(64),
  "b".repeat(64),
];
const broken = "0".repeat(64);
async function setup(page, hashes, photo_id = null) {
  const item = { variant_id: id, photo_id, catalog: { title: "Retro Rig" } };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/session"))
      return route.fulfill({ json: { authenticated: true } });
    if (path.endsWith("/lists")) return route.fulfill({ json: [] });
    if (path.endsWith("/gallery/" + id)) return route.fulfill({ json: hashes });
    if (path.endsWith("/catalog/" + id)) return route.fulfill({ json: item });
    if (path.endsWith(broken) || path.endsWith("/photos/bad"))
      return route.fulfill({ status: 404 });
    const hash = path.split("/").pop();
    if (process.env.IMAGE_TEST_PUBLIC && order.includes(hash))
      return route.fulfill({
        path: join(process.env.IMAGE_TEST_PUBLIC, hash + ".webp"),
        contentType: "image/webp",
      });
    return route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"></svg>',
    });
  });
  await page.goto("/#vehicle/" + id);
  return page.locator(".vehicle-gallery");
}

test("detail photo order, deduplication, swipe, buttons and keys", async ({
  page,
  isMobile,
}) => {
  const region = await setup(page, [...order, order[0]], "approved");
  const current = region.locator('img[aria-hidden="false"]');
  const count = region.locator(".gallery-controls span");
  await expect(count).toHaveText("1 / " + (order.length + 1));
  await expect(current).toHaveAttribute("src", "/api/v1/photos/approved");
  await region.getByRole("button", { name: "Sonraki fotoğraf" }).click();
  await expect(region.getByText("Fotoğrafı Şikâyet Et")).toHaveCount(0);
  for (let i = 0; i < order.length; i++) {
    await expect(current).toHaveAttribute("src", new RegExp(order[i] + "$"));
    await expect
      .poll(() => current.evaluate((el) => el.naturalWidth))
      .toBeGreaterThan(0);
    if (i < order.length - 1) await region.press("ArrowRight");
  }
  await region.press("ArrowRight");
  await expect(count).toHaveText("1 / " + (order.length + 1));
  await region.press("ArrowLeft");
  await expect(current).toHaveAttribute("src", new RegExp(order.at(-1) + "$"));
  await region.press("Home");
  if (isMobile) {
    const session = await page.context().newCDPSession(page);
    const box = await region.locator(".detail-visual").boundingBox();
    const touch = async (type, ratio) =>
      session.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: ratio
          ? [{ x: box.x + box.width * ratio, y: box.y + box.height / 2 }]
          : [],
      });
    await touch("touchStart", 0.8);
    await touch("touchMove", 0.3);
    await touch("touchEnd");
    await expect(count).toHaveText("2 / " + (order.length + 1));
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("one healthy image survives failed photos and hides controls", async ({
  page,
}) => {
  const region = await setup(page, [broken, order[0], order[0]], "bad");
  await expect(region.locator("img")).toHaveCount(1);
  await expect(region.locator("img")).toHaveAttribute(
    "src",
    new RegExp(order[0] + "$"),
  );
  await expect(region.locator("button")).toHaveCount(0);
});

test("empty gallery refreshes and skips corrupt images", async ({ page }) => {
  await page.clock.install();
  const hashes = [];
  const region = await setup(page, hashes);
  await expect(region.getByText("Temsili görsel")).toBeVisible();
  hashes.push(order[0]);
  await page.clock.fastForward(31000);
  await expect(region.locator("img")).toHaveAttribute(
    "src",
    new RegExp(order[0] + "$"),
  );
  await expect(region.locator("button")).toHaveCount(0);
  hashes.splice(0, 1, broken);
  await page.clock.fastForward(31000);
  await expect(region.getByText("Temsili görsel")).toBeVisible();
});

test("extra catalog photos follow the cover and are reported by their own id", async ({
  page,
}) => {
  const region = await setup(page, []);
  let reported;
  await page.route("**/api/v1/catalog/" + id, (route) =>
    route.fulfill({
      json: {
        variant_id: id,
        photo_id: "cover",
        gallery: ["extra"],
        catalog: { title: "Retro Rig" },
      },
    }),
  );
  await page.route("**/api/v1/photos/*/reports", (route) => {
    reported = new URL(route.request().url()).pathname;
    return route.fulfill({ status: 204 });
  });
  await page.reload();
  await expect(region.locator(".gallery-controls span")).toHaveText("1 / 2");
  await region.getByRole("button", { name: "Sonraki fotoğraf" }).click();
  await region.getByRole("button", { name: "Fotoğrafı Şikâyet Et" }).click();
  await page.getByRole("dialog").locator("button.primary, button[type=submit]").last().click();
  await expect.poll(() => reported).toBe("/api/v1/photos/extra/reports");
});
