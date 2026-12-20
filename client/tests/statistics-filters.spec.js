import { test, expect } from "@playwright/test";
test.setTimeout(90000);
async function openStats(page) {
  await page.goto("/#stats");
  await expect(page.locator(".chart-grid")).toBeVisible();
  const details = page.locator("details.stat-disclosure");
  for (let i = 0; i < (await details.count()); i++) {
    const detail = details.nth(i);
    if ((await detail.getAttribute("open")) === null)
      await detail.locator(":scope > summary").click();
  }
}
const stats = {
  totals: {
    physical_count: 4,
    variant_count: 2,
    model_count: 2,
    treasure_hunt: 1,
    super_treasure_hunt: 1,
    carded: 2,
    loose: 1,
    completed_series: 1,
    unpriced: 1,
    acquisition_date_fallback: 1,
  },
  spending: [{ currency: "TRY", amount: 125, priced_count: 2 }],
  charts: {
    brand: [
      { label: "Porsche & Co", count: 2 },
      { label: null, count: 1 },
      { label: "", count: 1 },
    ],
    year: [
      { label: "2026", count: 3 },
      { label: null, count: 1 },
    ],
    series: [{ label: "Street & Track", count: 3 }],
    packaging: [{ label: "Unknown", count: 1 }],
    monthly: [{ label: "2026-12", count: 3 }],
    yearly: [{ label: "2026", count: 4 }],
  },
  series: [
    {
      name: "Street & Track",
      year: "2026",
      segment: "Mainline",
      owned: 2,
      total: 2,
      completeness_verified: true,
    },
  ],
};
const items = [1, 2].map((i) => ({
  id: `00000000-0000-0000-0000-00000000000${i}`,
  variant_id: `00000000-0000-0000-0000-00000000000${i}`,
  quantity: i === 1 ? 3 : 1,
  matching_quantity: 1,
  catalog: { title: `Test Porsche ${i}`, sku: `TST0${i}`, release_year: 2026 },
}));
async function setup(page) {
  const queries = [];
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url()),
      path = url.pathname;
    let json = [];
    if (path.endsWith("/session"))
      json = { authenticated: true, name: "Test", admin: false };
    else if (path.endsWith("/statistics")) json = stats;
    else if (path.endsWith("/collection")) {
      const p = Object.fromEntries(url.searchParams);
      queries.push(p);
      const filtered = !!(p.stat || p.packaging || p.rarity || p.q);
      json = {
        items: filtered ? items.slice(0, 1) : items,
        total: filtered ? 49 : 2,
        pageSize: 24,
        page: Number(p.page || 1),
      };
    } else if (path.endsWith("/lookup")) json = {};
    return route.fulfill({ json });
  });
  return queries;
}
async function clear(page, queries) {
  await page
    .getByRole("navigation", { name: "Aktif koleksiyon filtreleri" })
    .getByRole("button", { name: "Tüm filtreleri temizle", exact: true })
    .click();
  await expect(page.locator(".vehicle-card")).toHaveCount(2);
  await expect(
    page.getByRole("navigation", { name: "Aktif koleksiyon filtreleri" }),
  ).toHaveCount(0);
  await expect(page).toHaveURL(/#collection$/);
  expect(queries.at(-1)).toMatchObject({ page: "1" });
  for (const key of [
    "stat",
    "value",
    "missing",
    "scopeYear",
    "scopeSegment",
    "rarity",
    "packaging",
  ])
    expect(queries.at(-1)[key]).toBeUndefined();
}
test("all KPI links and chart bars open removable server filters", async ({
  page,
}) => {
  const queries = await setup(page);
  for (const [index, expected, chip] of [
    [3, { rarity: "Treasure Hunt" }, "Treasure Hunt"],
    [4, { rarity: "Super Treasure Hunt" }, "Super Treasure Hunt"],
    [5, { stat: "completedSeries" }, "Tamamlanan seriler"],
    [6, { packaging: "Carded" }, "Kartonetli"],
    [7, { packaging: "Loose" }, "Kartonetsiz"],
  ]) {
    await openStats(page);
    await page.locator(".stats-kpis .kpi").nth(index).click();
    await expect(page.locator(".vehicle-card")).toHaveCount(1);
    expect(queries.at(-1)).toMatchObject(expected);
    await page
      .getByRole("button", { name: chip + " filtresini kaldır", exact: true })
      .click();
    await expect(page.locator(".vehicle-card")).toHaveCount(2);
    await expect(page).toHaveURL(/#collection$/);
  }
  for (const [name, expected, chip] of [
    [
      "Porsche & Co: 2 araç",
      { stat: "brand", value: "Porsche & Co" },
      "Marka: Porsche & Co",
    ],
    [
      "Bilinmiyor: 1 araç",
      { stat: "brand", missing: "true" },
      "Marka: Bilinmiyor",
    ],
    ["Boş: 1 araç", { stat: "brand", value: "" }, "Marka: Boş"],
    ["2026: 3 araç", { stat: "year", value: "2026" }, "Çıkış yılı: 2026"],
    [
      "Street & Track: 3 araç",
      { stat: "series", value: "Street & Track" },
      "Seri: Street & Track",
    ],
    [
      "Ambalaj bilinmiyor: 1 araç",
      { packaging: "Unknown" },
      "Ambalaj bilinmiyor",
    ],
    [
      "2026-12: 3 araç",
      { stat: "monthly", value: "2026-12" },
      "Edinim ayı: 2026-12",
    ],
    ["2026: 4 araç", { stat: "yearly", value: "2026" }, "Edinim yılı: 2026"],
  ]) {
    await openStats(page);
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(page.locator(".vehicle-card")).toHaveCount(1);
    expect(queries.at(-1)).toMatchObject(expected);
    await expect(
      page.getByRole("button", {
        name: chip + " filtresini kaldır",
        exact: true,
      }),
    ).toBeVisible();
    await clear(page, queries);
  }
  for (let index = 0; index < 3; index++) {
    await openStats(page);
    await page.locator(".stats-kpis .kpi").nth(index).click();
    await expect(page.locator(".vehicle-card")).toHaveCount(2);
  }
});
test("spending, unpriced copies, acquisition fallback and series progress also drill down", async ({
  page,
}) => {
  const queries = await setup(page);
  for (const [selector, expected] of [
    [".stat-spending-link", { stat: "spending", value: "TRY" }],
    ['a[href="#collection?stat=unpriced"]', { stat: "unpriced" }],
    ['a[href="#collection?stat=dateFallback"]', { stat: "dateFallback" }],
    [
      ".series-progress-link",
      {
        stat: "seriesScope",
        value: "Street & Track",
        scopeYear: "2026",
        scopeSegment: "Mainline",
      },
    ],
  ]) {
    await openStats(page);
    await page.locator(selector).first().click();
    await expect(page.locator(".vehicle-card")).toHaveCount(1);
    expect(queries.at(-1)).toMatchObject(expected);
    await clear(page, queries);
  }
});
test("removing one filter preserves others, clearing resets pagination, reload and history work", async ({
  page,
}) => {
  const queries = await setup(page);
  await page.goto(
    "/#collection?stat=brand&value=Porsche%20%26%20Co&packaging=Carded",
  );
  const chips = page.getByRole("navigation", {
    name: "Aktif koleksiyon filtreleri",
  });
  await expect(
    chips.getByRole("button", {
      name: "Kartonetli filtresini kaldır",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Tablo", exact: true }).click();
  await chips
    .getByRole("button", {
      name: "Marka: Porsche & Co filtresini kaldır",
      exact: true,
    })
    .click();
  await expect(
    chips.getByRole("button", {
      name: "Marka: Porsche & Co filtresini kaldır",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Tablo", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => queries.at(-1)?.stat).toBeUndefined();
  expect(queries.at(-1).packaging).toBe("Carded");
  await page.reload();
  await page.getByRole("button", { name: /Filtreler/ }).click();
  await expect(page.getByLabel("Ambalaj filtresi")).toHaveValue("Carded");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Kapat", exact: true })
    .click();
  await page.getByRole("button", { name: "Sonraki", exact: true }).click();
  await expect.poll(() => queries.at(-1)?.page).toBe("2");
  await clear(page, queries);
  await openStats(page);
  await page
    .getByRole("link", { name: "Porsche & Co: 2 araç", exact: true })
    .click();
  await expect(page.locator(".vehicle-card")).toHaveCount(1);
  await page.goBack();
  await expect(
    page.getByRole("heading", { name: "Koleksiyon istatistikleri" }),
  ).toBeVisible();
  await page.goForward();
  await expect(
    page.getByRole("button", {
      name: "Marka: Porsche & Co filtresini kaldır",
      exact: true,
    }),
  ).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("long filter labels wrap and keep a 44px keyboard-accessible target", async ({
  page,
}) => {
  await setup(page);
  const value = "Porsche".repeat(20);
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/#collection?stat=brand&value=" + value);
  const chip = page.getByRole("button", {
    name: "Marka: " + value + " filtresini kaldır",
    exact: true,
  });
  await expect(chip).toBeVisible();
  const box = await chip.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await chip.focus();
  await page.keyboard.press("Enter");
  await expect(chip).toHaveCount(0);
  await expect(page.locator(".vehicle-card")).toHaveCount(2);
});
