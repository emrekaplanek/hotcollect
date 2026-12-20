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

test("adding from the catalog keeps the scroll position", async ({ page }) => {
  let catalogCalls = 0;
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() !== "GET") return route.fulfill({ json: {} });
    let json = {};
    if (path.endsWith("/session"))
      json = { authenticated: true, name: "Test", admin: false };
    else if (path.endsWith("/notifications")) json = [];
    else if (path === "/api/v1/lists") json = lists;
    else if (path === "/api/v1/catalog") {
      // A slow refresh is what used to collapse the page to a skeleton.
      if (catalogCalls++) await new Promise((r) => setTimeout(r, 600));
      json = {
        items: Array.from({ length: 30 }, (_, i) => ({
          variant_id: "v" + i,
          catalog: { title: "Araç " + i, release_year: 2024 },
          owned: false,
        })),
        total: 30,
        page: 1,
      };
    }
    return route.fulfill({ json });
  });
  await page.goto("/#catalog");
  const target = page.getByRole("button", {
    name: "Araç 20 koleksiyonuma ekle",
  });
  await target.scrollIntoViewIfNeeded();
  const before = await page.evaluate(() => scrollY);
  expect(before).toBeGreaterThan(300);
  await target.click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Kaydet" })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const wait of [150, 300, 900]) {
    await page.waitForTimeout(wait);
    expect(
      Math.abs((await page.evaluate(() => scrollY)) - before),
    ).toBeLessThan(5);
  }
  expect(Math.abs((await page.evaluate(() => scrollY)) - before)).toBeLessThan(
    5,
  );
});

test("catalog filters take several values and survive a trip to a vehicle", async ({
  page,
}) => {
  const queries = [];
  await setup(page, queries);
  await page.route("**/api/v1/catalog/facets", (route) =>
    route.fulfill({
      json: {
        oem: [{ value: "Nissan" }, { value: "Toyota" }, { value: "Ford" }],
        release_year: [{ value: 2023 }, { value: 2024 }],
      },
    }),
  );
  await page.route("**/api/v1/catalog/v1", (route) =>
    route.fulfill({ json: { ...item, source_url: null } }),
  );
  await page.goto("/#catalog");
  // With no filters the catalog opens shuffled, with a seed kept in the address.
  await expect.poll(() => queries.at(-1)?.sort).toBe("random");
  const seed = queries.at(-1).seed;
  expect(seed).toBeTruthy();
  await expect(page).toHaveURL(new RegExp("seed=" + seed));
  await page.getByRole("button", { name: "Filtreler" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Marka" }).click();
  await dialog.getByRole("checkbox", { name: "Nissan" }).check();
  await dialog.getByRole("checkbox", { name: "Toyota" }).check();
  await expect(dialog.getByRole("button", { name: "Marka" })).toContainText(
    "2 seçili",
  );
  await expect.poll(() => queries.at(-1)?.brand).toBe("Nissan|Toyota");
  await dialog.getByRole("button", { name: "Sonuçları Göster" }).click();
  await expect(page).toHaveURL(/#catalog\?brand=Nissan%7CToyota/);
  const chips = page.locator(".filter-chips button");
  await expect(chips).toContainText(["Nissan", "Toyota"]);

  await page.locator(".vehicle-card").first().click();
  await expect(page).toHaveURL(/#vehicle\/v1/);
  await page.getByRole("link", { name: "Kataloğa dön" }).click();
  await expect(chips).toContainText(["Nissan", "Toyota"]);
  expect(queries.at(-1).brand).toBe("Nissan|Toyota");
  expect(queries.at(-1).seed).toBe(seed);

  await chips.filter({ hasText: "Nissan" }).click();
  await expect(chips).toContainText(["Toyota"]);
  await expect.poll(() => queries.at(-1)?.brand).toBe("Toyota");

  await page.goBack();
  await page.goForward();
  await page
    .locator("nav")
    .getByRole("link", { name: "Katalog" })
    .first()
    .click();
  await expect(chips).toHaveCount(0);
});
