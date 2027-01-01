import { test, expect } from "@playwright/test";
// Synthetic keys only.
const keys = {
  stage: "test",
  panel: [
    {
      group: "adsense",
      name: "web.clientId",
      set: true,
      secret: false,
      value: "ca-pub-1111111111111111",
    },
    {
      group: "adsense",
      name: "places.catalog.slot",
      set: true,
      secret: false,
      value: "1234567890",
    },
    {
      group: "admob",
      name: "ios.appId",
      set: false,
      secret: false,
      value: null,
    },
    {
      group: "payments",
      name: "iyzico.secretKey",
      set: true,
      secret: true,
      value: null,
    },
  ],
  environment: [
    {
      group: "gemini",
      name: "Gemini__ApiKey",
      set: true,
      secret: true,
      value: null,
      tail: "WXYZ",
    },
    {
      group: "gemini",
      name: "Gemini__Model",
      set: false,
      secret: false,
      value: null,
      optional: true,
    },
    {
      group: "other",
      name: "Yeni__ApiKey",
      set: true,
      secret: true,
      value: null,
    },
  ],
};
async function setup(page, session) {
  const calls = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    calls.push(route.request().method() + " " + path);
    const answer = {
      "/session": {
        authenticated: true,
        name: "Synthetic",
        plan: "Pro",
        ads: null,
        permissions: [],
        ...session,
      },
      "/config": {
        ads: "off",
        analytics: null,
        consentVersion: 1,
        scanLimit: 5,
        site: { brand: "HotCollect" },
      },
      "/admin/keys": keys,
      "/lists": [],
      "/sessions": [],
    }[path];
    await route.fulfill({ json: answer ?? { items: [], total: 0 } });
  });
  return { calls, errors };
}
const admin = { admin: true, permissions: ["SettingsManage"] };
const shot = (page, name) =>
  page.screenshot({
    path: `../artifacts/frontend-shots/${name}-${test.info().project.name}.png`,
    fullPage: true,
  });

test("the admin home leads to the services and each button opens the right platform", async ({
  page,
}) => {
  const { calls, errors } = await setup(page, admin);
  await page.goto("/#admin");
  await page.getByRole("link", { name: "Servisler ve anahtarlar" }).click();
  for (const [name, url] of [
    ["AdSense", "https://adsense.google.com/"],
    ["AdMob", "https://apps.admob.com/"],
    ["Google Analytics (GA4)", "https://analytics.google.com/"],
    ["Firebase", "https://console.firebase.google.com/"],
  ]) {
    const link = page
      .locator(".service")
      .filter({ has: page.getByRole("heading", { name, exact: true }) })
      .locator("a.button");
    await expect(link).toHaveAttribute("href", url);
    await expect(link).toHaveAttribute("target", "_blank");
  }
  // Keys are asked for only when the administrator wants to see them.
  expect(calls).not.toContain("GET /admin/keys");
  await shot(page, "services");
  await page.getByLabel("Ne yapmak istiyorsun?").fill("ÇÖK");
  await expect(page.locator(".tasks li")).toHaveCount(1);
  await expect(page.locator(".tasks li a")).toHaveAttribute(
    "href",
    "https://console.firebase.google.com/",
  );
  expect(errors).toEqual([]);
});

test("entered keys are read only and secrets stay hidden", async ({ page }) => {
  const { calls, errors } = await setup(page, admin);
  await page.goto("/#admin-services");
  await page
    .getByRole("button", { name: "Anahtarları ve env'leri gör" })
    .click();
  const row = (text) => page.locator(".key-rows li").filter({ hasText: text });
  await expect(row("Yayıncı kimliği")).toContainText("ca-pub-1111111111111111");
  await expect(row("Katalog")).toContainText("1234567890");
  await expect(row("iPhone · Uygulama kimliği")).toContainText("Eksik");
  await expect(row("Gemini__ApiKey")).toContainText("son dört karakteri WXYZ");
  await expect(row("Gemini__Model")).toContainText("zorunlu değil");
  await expect(row("Gizli anahtar")).toContainText("gösterilmez");
  await expect(row("Gizli anahtar").getByRole("button")).toHaveCount(0);
  await expect(page.locator(".key-rows input")).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await shot(page, "services-keys");
  await page.getByLabel("Anahtarlarda ara").fill("gemini");
  await expect(page.locator(".key-rows li")).toHaveCount(2);
  expect(calls.filter((c) => !c.startsWith("GET "))).toEqual([]);
  expect(errors).toEqual([]);
});

test("the card is not offered without the settings permission", async ({
  page,
}) => {
  await setup(page, { admin: true, permissions: ["AdsManage"] });
  await page.goto("/#admin");
  await expect(page.getByRole("link", { name: "Reklamlar" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Servisler ve anahtarlar" }),
  ).toHaveCount(0);
});
