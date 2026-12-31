import { test, expect } from "@playwright/test";
// Synthetic answers only; the server's own pages are covered by PublicSiteTests.
const settings = {
  version: 3,
  updatedAt: "2026-12-30T10:00:00Z",
  value: {
    pages: true,
    indexing: false,
    vehicles: false,
    memberPhotos: false,
    widgets: true,
    verification: "",
    templates: {},
    overrides: [],
    aliases: [],
  },
};
const report = {
  open: false,
  reasons: ["Ortam canlı değil: test."],
  vehicles: false,
  sitemap: 8,
  counts: { cars: 2057, variants: 8600, years: 13, series: 300, brands: 60 },
  templates: [
    {
      key: "year.tr",
      title: "Hot Wheels {year} araç listesi",
      description: "{count} çeşit",
      fields: ["year", "count", "site"],
    },
    {
      key: "home.en",
      title: "Home",
      description: "Text",
      fields: ["site"],
    },
  ],
  issues: [{ label: "Markası yazılmamış çeşit", count: 1234 }],
  suggestions: [
    {
      kind: "car",
      from: "skyline-gt-r-nissan",
      fromName: "SKYLINE GT-R NISSAN",
      to: "nissan-skyline-gt-r",
      toName: "Nissan Skyline GT-R",
    },
  ],
};
const guide = {
  id: "00000000-0000-0000-0000-000000000001",
  kind: "guide",
  content: {
    tr: {
      slug: "deneme",
      title: "Deneme rehberi",
      description: "Açıklama",
      body: "## Bir",
    },
  },
  cars: [],
  published: false,
  version: 1,
};
async function setup(page, extra = {}) {
  const writes = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname.replace("/api/v1", "");
    if (request.method() !== "GET")
      writes.push([request.method(), path, request.postDataJSON()]);
    const answer = {
      "/session": {
        authenticated: true,
        name: "Synthetic",
        admin: true,
        owner: true,
        permissions: [],
        plan: "Pro",
        ads: null,
      },
      "/config": {
        ads: "off",
        analytics: null,
        consentVersion: 1,
        scanLimit: 5,
        site: { brand: "HotCollect" },
      },
      "/admin/seo": settings,
      "/admin/seo/report": report,
      "/admin/seo/documents": [guide],
      "/admin/settings-history": [],
      "/lists": [],
      "/sessions": [],
      "/my-photos": [],
      "/community/blocks": [],
      "/membership": {
        plan: "Pro",
        aiLimit: 60,
        aiUsed: 0,
        aiLeft: 60,
        hotPoints: 0,
        price: {},
        stores: {},
      },
      ...extra,
    }[path];
    await route.fulfill({
      status: request.method() === "GET" ? 200 : 204,
      contentType: "application/json",
      body:
        request.method() === "GET"
          ? JSON.stringify(answer ?? { items: [], total: 0 })
          : "",
    });
  });
  return { writes, errors };
}
test("opening the site to search engines asks first and saves the whole record", async ({
  page,
}) => {
  const seen = await setup(page);
  await page.goto("/#admin-seo");
  await expect(page.getByText("Ortam canlı değil: test.")).toBeVisible();
  await page.getByText("Sayfa başlıkları ve açıklamaları").click();
  await page.getByLabel("Başlık", { exact: true }).fill("Yıl {year}");
  await page.getByText("Aynı olan adlar (0)").click();
  await page
    .getByRole("button", { name: /ile Nissan Skyline GT-R aynı/ })
    .click();
  await page.getByRole("switch", { name: /Google'da listelensin/ }).check();
  await page
    .locator(".settings-actions")
    .first()
    .getByRole("button", { name: "Kaydet" })
    .click();
  await expect(
    page.getByText(/Listeden silinmek günler sürebilir/),
  ).toBeVisible();
  expect(seen.writes).toEqual([]);
  await page.getByRole("button", { name: "Onayla ve kaydet" }).click();
  await expect.poll(() => seen.writes.length).toBe(1);
  expect(seen.writes[0]).toEqual([
    "PUT",
    "/admin/seo",
    {
      version: 3,
      value: {
        ...settings.value,
        indexing: true,
        templates: { "year.tr": { title: "Yıl {year}", description: "" } },
        aliases: [
          {
            kind: "car",
            from: "skyline-gt-r-nissan",
            to: "nissan-skyline-gt-r",
          },
        ],
      },
    },
  ]);
  expect(seen.errors).toEqual([]);
});
test("a guide stays a draft until the switch is turned on", async ({
  page,
}) => {
  const seen = await setup(page);
  await page.goto("/#admin-seo");
  await page.getByRole("button", { name: "Düzenle" }).click();
  const form = page.locator("form", { hasText: "Adres adı" });
  await form.getByLabel("Başlık", { exact: true }).fill("Yeni başlık");
  await form.getByRole("button", { name: "Kaydet" }).click();
  await expect.poll(() => seen.writes.length).toBe(1);
  expect(seen.writes[0][1]).toBe("/admin/seo/documents/" + guide.id);
  expect(seen.writes[0][2]).toMatchObject({
    published: false,
    version: 1,
    content: { tr: { title: "Yeni başlık", slug: "deneme" } },
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});
test("the public collection page is off until the member turns it on", async ({
  page,
}) => {
  const seen = await setup(page, {
    "/community/mine": {
      username: "ada",
      display_name: "Ada",
      public: true,
      public_lists: [],
      version: 2,
    },
  });
  await page.goto("/#profile");
  const share = page.getByRole("switch", {
    name: "Koleksiyonumun herkese açık bir sayfası olsun",
  });
  await expect(share).not.toBeChecked();
  await share.check();
  await page
    .getByRole("button", { name: /kaydet/i })
    .first()
    .click();
  await expect.poll(() => seen.writes.length).toBeGreaterThan(0);
  expect(seen.writes[0][2]).toMatchObject({
    shareCollection: true,
    searchVisible: false,
  });
});
