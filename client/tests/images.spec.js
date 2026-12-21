import { test, expect } from "@playwright/test";

test("gallery prioritizes approved images, batches missing ones and recovers", async ({
  page,
}) => {
  const ready =
    process.env.IMAGE_TEST_READY || "00000000-0000-0000-0000-000000000001";
  const missing =
    process.env.IMAGE_TEST_MISSING || "00000000-0000-0000-0000-000000000002";
  const hash = process.env.IMAGE_TEST_HASH || "a".repeat(64);
  const items = [
    ready,
    missing,
    "00000000-0000-0000-0000-000000000003",
    "00000000-0000-0000-0000-000000000004",
  ].map((variant_id, i) => ({
    variant_id,
    id: variant_id,
    catalog: { title: ["Retro Rig", "Mercedes C63", "Approved", "Broken"][i] },
    photo_id: i === 2 ? "approved" : i === 3 ? "broken" : null,
  }));
  const requests = [];
  let failBroken;
  const brokenResponse = new Promise((resolve) => { failBroken = resolve; });
  let error = false;
  await page.clock.install();
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const example = () =>
      route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>',
      });
    if (path.endsWith("/photos/approved")) return example();
    if (path.endsWith("/photos/broken")) {
      await brokenResponse;
      return route.fulfill({ status: 404 });
    }
    if (path.includes("/local-images/gallery/"))
      return route.fulfill({ json: [hash] });
    if (path.endsWith("/lookup")) {
      const ids = route.request().postDataJSON();
      requests.push(ids);
      return route.fulfill({
        json: Object.fromEntries(
          ids.map((id) => [
            id,
            id === missing ? null : error ? "b".repeat(64) : hash,
          ]),
        ),
      });
    }
    if (path.includes("/local-images/")) {
      if (error || !path.includes(ready)) return route.fulfill({ status: 404 });
      if (process.env.IMAGE_TEST_HASH)
        return route.fulfill({
          response: await page.request.get(
            "http://127.0.0.1:8097/" + hash + ".webp",
          ),
        });
      return example();
    }
    const json = path.endsWith("/session")
      ? { authenticated: true, name: "Test" }
      : path.endsWith("/statistics")
        ? { totals: {} }
        : path.endsWith("/lists")
          ? []
          : path.endsWith("/catalog/facets")
            ? {}
            : path.endsWith(ready)
              ? items[0]
              : { items, total: 4 };
    return route.fulfill({ json });
  });
  await page.goto("/#catalog");
  const photos = page.locator(".vehicle-photo img");
  await expect(photos).toHaveCount(4);
  await expect(photos.nth(0)).toHaveAttribute("src", new RegExp(hash));
  await expect
    .poll(() => photos.first().evaluate((el) => el.naturalWidth))
    .toBeGreaterThan(0);
  expect(requests.filter((ids) => ids.includes(ready))).toHaveLength(1);
  // A later failed approved image legitimately starts a second lookup batch.
  failBroken();
  await expect(photos.nth(1)).toHaveAttribute("alt", "Temsili araç görseli");
  await expect(photos.nth(2)).toHaveAttribute("src", "/api/v1/photos/approved");
  await photos.nth(3).scrollIntoViewIfNeeded();
  await expect(photos.nth(3)).toHaveAttribute("alt", "Temsili araç görseli");
  expect(
    requests.some((ids) => ids.includes(ready) && ids.includes(missing)),
  ).toBeTruthy();
  expect(requests.flat()).not.toContain(items[2].variant_id);
  await page.locator(".vehicle-open").first().click();
  await expect(page.locator(".detail-visual img")).toHaveAttribute(
    "src",
    new RegExp(hash),
  );
  error = true;
  const failure = page.waitForResponse(
    (r) => r.url().includes(ready + "/" + "b".repeat(64)) && r.status() === 404,
  );
  await page.goto("/#collection");
  await failure;
  await expect(photos.first()).toHaveAttribute("alt", "Temsili araç görseli");
  await expect
    .poll(() => requests.filter((ids) => ids.includes(ready)).length)
    .toBeGreaterThanOrEqual(2);
  await expect(photos.first()).toHaveAttribute("alt", "Temsili araç görseli");
  error = false;
  await page.clock.fastForward(31000);
  await expect(photos.first()).toHaveAttribute("src", new RegExp(hash));
});
