import { test, expect } from "@playwright/test";
// Synthetic responses only. No database writes, manufacturer downloads or AI calls.
const id = (n) => "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const car = (n, title, owned = true) => ({
  variant_id: id(n),
  owned,
  quantity: owned ? 1 : 0,
  photo_id: "photo-" + n,
  catalog: {
    title,
    sku: "SAME1",
    series_name: "Silver Anniversary",
    release_year: 2026,
    segment: "Silver Series",
    body_color: "Black",
    scale: "1/64",
  },
});
async function setup(
  page,
  { series = true, others = true, missingScope = false } = {},
) {
  const current = car(1, "Toyota Supra"),
    other = car(2, "Audi TT"),
    twin = car(3, "Audi TT"),
    absent = car(4, "Missing Car", false);
  if (!series) delete current.catalog.series_name;
  if (missingScope) {
    delete current.catalog.release_year;
    current.catalog.segment = null;
  }
  const calls = [];
  await page.route("**/*", (r) =>
    [
      "localhost",
      "127.0.0.1",
      new URL(process.env.HOTCOLLECT_URL || "http://localhost:3000").hostname,
    ].includes(new URL(r.request().url()).hostname)
      ? r.fallback()
      : r.abort(),
  );
  await page.route("**/api/v1/**", (r) => {
    const req = r.request(),
      u = new URL(req.url()),
      p = u.pathname.replace("/api/v1", "");
    calls.push({
      path: p,
      query: Object.fromEntries(u.searchParams),
      method: req.method(),
    });
    if (p.startsWith("/photos/"))
      return r.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="200" height="120" fill="orange"/></svg>',
      });
    let data = [];
    if (p === "/session")
      data = {
        authenticated: true,
        name: "Test",
        accountStatus: "Active",
        admin: false,
        permissions: [],
      };
    else if (p === "/community/mine")
      data = { generated: false, username: "tester" };
    else if (p === "/local-images/lookup") data = {};
    else if (p === "/catalog")
      data = {
        items: [current, other, twin, absent],
        total: 4,
        page: 1,
        pageSize: 24,
      };
    else if (p === "/catalog/facets")
      data = {
        oem: [],
        release_year: [],
        series_name: [],
        body_color: [],
        segment: [],
        rarity: [],
      };
    else if (p.startsWith("/catalog/"))
      data =
        [current, other, twin, absent].find(
          (x) => p === "/catalog/" + x.variant_id,
        ) || {};
    else if (p === "/collection")
      data = {
        items: others ? [current, other, twin] : [current],
        total: others ? 3 : 1,
        page: 1,
        pageSize: 7,
      };
    else if (p === "/collection/series/vehicles")
      data = {
        items: [current, other, twin, absent],
        total: 30,
        owned: 3,
        page: Number(u.searchParams.get("page")),
        pageSize: 24,
        verified: false,
      };
    return r.fulfill({ json: data });
  });
  return { calls, current, other };
}
test("series chip opens the complete exact scope; owned variants stay distinct and navigation returns to the same series page", async ({
  page,
}) => {
  const { calls } = await setup(page);
  await page.goto("/tr/app#vehicle/" + id(1));
  const chip = page.locator(".detail-series-link");
  await expect(chip).toHaveText("Silver Anniversary");
  const href = await chip.getAttribute("href");
  const scope = new URLSearchParams(href.split("?")[1]);
  expect(Object.fromEntries(scope)).toEqual({
    name: "Silver Anniversary",
    year: "2026",
    segment: "Silver Series",
  });
  const related = page.getByRole("region", {
    name: "Bu seriden koleksiyonundakiler",
  });
  await expect(related.locator(".series-related-card")).toHaveCount(2);
  await expect(
    related.getByRole("button", { name: "Audi TT aracını aç" }),
  ).toHaveCount(2);
  await expect(related.getByText("Toyota Supra")).toHaveCount(0);
  const request = calls.find((x) => x.path === "/collection");
  expect(request.query).toMatchObject({
    stat: "seriesScope",
    value: "Silver Anniversary",
    scopeYear: "2026",
    scopeSegment: "Silver Series",
    pageSize: "7",
  });
  await chip.click();
  await expect(
    page.getByRole("heading", { name: "Silver Anniversary", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Missing Car detayları", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sonraki", exact: true }).click();
  await expect
    .poll(
      () =>
        calls.filter((x) => x.path === "/collection/series/vehicles").at(-1)
          ?.query.page,
    )
    .toBe("2");
  await page
    .getByRole("button", { name: "Missing Car detayları", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Missing Car" }),
  ).toBeVisible();
  const back = page.getByRole("link", { name: "Seriye dön", exact: true });
  expect(
    new URLSearchParams((await back.getAttribute("href")).split("?")[1]).get(
      "page",
    ),
  ).toBe("2");
  await back.click();
  await expect
    .poll(
      () =>
        calls.filter((x) => x.path === "/collection/series/vehicles").at(-1)
          ?.query.page,
    )
    .toBe("2");
  expect(
    calls.filter(
      (x) => x.method === "POST" && x.path !== "/local-images/lookup",
    ),
  ).toHaveLength(0);
});
test("owned mini cards open the exact variant, stay within the viewport and support both themes and English", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/en/app#vehicle/" + id(1));
  const related = page.getByRole("region", {
    name: "Your other cars from this series",
  });
  await expect(related.locator(".series-related-card")).toHaveCount(2);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await related.getByRole("button", { name: "Open Audi TT" }).nth(1).click();
  await expect(page).toHaveURL(new RegExp(id(3) + "$"));
  await expect(
    page.getByRole("heading", { level: 1, name: "Audi TT" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Back to series", exact: true }),
  ).toBeVisible();
});
test("a series with no other owned cars keeps its full-series link without an empty carousel", async ({
  page,
}) => {
  await setup(page, { others: false, missingScope: true });
  await page.goto("/tr/app#vehicle/" + id(1));
  await expect(page.locator(".detail-series-link")).toBeVisible();
  const href = await page.locator(".detail-series-link").getAttribute("href");
  expect(Object.fromEntries(new URLSearchParams(href.split("?")[1]))).toEqual({
    name: "Silver Anniversary",
  });
  await expect(page.locator(".series-related")).toHaveCount(0);
});
test("a vehicle without a series has no broken series link or collection preview request", async ({
  page,
}) => {
  const { calls } = await setup(page, { series: false });
  await page.goto("/tr/app#vehicle/" + id(1));
  await expect(
    page.getByRole("heading", { level: 1, name: "Toyota Supra" }),
  ).toBeVisible();
  await expect(page.locator(".detail-series-link")).toHaveCount(0);
  await expect(page.locator(".series-related")).toHaveCount(0);
  expect(calls.some((x) => x.path === "/collection")).toBe(false);
});
test("opening the same variant later from the catalog clears its old series return context", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/tr/app#vehicle/" + id(1));
  await page.locator(".series-related-card").nth(1).click();
  await expect(
    page.getByRole("link", { name: "Seriye dön", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Katalog", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Audi TT detayları", exact: true })
    .nth(1)
    .click();
  await expect(page).toHaveURL(new RegExp(id(3) + "$"));
  await expect(
    page.getByRole("link", { name: "Kataloğa dön", exact: true }),
  ).toBeVisible();
});
