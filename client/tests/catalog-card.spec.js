import { test, expect } from "@playwright/test";

const lists = [
  { id: "l1", name: "Almak İstediklerim", kind: "wishlist", count: 0 },
  { id: "l2", name: "JDM Serisi", kind: null, count: 0 },
];
const item = {
  variant_id: "v1",
  catalog: { title: "Test Skyline", release_year: 2023, body_color: "Blue" },
  owned: false,
};

async function setup(page) {
  const writes = [];
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() !== "GET") {
      writes.push({ path, body: req.postDataJSON?.() ?? null });
      return route.fulfill({ json: {} });
    }
    let json = {};
    if (path.endsWith("/session"))
      json = { authenticated: true, name: "Test", admin: false };
    else if (path.endsWith("/notifications")) json = [];
    else if (path === "/api/v1/lists") json = lists;
    else if (path === "/api/v1/catalog")
      json = { items: [item], total: 1, page: 1 };
    return route.fulfill({ json });
  });
  return writes;
}

test("catalog card adds to collection and to a chosen list", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto("/#catalog");
  await page
    .getByRole("button", { name: "Test Skyline koleksiyonuma ekle" })
    .click();
  const modal = page.getByRole("dialog");
  await expect(modal).toContainText("Test Skyline");
  await modal.getByRole("button", { name: "Kaydet" }).click();
  await expect(modal).toHaveCount(0);
  expect(
    writes.find((w) => w.path === "/api/v1/collection").body,
  ).toMatchObject({ variantId: "v1", addCopy: false });

  await page
    .getByRole("button", { name: "Test Skyline listelerime ekle" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /JDM Serisi/ })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes.find((w) => w.path === "/api/v1/lists/l2/items").body).toEqual({
    variantId: "v1",
  });
});
