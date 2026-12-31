import { test, expect } from "@playwright/test";
// Every answer is synthetic and every outside address is stubbed: no ad, measurement or AI request leaves the machine.
const car = (i) => ({
  variant_id: `00000000-0000-0000-0000-0000000000${String(i).padStart(2, "0")}`,
  photo_id: null,
  catalog: { title: "Synthetic Racer " + i, sku: "ABC12", release_year: 2020 },
});
const config = {
  ads: "off",
  analytics: null,
  consentVersion: 1,
  scanLimit: 5,
  site: { brand: "HotCollect" },
};
const measured = {
  ...config,
  analytics: {
    measurementId: "G-SENTETIK1",
    stream: "test",
    debug: false,
    events: true,
  },
};
const liveAds = {
  test: false,
  web: { mode: "live", clientId: "ca-pub-0000000000000000", slot: "000000" },
  placements: {
    home: true,
    catalog: true,
    feed: true,
    detail: true,
    collection: true,
    scan: true,
  },
  places: { feed: { slot: "111111", minItems: 13, device: "all" } },
};
const admin = {
  admin: true,
  owner: true,
  permissions: [],
  plan: "Pro",
  ads: null,
};
async function setup(
  page,
  {
    site = config,
    session = {},
    answers = {},
    cookie,
    nonce = false,
    brokenAds = false,
    items = 14,
    signedIn = true,
  } = {},
) {
  const seen = { external: [], writes: [], errors: [] };
  page.on("pageerror", (e) => seen.errors.push(e.message));
  await page.context().clearCookies();
  if (cookie)
    await page.context().addCookies([
      {
        name: "hotcollect.consent",
        value: cookie,
        domain: "localhost",
        path: "/",
      },
    ]);
  await page.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (url.hostname !== "localhost") {
      seen.external.push(url.href);
      return brokenAds
        ? route.abort()
        : route.fulfill({ contentType: "text/javascript", body: "" });
    }
    if (!url.pathname.startsWith("/api/v1/")) {
      if (!nonce || request.resourceType() !== "document")
        return route.continue();
      const page = await route.fetch();
      return route.fulfill({
        response: page,
        body: (await page.text()).replace(
          "<head>",
          '<head><meta property="csp-nonce" nonce="sentetik">',
        ),
      });
    }
    const path = url.pathname.slice(7);
    if (request.method() !== "GET") {
      seen.writes.push({
        path,
        method: request.method(),
        body: request.postDataJSON(),
      });
      return route.fulfill({ status: 204 });
    }
    const known = {
      "/config": site,
      "/session": {
        authenticated: signedIn,
        name: "Sentetik",
        plan: "Standard",
        ads: null,
        ...session,
      },
      "/membership": {
        plan: session.plan || "Standard",
        aiLimit: 5,
        aiUsed: 0,
        aiLeft: 5,
        hotPoints: 0,
        price: {},
        stores: {},
      },
      "/community/mine": { username: "sentetik", generated: false },
      "/catalog": {
        items: Array.from({ length: items }, (_, i) => car(i)),
        total: items,
      },
      "/lists": [],
      ...answers,
    };
    return route.fulfill({ json: known[path] ?? { items: [], total: 0 } });
  });
  return seen;
}
const banner = (page) => page.getByRole("region", { name: "Çerez tercihleri" });
const stored = async (page) =>
  (await page.context().cookies()).find((c) => c.name === "hotcollect.consent")
    ?.value;
const views = (page) =>
  page.evaluate(() =>
    (window.dataLayer || [])
      .map((x) => [...x])
      .filter((x) => x[0] === "event" && x[1] === "page_view")
      .map((x) => new URL(x[2].page_location).pathname),
  );
const fits = async (page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);
const shot = (page, name) =>
  page.screenshot({
    path: `../artifacts/frontend-shots/${name}-${test.info().project.name}.png`,
    fullPage: true,
  });

test("nothing optional runs before a choice, and refusing takes one tap", async ({
  page,
}) => {
  const seen = await setup(page, { site: measured, signedIn: false });
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
  await fits(page);
  await shot(page, "cookie-banner");
  expect(seen.external).toEqual([]);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => /theme|page-size|guide/.test(k)),
    ),
  ).toEqual([]);
  await banner(page)
    .getByRole("button", { name: "Zorunlu olmayanları reddet" })
    .click();
  await expect(banner(page)).toHaveCount(0);
  expect(await stored(page)).toBe("1.0.0.0");
  await page.reload();
  await page.getByRole("heading", { level: 1 }).waitFor();
  await expect(banner(page)).toHaveCount(0);
  expect(seen.external).toEqual([]);
});
test("a new version of the texts asks again", async ({ page }) => {
  await setup(page, {
    site: { ...config, consentVersion: 2 },
    cookie: "1.1.1.1",
  });
  await page.goto("/#home");
  await banner(page).getByRole("button", { name: "Özelleştir" }).click();
  for (const name of ["Analitik", "Reklam", "Tercih"])
    await expect(
      banner(page).getByRole("switch", { name: new RegExp("^" + name) }),
    ).not.toBeChecked();
  await expect(
    banner(page).getByRole("switch", { name: /^Zorunlu/ }),
  ).toBeDisabled();
  await banner(page)
    .getByRole("switch", { name: /^Tercih/ })
    .check();
  await banner(page)
    .getByRole("button", { name: "Tercihlerimi kaydet" })
    .click();
  await expect.poll(() => stored(page)).toBe("2.0.0.1");
});
test("accepted analytics sends each page once, without ids or search texts", async ({
  page,
}) => {
  const seen = await setup(page, { site: measured, cookie: "1.1.0.0" });
  await page.goto("/#home");
  await expect.poll(() => views(page)).toEqual(["/"]);
  await page.evaluate(() => (location.hash = "catalog?q=gizli"));
  await expect.poll(() => views(page)).toEqual(["/", "/catalog"]);
  await expect(page.getByText("Synthetic Racer 1").first()).toBeVisible();
  await page.evaluate(() => (location.hash = "help"));
  await expect.poll(() => views(page)).toEqual(["/", "/catalog", "/help"]);
  await page.waitForTimeout(1700);
  const layer = await page.evaluate(() =>
    JSON.stringify((window.dataLayer || []).map((x) => [...x])),
  );
  expect(layer).not.toContain("gizli");
  expect(layer).not.toContain('Sentetik"');
  expect(layer).toContain('"send_page_view":false');
  expect(layer).toContain('"search"');
  expect(seen.external.filter((u) => u.includes("gtag/js"))).toHaveLength(1);
});
test("analytics that is switched off sends nothing even with consent", async ({
  page,
}) => {
  const seen = await setup(page, { cookie: "1.1.1.1" });
  await page.goto("/#catalog");
  await expect(page.getByText("Synthetic Racer 1").first()).toBeVisible();
  expect(await page.evaluate(() => window.dataLayer)).toBeUndefined();
  expect(seen.external).toEqual([]);
});
test("Google's ad script loads once across pages and only with consent", async ({
  page,
}) => {
  const site = { ...config, ads: "live" };
  let seen = await setup(page, {
    site,
    session: { ads: liveAds },
    cookie: "1.0.0.1",
    nonce: true,
  });
  await page.goto("/#catalog");
  await expect(page.getByText("Synthetic Racer 1").first()).toBeVisible();
  await expect(page.locator(".ad-slot")).toHaveCount(0);
  expect(seen.external).toEqual([]);
  await page.unrouteAll();
  seen = await setup(page, {
    site,
    session: { ads: liveAds },
    cookie: "1.0.1.1",
    nonce: true,
  });
  await page.reload();
  await expect(page.locator(".ad-slot")).toHaveCount(2);
  await expect(page.locator(".ad-feed ins")).toHaveAttribute(
    "data-ad-slot",
    "111111",
  );
  expect(await page.evaluate(() => window.adsbygoogle.length)).toBe(2);
  await page.evaluate(() => (location.hash = "help"));
  await expect(page.locator(".ad-slot")).toHaveCount(0);
  await page.evaluate(() => (location.hash = "catalog"));
  await expect(page.locator(".ad-slot")).toHaveCount(2);
  await expect
    .poll(() => page.evaluate(() => window.adsbygoogle.length))
    .toBe(4);
  expect(
    seen.external.filter((u) => u.includes("adsbygoogle.js")),
  ).toHaveLength(1);
});
test("a page the server did not open for ads, a short page and the emergency switch show none", async ({
  page,
}) => {
  let seen = await setup(page, {
    site: { ...config, ads: "live" },
    session: { ads: liveAds },
    cookie: "1.1.1.1",
  });
  await page.goto("/#catalog");
  await expect(page.getByText("Synthetic Racer 1").first()).toBeVisible();
  await expect(page.locator(".ad-slot")).toHaveCount(0);
  await page.unrouteAll();
  seen = await setup(page, {
    site: { ...config, ads: "live" },
    session: { ads: liveAds },
    cookie: "1.0.1.1",
    nonce: true,
    items: 12,
  });
  await page.reload();
  await expect(page.locator(".ad-slot")).toHaveCount(1);
  await page.unrouteAll();
  // The session still says "live"; the site settings already say "off".
  seen = await setup(page, {
    site: config,
    session: { ads: liveAds },
    cookie: "1.0.1.1",
    nonce: true,
  });
  await page.reload();
  await expect(page.getByText("Synthetic Racer 1").first()).toBeVisible();
  await expect(page.locator(".ad-slot")).toHaveCount(0);
  expect(seen.external).toEqual([]);
});
test("a blocked ad network does not disturb the page", async ({ page }) => {
  const seen = await setup(page, {
    site: { ...config, ads: "live" },
    session: { ads: liveAds },
    cookie: "1.0.1.1",
    nonce: true,
    brokenAds: true,
  });
  await page.goto("/#catalog");
  await expect(page.locator(".ad-slot ins").first()).toHaveCSS(
    "visibility",
    "hidden",
  );
  await expect(page.getByText("Synthetic Racer 1").first()).toBeVisible();
  expect(seen.errors).toEqual([]);
});
test("legal pages are public, name what is missing and say that they are drafts", async ({
  page,
}) => {
  await setup(page, { signedIn: false, cookie: "1.0.0.0" });
  for (const [hash, title] of [
    ["privacy", "Gizlilik politikası"],
    ["cookies", "Çerez politikası"],
    ["terms", "Kullanım koşulları"],
    ["kvkk", "KVKK aydınlatma metni"],
  ]) {
    await page.goto("/#" + hash);
    await expect(
      page.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();
    await expect(page.getByRole("note")).toContainText("taslaktır");
    await fits(page);
  }
  await expect(
    page.getByText("[Şirket unvanı henüz girilmedi]").first(),
  ).toBeVisible();
  await page.goto("/#cookie-preferences");
  await page.getByRole("switch", { name: /^Tercih/ }).check();
  await page.getByRole("button", { name: "Tercihlerimi kaydet" }).click();
  await expect(page.getByText("Çerez tercihlerin kaydedildi.")).toBeVisible();
  expect(await stored(page)).toBe("1.0.0.1");
});
const settings = {
  enabled: false,
  killSwitch: false,
  hideForAdmins: true,
  hideForPro: true,
  testMode: true,
  web: {
    enabled: true,
    clientId: "",
    slot: "",
    manualAds: true,
    autoAds: false,
    consentReady: false,
  },
  android: { enabled: true },
  ios: { enabled: true },
  domains: [],
  places: {},
  home: false,
  catalog: true,
  feed: false,
  detail: true,
  collection: true,
  scan: true,
  everyScans: 3,
  minMinutes: 10,
  perDay: 4,
};
const day = Array.from({ length: 30 }, () => ({
  day: "2026-12-31",
  impressions: 0,
  clicks: 0,
}));
test("switching real ads on asks first; leaving with unsaved changes warns", async ({
  page,
}) => {
  const seen = await setup(page, {
    session: admin,
    cookie: "1.0.0.1",
    answers: {
      "/admin/ads": { version: 3, value: settings, days: day, places: [] },
      "/admin/settings-history": [
        {
          id: "1",
          action: "settings.ads",
          reason: "Yönetim panelinden değiştirildi: enabled.",
          created_at: "2026-12-31T10:00:00Z",
          actor_name: "Sentetik",
        },
      ],
    },
  });
  await page.goto("/#admin-ads");
  await expect(
    page.getByRole("switch", { name: /^Otomatik reklamlar/ }),
  ).toBeDisabled();
  await expect(page.getByRole("button", { name: "Kaydet" })).toBeDisabled();
  await page.getByRole("switch", { name: /^Reklamlar açık/ }).check();
  await page.getByRole("switch", { name: /^Deneme modu/ }).uncheck();
  await fits(page);
  await shot(page, "admin-ads");
  page.once("dialog", (d) => d.dismiss());
  await page.locator(".admin-back").click();
  await expect(page).toHaveURL(/#admin-ads$/);
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect(page.getByRole("dialog")).toContainText(
    "Gerçek reklamlara geçiyorsun",
  );
  expect(seen.writes).toHaveLength(0);
  await page.getByRole("button", { name: "Onayla ve kaydet" }).click();
  await expect.poll(() => seen.writes.length).toBe(1);
  expect(seen.writes[0].body).toMatchObject({
    version: 3,
    value: { enabled: true, testMode: false, domains: [] },
  });
});
test("cancel brings the stored values back", async ({ page }) => {
  await setup(page, {
    session: admin,
    cookie: "1.0.0.1",
    answers: {
      "/admin/site": {
        version: 1,
        value: {
          brand: "HotCollect",
          company: "",
          address: "",
          email: "",
          domain: "",
          consentVersion: 1,
          legalReviewed: false,
        },
      },
      "/admin/settings-history": [],
    },
  });
  await page.goto("/#admin-site");
  await page.getByLabel("Marka adı").fill("Deneme");
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await expect(page.getByLabel("Marka adı")).toHaveValue("HotCollect");
  await fits(page);
});
test("diagnostics separate what is set from what works, with the reason", async ({
  page,
}) => {
  await setup(page, {
    session: admin,
    cookie: "1.0.0.1",
    answers: {
      "/admin/diagnostics": {
        stage: "production",
        stageName: "canlı",
        host: "gecici.example.test",
        temporaryHost: true,
        versions: [],
        rows: [
          {
            key: "adsense",
            label: "Web reklamları (AdSense)",
            configured: true,
            active: false,
            state: "Kapalı",
            reasons: [
              "Bu alan adı izin verilen reklam alan adları listesinde değil.",
            ],
          },
        ],
      },
      "/admin/settings-history": [],
    },
  });
  await page.goto("/#admin-diagnostics");
  const row = page.locator(".diagnostics > li");
  await expect(row).toContainText("Ayarlandı");
  await expect(row).toContainText("Etkin değil");
  await expect(row).toContainText("listesinde değil");
  await fits(page);
  await shot(page, "diagnostics");
});
test("an administrator adds bonus scans with a reason and a second look", async ({
  page,
}) => {
  const id = "11111111-1111-1111-1111-111111111111";
  const seen = await setup(page, {
    session: admin,
    cookie: "1.0.0.1",
    answers: {
      "/access/summary": {},
      "/access/appeals": [],
      "/access/users": {
        total: 1,
        baseScanLimit: 5,
        items: [
          {
            public_id: id,
            display_name: "Sentetik Üye",
            account_status: "Active",
            access_version: 4,
            created_at: "2026-11-02T10:00:00Z",
            pro: false,
            ai_used: 5,
            ai_bonus: 0,
            scan_limit: null,
          },
        ],
      },
      [`/access/users/${id}/credits`]: {
        version: 4,
        pro: false,
        hotPoints: 2,
        hasMore: false,
        rights: {
          base: 5,
          override: null,
          limit: 5,
          used: 5,
          standardLeft: 0,
          bonus: 0,
          total: 0,
        },
        entries: [
          {
            id: "e",
            account: "point",
            type: "PhotoReward",
            amount: 1,
            balance_before: null,
            balance_after: null,
            reason: "Onaylanan fotoğraf",
            created_at: "2026-12-30T10:00:00Z",
          },
        ],
      },
    },
  });
  await page.goto("/#admin-users");
  await page.getByRole("button", { name: "Haklar ve puanlar" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Miktar").fill("10");
  await dialog.getByLabel("Açıklama").fill("Sentetik deneme");
  await dialog.getByRole("button", { name: "Devam" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "bakiyesi 0 yerine 10 olur",
  );
  await shot(page, "credits");
  expect(seen.writes).toHaveLength(0);
  await dialog.getByRole("button", { name: "Onayla" }).click();
  await expect.poll(() => seen.writes.length).toBe(1);
  expect(seen.writes[0]).toMatchObject({
    path: `/access/users/${id}/credits`,
    method: "POST",
    body: {
      account: "scan",
      type: "AdminGrant",
      amount: 10,
      reason: "Sentetik deneme",
    },
  });
  expect(seen.writes[0].body.key).toMatch(/^[0-9a-f-]{36}$/);
  await fits(page);
});
