import { test, expect } from "@playwright/test";
const variant = "00000000-0000-0000-0000-000000000001";
const item = "00000000-0000-0000-0000-0000000000a1";
const lists = [
  {
    id: "00000000-0000-0000-0000-0000000000b1",
    name: "Almak İstediklerim",
    kind: "wishlist",
    count: 1,
  },
  {
    id: "00000000-0000-0000-0000-0000000000b2",
    name: "Favorilerim",
    kind: null,
    count: 0,
  },
];
const catalog = {
  title: "Test Camaro",
  sku: "CFH97",
  release_year: 2015,
  body_color: "Purple",
};
async function setup(page) {
  const writes = [];
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (path.endsWith("/local-images/lookup"))
      return route.fulfill({ json: {} });
    if (req.method() !== "GET") {
      writes.push({
        method: req.method(),
        path,
        body: req.postDataJSON?.() ?? null,
      });
      return route.fulfill({ status: 204 });
    }
    let json = {};
    if (path === "/api/v1/catalog") json = { items: [], total: 0, page: 1 };
    else if (path.endsWith("/notifications")) json = [];
    else if (path.endsWith("/session"))
      json = { authenticated: true, name: "Test", admin: false, mock: false };
    else if (path === "/api/v1/lists") json = lists;
    else if (
      path === "/api/v1/collection" &&
      new URL(req.url()).searchParams.get("rarity")
    )
      json = {
        items: [
          {
            id: item,
            variant_id: variant,
            catalog: {
              ...catalog,
              title: "Rare Camaro",
              rarity: "Treasure Hunt",
            },
            quantity: 1,
          },
        ],
        total: 1,
        page: 1,
      };
    else if (path === "/api/v1/collection")
      json = {
        items: [{ id: item, variant_id: variant, catalog, quantity: 2 }],
        total: 1,
        page: 1,
      };
    else if (path.endsWith("/statistics"))
      json = {
        totals: { physical_count: 2, variant_count: 1, completed_series: 0 },
      };
    else if (path === `/api/v1/lists/${lists[0].id}/items`)
      json = {
        list: lists[0],
        items: [{ variant_id: variant, catalog, owned: false }],
        total: 1,
        page: 1,
      };
    return route.fulfill({ json });
  });
  return writes;
}
test("collection item is removed or moved to a list after confirmation", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto("/#collection");
  await page
    .getByRole("button", { name: "Test Camaro koleksiyondan çıkar" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("2 fiziksel kopyanın");
  await dialog.getByRole("button", { name: "Koleksiyondan Çıkar" }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes.at(-1)).toMatchObject({
    method: "DELETE",
    path: `/api/v1/collection/${item}`,
  });
  // Moving is offered from the remove dialog; the card keeps only + and the trash icon.
  await expect(
    page.getByRole("button", { name: "Test Camaro listeye taşı" }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Test Camaro koleksiyondan çıkar" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Bunun yerine bir listeye taşı" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Favorilerim/ })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(writes.at(-1)).toMatchObject({
    method: "POST",
    path: `/api/v1/collection/${item}/move`,
    body: { targetListId: lists[1].id },
  });
});
test("list item moves to another list, never to the same one", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto(`/#lists/${lists[0].id}`);
  await page
    .getByRole("button", { name: "Test Camaro başka listeye taşı" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("button", { name: /Almak İstediklerim/ }),
  ).toHaveCount(0);
  await dialog.getByRole("button", { name: /Favorilerim/ }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes.at(-1)).toMatchObject({
    method: "POST",
    path: `/api/v1/lists/${lists[0].id}/items/${variant}/move`,
    body: { targetListId: lists[1].id },
  });
});

test("rare vehicle card opens the matching vehicles with photos and details", async ({
  page,
}) => {
  await setup(page);
  const lookups = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/v1/collection?"))
      lookups.push(new URL(r.url()).searchParams.get("rarity"));
  });
  await page.goto("/#home");
  await page.getByRole("link", { name: /Nadir araç/ }).click();
  await expect(page).toHaveURL(/#collection\?rarity=rare$/);
  await expect(
    page.getByRole("heading", { name: "Rare Camaro" }),
  ).toBeVisible();
  await expect(page.getByLabel("Nadirlik filtresi")).toHaveValue("rare");
  expect(lookups).toContain("rare");
});
