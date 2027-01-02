import { test, expect } from "@playwright/test";
async function setup(page) {
  const writes = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (
      m.type() === "error" &&
      /TypeError|ReferenceError|SyntaxError/.test(m.text())
    )
      errors.push(m.text().slice(0, 300));
  });
  const origin = new URL(process.env.HOTCOLLECT_URL || "http://localhost:3000")
    .origin;
  await page.addInitScript(() => {
    localStorage.setItem("hotcollect-guide-Carded", "done");
    localStorage.setItem("hotcollect-guide-Loose", "done");
  });
  await page.route("**/*", (r) =>
    new URL(r.request().url()).origin === origin ? r.fallback() : r.abort(),
  );
  await page.route("**/api/v1/**", (r) => {
    const p = new URL(r.request().url()).pathname.replace("/api/v1", "");
    if (r.request().method() === "POST") writes.push(p);
    let data = { items: [], total: 0, page: 1, pageSize: 24, hasMore: false };
    if (p === "/session")
      data = {
        authenticated: true,
        name: "Test",
        accountStatus: "Active",
        admin: true,
        owner: true,
        permissions: [],
        mock: false,
      };
    else if (p === "/community/mine")
      data = {
        generated: false,
        username: "tester",
        display_name: "Test",
        name: "Garage",
        featured: [],
        version: 0,
      };
    else if (
      [
        "/notifications",
        "/lists",
        "/my-photos",
        "/community/categories",
        "/access/appeals",
        "/community/blocks",
        "/community/my-content",
      ].includes(p)
    )
      data = [];
    else if (p === "/statistics")
      data = {
        totals: {},
        spending: [],
        charts: {
          brand: [],
          year: [],
          series: [],
          packaging: [],
          monthly: [],
          yearly: [],
        },
        series: [],
      };
    else if (p === "/catalog/facets" || p === "/collection/facets")
      data = {
        oem: [],
        release_year: [],
        series_name: [],
        body_color: [],
        segment: [],
        rarity: [],
      };
    else if (p === "/local-images/lookup") data = {};
    else if (p === "/hot-points") data = { total: 0 };
    else if (p === "/photo-storage") data = { used: 0, limit: 1048576 };
    else if (p === "/admin/release") data = { version: "1.0.3", stage: "test" };
    else if (p === "/access/founder")
      data = { configured: true, protected: true };
    return r.fulfill({ json: data });
  });
  return { writes, errors };
}
async function image(page) {
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 700;
    c.height = 1100;
    const x = c.getContext("2d");
    x.fillStyle = "#687c8a";
    x.fillRect(0, 0, 700, 1100);
    x.fillStyle = "#bcb3a1";
    x.fillRect(100, 120, 500, 850);
    x.fillStyle = "#414c5c";
    x.fillRect(180, 400, 340, 230);
    return c.toDataURL("image/png").split(",")[1];
  });
  return {
    name: "synthetic-card.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  };
}
async function upload(page, type = "Carded") {
  await page.goto("/tr/app#scan");
  await page.evaluate(() => document.fonts.ready);
  await page
    .locator(".scan-type")
    .nth(type === "Carded" ? 0 : 1)
    .getByRole("button", { name: "Galeriden Yükle", exact: true })
    .click();
  if (type === "Loose") {
    const chooser = page.waitForEvent("filechooser");
    await page
      .locator('[data-slot="Front"]')
      .getByRole("button", { name: "Galeriden Yükle", exact: true })
      .click();
    await (await chooser).setFiles(await image(page));
  } else
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(await image(page));
  await expect(page.getByAltText("Yüklediğin araç fotoğrafı 1")).toBeVisible();
}
for (const type of ["Carded", "Loose"])
  test(`${type} photo and analyze fit together on phone screens without horizontal scrolling`, async ({
    page,
  }) => {
    const { writes, errors } = await setup(page);
    for (const size of [
      { width: 390, height: 844 },
      { width: 375, height: 740 },
      { width: 320, height: 667 },
    ]) {
      await page.setViewportSize(size);
      await upload(page, type);
      const button = page.getByRole("button", {
        name: "Analizi Başlat",
        exact: true,
      });
      await expect(button).toBeVisible();
      const bounds = await button.boundingBox(),
        nav = await page
          .getByRole("navigation", { name: "Mobil navigasyon" })
          .boundingBox(),
        photo = await page
          .getByAltText("Yüklediğin araç fotoğrafı 1")
          .boundingBox(),
        top = await page.locator(".topbar").boundingBox();
      expect(
        bounds.y + bounds.height,
        JSON.stringify({ type, size, bounds, nav, photo, top }),
      ).toBeLessThanOrEqual(nav.y - 2);
      expect(photo.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
      expect(bounds.height).toBeGreaterThanOrEqual(44);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await expect(
        page.getByRole("button", { name: "Atla", exact: true }),
      ).toHaveCount(0);
      if (type === "Carded") {
        const options = page.locator(".scan-option");
        await expect(options).toHaveCount(2);
        for (const option of await options.all()) {
          const box = await option.boundingBox();
          expect(box.height).toBeLessThanOrEqual(112);
          expect(box.height).toBeGreaterThanOrEqual(44);
        }
      }
      await page
        .getByRole("button", { name: "Tür seçimi", exact: true })
        .click();
    }
    expect(writes.filter((p) => p !== "/local-images/lookup")).toHaveLength(0);
    expect(errors).toEqual([]);
  });
test("consent can still expand and be chosen independently", async ({
  page,
}) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await upload(page);
  const consent = page.getByRole("checkbox");
  await expect(consent).not.toBeChecked();
  await page.getByRole("button", { name: "Devamını oku", exact: true }).click();
  await expect(consent).not.toBeChecked();
  await consent.check();
  await expect(consent).toBeChecked();
  await page
    .getByRole("button", { name: "Daha az göster", exact: true })
    .click();
  await expect(consent).toBeChecked();
});
test("main web screens fit narrow and wide viewports in both themes", async ({
  page,
}) => {
  test.setTimeout(120000);
  const { errors } = await setup(page),
    routes = [
      "home",
      "catalog",
      "collection",
      "lists",
      "scan",
      "community",
      "stats",
      "requests",
      "notifications",
      "profile",
      "admin",
      "admin-users",
      "admin-admins",
      "scans",
      "help",
    ];
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const route of routes) {
      await page.goto("/tr/app#" + route);
      await page.reload();
      await expect(page.locator("main h1").first(), route).toBeVisible();
      if (route === "catalog" && width < 1024) {
        const menu = page.locator(".top-actions .more-menu > summary");
        await menu.click();
        const box = await page
          .locator(".top-actions .more-menu > div")
          .boundingBox();
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        await menu.click();
      }
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          (t) => (document.documentElement.dataset.theme = t),
          theme,
        );
        const bad = await page.locator("main").evaluate((main) =>
          [
            ...document.querySelectorAll(
              "main button,main input,main select,main textarea,main a,.topbar button,.topbar a,.topbar select,.topbar summary",
            ),
          ]
            .filter(
              (e) =>
                e.getClientRects().length &&
                e.checkVisibility({
                  checkVisibilityCSS: true,
                  checkOpacity: true,
                }) &&
                !e.closest(
                  ".horizontal-mobile,.collection-series-track,.series-related-track,.table-wrap,.carousel,.home-spotlight,.social-tabs",
                ),
            )
            .map((e) => ({
              name: (e.getAttribute("aria-label") || e.textContent || e.tagName)
                .trim()
                .slice(0, 60),
              x: e.getBoundingClientRect().x,
              right: e.getBoundingClientRect().right,
            }))
            .filter((r) => r.x < -1 || r.right > innerWidth + 1),
        );
        expect(errors, route).toEqual([]);
        await expect(
          page.getByRole("heading", { name: "Ekran yüklenemedi", exact: true }),
        ).toHaveCount(0);
        expect(bad, `${route} ${width} ${theme}`).toEqual([]);
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          `${route} ${width}`,
        ).toBe(true);
      }
    }
  }
  expect(errors).toEqual([]);
});
