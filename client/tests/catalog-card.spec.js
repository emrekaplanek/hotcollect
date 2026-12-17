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

async function setup(page, catalogQueries = []) {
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
    else if (path === "/api/v1/catalog") {
      const p = Object.fromEntries(new URL(req.url()).searchParams);
      catalogQueries.push(p);
      json = {
        items: [item],
        total: catalogQueries.paged ? 630 : 1,
        page: Number(p.page || 1),
      };
    }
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

test("catalog pages are numbered and the page size can be chosen", async ({
  page,
}) => {
  const queries = [];
  queries.paged = true;
  await setup(page, queries);
  await page.goto("/#catalog");
  const pager = page.getByRole("navigation", { name: "Sayfalama" });
  await expect(pager.getByRole("button", { name: "Sayfa 1" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(pager.getByRole("button", { name: "Sayfa 21" })).toBeVisible();
  expect(queries.at(-1).pageSize).toBe("30");
  await pager.getByRole("button", { name: "Sayfa 21" }).click();
  await expect.poll(() => queries.at(-1)?.page).toBe("21");
  await expect(pager.getByRole("button", { name: "Sayfa 19" })).toBeVisible();
  await pager.getByLabel("Sayfa başına").selectOption("100");
  await expect.poll(() => queries.at(-1)?.pageSize).toBe("100");
  expect(queries.at(-1).page).toBe("1");
  await expect(pager.getByRole("button", { name: "Sayfa 7" })).toBeVisible();
  await expect(pager.getByRole("button", { name: "Sayfa 8" })).toHaveCount(0);
  await page.reload();
  await expect.poll(() => queries.at(-1)?.pageSize).toBe("100");
});
