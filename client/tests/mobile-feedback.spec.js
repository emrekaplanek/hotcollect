import { test, expect } from "@playwright/test";
const id = "00000000-0000-0000-0000-000000009101";
const profileId = "00000000-0000-0000-0000-000000009201";
const svg = {
  contentType: "image/svg+xml",
  body: '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="50"><rect width="90" height="50" fill="orange"/></svg>',
};
async function setup(page, { admin = false } = {}) {
  const calls = [];
  await page.route("**/*", (r) => {
    const u = new URL(r.request().url());
    if (!["localhost", "127.0.0.1"].includes(u.hostname)) return r.abort();
    if (u.pathname.startsWith("/ocr/") && u.pathname.endsWith("worker.min.js"))
      return r.fulfill({
        contentType: "text/javascript",
        body: `self.onmessage=({data:m})=>self.postMessage({workerId:m.workerId,jobId:m.jobId,action:m.action,status:'resolve',data:m.action==='recognize'?{blocks:[]}:{}});`,
      });
    return r.fallback();
  });
  await page.route("**/api/v1/**", (r) => {
    const req = r.request(),
      url = new URL(req.url()),
      p = url.pathname.replace("/api/v1", "");
    calls.push({
      path: p,
      method: req.method(),
      body:
        req.method() === "POST" || req.method() === "PUT"
          ? req.postDataJSON()
          : null,
      q: url.searchParams.get("q"),
    });
    if (p.startsWith("/photos/")) return r.fulfill(svg);
    let data = { items: [], hasMore: false, total: 0, page: 1, pageSize: 20 };
    const vehicle = {
      variant_id: id,
      catalog: { title: "Jaguar MK1", sku: "TEST1", body_color: "Red" },
      photo_id: "p1",
    };
    if (p === "/session")
      data = {
        authenticated: true,
        name: "Test",
        publicId: profileId,
        accountStatus: "Active",
        admin,
        permissions: admin
          ? [
              "CatalogManage",
              "SettingsManage",
              "UsersRead",
              "AdminsRead",
              "ModerationReview",
            ]
          : [],
        google: true,
      };
    else if (p === "/community/mine" || p === "/community/profiles/tester")
      data = {
        public_id: profileId,
        username: "tester",
        display_name: "Test",
        generated: false,
        public: true,
        owned: true,
        cover: "jdm",
        followers: 0,
        following_count: 0,
        public_lists: [],
      };
    else if (
      [
        "/lists",
        "/notifications",
        "/community/my-content",
        "/community/blocks",
      ].includes(p)
    )
      data = [];
    else if (p === "/config")
      data = {
        site: { brand: "HotCollect", legalReviewed: false },
        scanLimit: 5,
      };
    else if (p === "/membership")
      data = { aiLeft: 5, hotPoints: 0, plan: "Standard" };
    else if (p === "/preferences/locale")
      data = {
        locale: req.method() === "PUT" ? req.postDataJSON().culture : null,
        localeVersion: 1,
      };
    else if (p === "/local-images/lookup") data = {};
    else if (p.startsWith("/local-images/gallery/")) data = [];
    else if (p === "/catalog/facets")
      data = {
        oem: [],
        release_year: [],
        series_name: [],
        body_color: [],
        segment: [],
        rarity: [],
      };
    else if (p === "/catalog")
      data = {
        items: Array.from({ length: 6 }, (_, i) => ({
          ...vehicle,
          variant_id: id.slice(0, -1) + (i + 1),
        })),
        total: 6,
        page: 1,
        pageSize: 24,
      };
    else if (p.startsWith("/catalog/")) data = { ...vehicle, gallery: ["p2"] };
    else if (p === "/recognitions")
      data = {
        id: "analysis",
        result: {
          ai: {
            isMock: false,
            features: { modelName: "Jaguar MK1", suggestedAngles: [] },
          },
          matches: [],
        },
      };
    else if (p === "/admin/catalog/missing-vehicles/one")
      data = {
        id: "one",
        packaging: "Loose",
        model_name: "Jaguar MK1",
        sku: "TEST1",
        note: "Synthetic test",
        status: "Open",
        photos: [],
        suggestion: null,
      };
    return r.fulfill({ json: data });
  });
  return calls;
}
async function openLoose(page) {
  await page.goto("/#scan");
  await page
    .locator(".scan-type")
    .nth(1)
    .getByRole("button", { name: "Galeriden Yükle", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
}
async function photo(page, slot, color = "orange") {
  const image = await page.evaluate((color) => {
    const c = document.createElement("canvas");
    c.width = 650;
    c.height = 500;
    const ctx = c.getContext("2d");
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 650, 500);
    return c.toDataURL("image/png").split(",")[1];
  }, color);
  const chooser = page.waitForEvent("filechooser");
  await page
    .locator(`[data-slot="${slot}"]`)
    .getByRole("button", { name: "Galeriden Yükle", exact: true })
    .click();
  await (
    await chooser
  ).setFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from(image, "base64"),
  });
  await expect(
    page.locator(`[data-slot="${slot}"] .loose-photo-frame > img`),
  ).toBeVisible();
}
test("two labeled photo slots accept the underside first; one or two photos can be analyzed without assigning server-side angles", async ({
  page,
}) => {
  const calls = await setup(page);
  await openLoose(page);
  await expect(page.locator('[data-slot="Front"]')).toContainText("Ön çapraz");
  await expect(page.locator('[data-slot="Base"]')).toContainText("Alt görünüm");
  await photo(page, "Base");
  await page.getByRole("checkbox").first().check();
  await expect(
    page.getByRole("button", { name: "Analizi Başlat", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Analizi Başlat", exact: true })
    .click();
  await expect
    .poll(() => calls.filter((c) => c.path === "/recognitions").length)
    .toBe(1);
  let sent = calls.filter((c) => c.path === "/recognitions")[0].body;
  expect(sent.images).toHaveLength(1);
  expect(Object.keys(sent.images[0]).sort()).toEqual(["data", "mimeType"]);
  await expect(
    page.getByRole("heading", {
      name: "Katalogda güvenilir bir eşleşme bulunamadı",
    }),
  ).toBeVisible();
  await photo(page, "Front", "blue");
  await page
    .getByRole("button", { name: "Analizi Başlat", exact: true })
    .click();
  await expect
    .poll(() => calls.filter((c) => c.path === "/recognitions").length)
    .toBe(2);
  sent = calls.filter((c) => c.path === "/recognitions")[1].body;
  expect(sent.images).toHaveLength(2);
  expect(sent.images[0].data).not.toBe(sent.images[1].data);
  await page
    .getByRole("link", {
      name: "Bu modelin tüm çeşitlerini katalogda ara",
      exact: true,
    })
    .click();
  await expect
    .poll(() =>
      new URLSearchParams(new URL(page.url()).hash.split("?")[1]).get("q"),
    )
    .toBe("Jaguar MK1");
  await expect(page.locator(".vehicle-card")).toHaveCount(6);
});
test("consent expands independently without changing permission and refusal sends no photo", async ({
  page,
}) => {
  const calls = await setup(page);
  await openLoose(page);
  await photo(page, "Front");
  const checkbox = page.getByRole("checkbox").first();
  await checkbox.uncheck();
  await expect(page.locator(".consent-clamped")).toHaveCSS(
    "-webkit-line-clamp",
    "3",
  );
  await page.getByRole("button", { name: "Devamını oku", exact: true }).click();
  await expect(checkbox).not.toBeChecked();
  await expect(page.locator(".consent-clamped")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Daha az göster", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Analizi Başlat", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Eşleşme bulunamadı", exact: true }),
  ).toBeVisible();
  expect(calls.filter((c) => c.path === "/recognitions")).toHaveLength(0);
});
test("English legal links and headings are localized and visitor pages contain no draft warning", async ({
  page,
}) => {
  await setup(page);
  for (const [route, title] of [
    ["privacy", "Privacy policy"],
    ["cookies", "Cookie policy"],
    ["terms", "Terms of use"],
    ["kvkk", "Personal data notice (KVKK)"],
  ]) {
    await page.goto("/en/app#" + route);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.locator(".legal")).not.toContainText(
      /draft|taslak|Before publication/i,
    );
    await expect(
      page
        .locator(".app-footer")
        .getByRole("link", { name: "Cookie preferences", exact: true }),
    ).toBeVisible();
  }
});
test("empty profile tabs have no pagination and the mobile cover action remains compact", async ({
  page,
}) => {
  await setup(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/u/tester");
  await expect(page.locator(".profile-identity h1")).toHaveText("Test");
  const cover = page.locator(".cover-change");
  expect((await cover.boundingBox()).width).toBe(44);
  for (const tab of ["Garajlar", "Listeler"]) {
    await page
      .getByRole("button", { name: new RegExp("^" + tab) })
      .first()
      .click();
    await expect(page.locator(".social-pagination")).toHaveCount(0);
  }
  await page
    .getByRole("button", { name: /^Paylaşımlar/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Sonraki", exact: true }),
  ).toHaveCount(0);
});
test("mobile admin navigation is searchable, compact and has icons", async ({
  page,
}) => {
  await setup(page, { admin: true });
  await page.setViewportSize({ width: 320, height: 850 });
  await page.goto("/#admin");
  await expect(page.locator(".admin-tool")).not.toHaveCount(0);
  await expect(page.locator(".admin-tool > svg").first()).toBeVisible();
  await page
    .getByRole("textbox", { name: "Yönetim araçlarında ara" })
    .fill("Kullanıcı");
  await expect(page.locator(".admin-tool")).toHaveCount(1);
  await expect(page.locator(".admin-tool")).toContainText("Kullanıcılar");
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
});
test("reported-car catalog candidates have thumbnails that open the complete approved gallery", async ({
  page,
}) => {
  await setup(page, { admin: true });
  await page.goto("/#admin-missing/one");
  const photo = page.locator(".missing-similar .similar-photo").first();
  await expect(photo.locator("img")).toBeVisible();
  await photo.click();
  const dialog = page.getByRole("dialog", { name: "Jaguar MK1", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".photo-track img")).toHaveCount(2);
});
