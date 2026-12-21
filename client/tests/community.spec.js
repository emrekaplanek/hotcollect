import { test, expect } from "@playwright/test";
const id = "00000000-0000-0000-0000-000000000211",
  variant = "00000000-0000-0000-0000-000000000212",
  list = "00000000-0000-0000-0000-000000000213";
async function mock(page, guest = false) {
  let profile = {
    public_id: id,
    username: "test-garaji",
    slug: "test-garaji",
    display_name: "Koleksiyoncu",
    name: "Test Garajı",
    bio: "Koleksiyon vitrini",
    tags: "",
    public: false,
    featured: [],
    version: 1,
  };
  const writes = [];
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      url = new URL(r.url()),
      p = url.pathname;
    let json = [];
    if (p.endsWith("/session"))
      json = {
        authenticated: !guest,
        name: "Test",
        admin: false,
        accountStatus: "Active",
      };
    else if (p === "/api/v1/lists")
      json = [
        {
          id: list,
          name: "Favorilerim",
          kind: "favorites",
          description: "",
          count: 0,
        },
      ];
    else if (p === "/api/v1/community/spaces")
      json = { items: [], page: 1, hasMore: false };
    else if (p.endsWith("/spaces") || p.endsWith("/content"))
      json = { items: [], page: 1, hasMore: false };
    else if (p.endsWith("/hot-points")) json = { total: 0 };
    else if (p.endsWith("/lookup")) json = {};
    else if (p === `/api/v1/lists/${list}/items`)
      json = {
        list: { id: list, name: "Favorilerim", kind: "favorites" },
        items: [],
        total: 0,
        page: 1,
        pageSize: 24,
      };
    else if (p === "/api/v1/collection/series/vehicles")
      json = {
        items: [],
        total: 0,
        owned: 0,
        verified: false,
        page: 1,
        pageSize: 24,
      };
    else if (p === "/api/v1/collection")
      json = {
        items: [
          {
            id: "item",
            variant_id: variant,
            catalog: {
              title: "Test Porsche",
              release_year: 2026,
              body_color: "Orange",
            },
            quantity: 1,
          },
        ],
        total: 1,
        page: 1,
        pageSize: 24,
      };
    else if (p.endsWith("/items/bulk")) {
      writes.push(r.postDataJSON());
      return route.fulfill({ status: 204 });
    } else if (p === "/api/v1/community/mine") {
      if (r.method() === "PUT") {
        writes.push(r.postDataJSON());
        return route.fulfill({ status: 204 });
      }
      json = profile;
    } else if (p.includes("/community/address/"))
      json = {
        ...profile,
        public: true,
        votes: 1,
        followers: 2,
        approved_contributions: 1,
        comments_enabled: false,
        lists: [],
      };
    else if (p.endsWith("/vehicles"))
      json = {
        items: [{ variant_id: variant, title: "Test Porsche", year: "2026" }],
        hasMore: false,
        page: 1,
      };
    else if (p.endsWith("/explore"))
      json = {
        items: [{ ...profile, public: true, votes: 1, variants: 1 }],
        page: 1,
        hasMore: false,
      };
    return route.fulfill({ json });
  });
  return writes;
}
test("list detail adds selected owned variants without moving collection", async ({
  page,
}) => {
  const writes = await mock(page);
  await page.goto("/#lists/" + list);
  await page
    .getByRole("button", { name: "Koleksiyonumdan Ekle", exact: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Koleksiyonumdan listeye ekle",
  });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("checkbox", { name: /Test Porsche/ }).check();
  await expect(dialog.getByText("1 araç seçildi")).toBeVisible();
  await dialog.getByRole("button", { name: "Seçilenleri Ekle" }).click();
  await expect(dialog).not.toBeVisible();
  expect(writes).toEqual([{ variantIds: [variant] }]);
});
test("explicit private preference is preserved and financial details stay private", async ({
  page,
}) => {
  await mock(page);
  // Profile visibility and sharing moved from garage settings to "Ayarlarım".
  await page.goto("/#profile");
  await expect(
    page.getByRole("button", { name: /Özel.*Profilin keşifte/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByLabel("Fiziksel araç adedimi göster"),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "Önizle", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("Koleksiyoncu");
  await page.getByRole("button", { name: "Kapat", exact: true }).click();
});
test("guest can open garage directly on narrow and wide screens", async ({
  page,
}) => {
  await mock(page, true);
  await page.goto("/garaj/test-garaji");
  await expect(
    page.getByRole("heading", { name: "Koleksiyoncu", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Garajlar", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Takip et", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await expect(page.getByText("Fiziksel araç adedimi göster")).toHaveCount(0);
});
test("owned badge uses a green background and white check in both themes", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/#collection");
  const badge = page.getByRole("img", { name: "Koleksiyonumda", exact: true });
  await expect(badge).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    const colors = await badge.evaluate((el) => ({
      background: getComputedStyle(el).backgroundColor,
      color: getComputedStyle(el).color,
    }));
    expect(colors).toEqual({
      background: "rgb(21, 128, 61)",
      color: "rgb(255, 255, 255)",
    });
  }
});
test("top bar stays compact and touch targets remain usable", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/#collection");
  const top = page.locator(".topbar");
  await expect(top).toBeVisible();
  const size = await top.boundingBox();
  expect(size.height).toBeLessThanOrEqual(64);
  const target = await top
    .getByRole("button", { name: "Temayı değiştir" })
    .boundingBox();
  expect(target.height).toBeGreaterThanOrEqual(44);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("series cards show owned variants and mark incomplete catalog scopes", async ({
  page,
}) => {
  await mock(page);
  await page.route("**/api/v1/collection/series?*", (route) =>
    route.fulfill({
      json: {
        items: [
          {
            name: "Street Beasts",
            year: "2026",
            segment: "Mainline",
            owned: 1,
            total: 5,
            verified: true,
            progress: 20,
          },
          {
            name: "Factory Fresh",
            year: "2027",
            segment: "Mainline",
            owned: 2,
            total: 7,
            verified: false,
            progress: null,
          },
        ],
        hasMore: false,
        page: 1,
      },
    }),
  );
  await page.goto("/#collection");
  await expect(
    page.getByRole("region", { name: "Koleksiyonumdaki seriler" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Serilerim", exact: true }).click();
  const section = page.getByRole("region", {
    name: "Koleksiyonumdaki seriler",
  });
  await expect(
    section.getByRole("link", { name: /Street Beasts.*1\/5 seri varyantı/ }),
  ).toBeVisible();
  await expect(
    section.getByRole("progressbar", { name: "Street Beasts tamamlanma" }),
  ).toHaveAttribute("aria-valuenow", "20");
  await expect(
    section.getByRole("progressbar", { name: "Factory Fresh tamamlanma" }),
  ).toHaveCount(0);
  await expect(section).toContainText("Bilinen katalog");
  await section
    .getByRole("link", { name: /Street Beasts.*1\/5 seri varyantı/ })
    .click();
  await expect(page).toHaveURL(/#series\?name=Street/);
  await expect(
    page.getByRole("link", { name: "Serilerime dön" }),
  ).toBeVisible();
});
test("home replaces KPI boxes with 2027 rarity carousel and preserves variants", async ({
  page,
}) => {
  await mock(page);
  const catalogRequests = [];
  await page.route("**/api/v1/catalog?*", (route) => {
    const url = new URL(route.request().url());
    const rarity = url.searchParams.get("rarity");
    if (!rarity)
      return route.fulfill({ json: { items: [], total: 0, page: 1 } });
    catalogRequests.push(Object.fromEntries(url.searchParams));
    const entries =
      rarity === "Super Treasure Hunt"
        ? [
            {
              variant_id: id,
              catalog: {
                title: "STH Test Model",
                release_year: 2027,
                rarity,
                sku: "TST01",
                series_name: "Test Series",
              },
            },
            {
              variant_id: variant,
              catalog: {
                title: "STH Wheel Variant",
                release_year: 2027,
                rarity,
                sku: "TST01",
                wheel_types: "Test wheels",
              },
            },
          ]
        : [
            {
              variant_id:
                rarity === "Treasure Hunt"
                  ? list
                  : "00000000-0000-0000-0000-000000000214",
              catalog: {
                title: rarity + " Test Model",
                release_year: 2027,
                rarity,
              },
            },
          ];
    return route.fulfill({
      json: { items: entries, total: entries.length, page: 1 },
    });
  });
  await page.route("**/api/v1/statistics", (route) =>
    route.fulfill({ json: { totals: { physical_count: 1 }, series: [] } }),
  );
  await page.route("**/api/v1/collection?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1 } }),
  );
  await page.goto("/#home");
  const carousel = page.getByRole("region", {
    name: "2027 nadir araç vitrini",
  });
  await expect(
    carousel.getByRole("heading", { name: "STH Test Model" }),
  ).toBeVisible();
  await expect(page.locator(".kpi-grid")).toHaveCount(0);
  await carousel.getByRole("button", { name: "Sonraki vitrin aracı" }).click();
  await expect(
    carousel.getByRole("heading", { name: "STH Wheel Variant" }),
  ).toBeVisible();
  await carousel.getByRole("button", { name: /CHASE/ }).click();
  await expect(
    carousel.getByRole("heading", { name: "Chase Test Model" }),
  ).toBeVisible();
  expect(catalogRequests).toHaveLength(3);
  expect(
    catalogRequests.every((q) => q.year === "2027" && q.pageSize === "8"),
  ).toBeTruthy();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
