import { test, expect } from "@playwright/test";
const car = {
  variant_id: "00000000-0000-0000-0000-000000000001",
  photo_id: null,
  catalog: { title: "Synthetic Racer GT", sku: "ABC12", release_year: 2020 },
};
const price = {
  amount: 250,
  listAmount: 350,
  currency: "TRY",
  percent: 28,
  showOldPrice: false,
  termsUrl: "https://example.test/sozlesme",
  privacyUrl: "",
};
const ads = {
  test: true,
  web: { mode: "test", clientId: "", slot: "" },
  placements: { catalog: true, detail: true, collection: true, scan: true },
};
// Every API answer is synthetic; no payment company, ad network or AI service is contacted.
async function setup(
  page,
  {
    plan = "Standard",
    aiLeft = 5,
    hotPoints = 0,
    subscription = null,
    web = false,
    ocr = "",
    found = false,
    session = {},
    signedIn = true,
    recognition = null,
    answers = {},
    allowed = true,
  } = {},
) {
  const seen = { writes: [], analyses: [], diagnostics: [], external: [] };
  // "allowed": a member who ticked the Gemini permission before; it starts unticked for everybody else.
  await page.addInitScript((allowed) => {
    localStorage.setItem("hotcollect-guide-Loose", "done");
    localStorage.setItem("hotcollect-guide-Carded", "done");
    if (allowed) localStorage.setItem("hotcollect-ai-trial-consent", "yes");
  }, allowed);
  await page.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (!["localhost", "127.0.0.1"].includes(url.hostname)) {
      seen.external.push(url.href);
      return route.abort();
    }
    if (url.pathname.endsWith("/worker.min.js")) {
      const lines = ocr
        ? [
            {
              text: ocr,
              words: ocr.split(" ").map((text) => ({ text, confidence: 95 })),
            },
          ]
        : [];
      return route.fulfill({
        contentType: "text/javascript",
        body: `self.onmessage=({data:m})=>self.postMessage({workerId:m.workerId,jobId:m.jobId,action:m.action,status:'resolve',data:m.action==='recognize'?{blocks:${JSON.stringify([{ paragraphs: [{ lines }] }])}}:{}});`,
      });
    }
    if (!url.pathname.startsWith("/api/v1/")) return route.continue();
    const path = url.pathname.slice(7),
      method = request.method();
    if (answers[path] && method === "GET")
      return route.fulfill({ json: answers[path] });
    if (path === "/ocr-diagnostics") {
      seen.diagnostics.push(request.postDataJSON());
      return route.fulfill({ status: 204 });
    }
    if (path === "/recognitions" && method === "POST") {
      seen.analyses.push(request.postDataJSON());
      return route.fulfill(
        recognition || {
          status: 402,
          json: { error: "Hakkın doldu.", code: "pro_required" },
        },
      );
    }
    if (method !== "GET") {
      seen.writes.push({ path, method, body: request.postDataJSON() });
      return path === "/membership/checkout"
        ? route.fulfill({
            status: 400,
            json: { error: "Telefonu kontrol et." },
          })
        : route.fulfill({ status: 204 });
    }
    if (path === "/config") return route.fulfill({ json: { ads: "test", consentVersion: 1, scanLimit: 5, site: {} } });
    const json =
      path === "/session"
        ? {
            authenticated: signedIn,
            name: "Sentetik",
            plan,
            ads: plan === "Pro" ? null : ads,
            aiTrial: false,
            ...session,
          }
        : path === "/membership"
          ? {
              plan,
              staff: false,
              subscription,
              aiLimit: 5,
              aiUsed: 5 - (aiLeft ?? 5),
              hotPoints,
              aiLeft: plan === "Pro" ? null : aiLeft,
              price,
              stores: { web, ios: null, android: null },
            }
          : path === "/pricing"
            ? price
            : path === "/community/mine"
              ? { username: "sentetik", generated: false }
              : path === "/catalog"
                ? {
                    items:
                      found || !url.searchParams.has("ocrModel") ? [car] : [],
                    total: 1,
                  }
                : path === "/lists"
                  ? []
                  : { items: [], total: 0 };
    return route.fulfill({ json });
  });
  return seen;
}
const photo = async (page, type = "Kartonetsiz", start = true) => {
  await page.goto("/#scan");
  await page
    .locator("article.scan-type")
    .filter({ hasText: type })
    .getByRole("button", { name: "Galeriden Yükle" })
    .click();
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "a.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64",
      ),
    });
  if (start)
    await page.getByRole("button", { name: "Analizi Başlat" }).click();
};
const shot = (page, name) =>
  page.screenshot({
    path: `../artifacts/frontend-shots/${name}-${test.info().project.name}.png`,
    fullPage: true,
  });
const fits = async (page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
  ).toBeLessThanOrEqual(1);

test("pricing shows both plans, the launch discount and no invented old price", async ({
  page,
}) => {
  await setup(page, { aiLeft: 3 });
  await page.goto("/#pro");
  await expect(
    page.getByRole("heading", { name: "Pro", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("%28 indirim")).toBeVisible();
  await expect(page.getByText(/Lansman sonrası/)).toContainText("350");
  await expect(page.locator("del")).toHaveCount(0);
  await expect(page.locator(".ai-rights")).toContainText("3/5");
  // Without a payment account the button says so instead of failing.
  await expect(
    page.locator(".plan.pro").getByRole("button", { name: "Pro'ya yükselt" }),
  ).toBeDisabled();
  await expect(page.getByText("Ödeme henüz açılmadı.")).toBeVisible();
  await expect(page.locator(".ad-slot")).toHaveCount(0);
  await fits(page);
  await shot(page, "pricing");
});
test("the account menu leads to the pricing page", async ({ page }) => {
  await setup(page);
  await page.goto("/#home");
  await page.getByLabel("Hesap menüsü").click();
  await page.getByRole("menuitem", { name: "Pro'ya yükselt" }).click();
  await expect(page).toHaveURL(/#pro$/);
});
test("visitors can read the prices before signing in", async ({ page }) => {
  await setup(page, { signedIn: false });
  await page.goto("/#pro");
  await expect(
    page.getByRole("link", { name: "Giriş yap ve Pro'ya yükselt" }),
  ).toBeVisible();
});
test("checkout sends the invoice details and shows what is wrong", async ({
  page,
}) => {
  const seen = await setup(page, { web: true });
  await page.goto("/#pro");
  await page
    .locator(".plan.pro")
    .getByRole("button", { name: "Pro'ya yükselt" })
    .click();
  const dialog = page.getByRole("dialog");
  for (const [label, value] of [
    ["Ad", "Sentetik"],
    ["Soyad", "Kişi"],
    ["Cep telefonu", "5550000000"],
    ["T.C. kimlik numarası", "10000000146"],
    ["Fatura adresi", "Deneme Sokak 1"],
    ["Şehir", "İstanbul"],
  ])
    await dialog.getByLabel(label, { exact: true }).fill(value);
  await dialog.getByRole("checkbox").check();
  await dialog.getByRole("button", { name: "Ödemeye geç" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Telefonu kontrol et.");
  expect(seen.writes[0].body).toMatchObject({
    city: "İstanbul",
    acceptTerms: true,
  });
});
test("a new web member is advised to turn renewal on", async ({ page }) => {
  const seen = await setup(page, {
    plan: "Pro",
    subscription: {
      source: "iyzico",
      paid_until: "2027-12-28T10:00:00Z",
      auto_renew: false,
    },
  });
  await page.goto("/#pro?odeme=tamam");
  await expect(
    page.getByText("Ödemen alındı, Pro planın açıldı."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Otomatik yenilemeyi aç (önerilir)" })
    .click();
  await expect
    .poll(() => seen.writes)
    .toEqual([
      { path: "/membership/renewal", method: "PUT", body: { autoRenew: true } },
    ]);
});
test("an uncarded car is read on the device before any AI scan is used", async ({
  page,
}) => {
  const seen = await setup(page, { ocr: "SYNTHETIC RACER GT", found: true });
  await photo(page);
  await expect(
    page.getByRole("heading", { name: "Aracını seç" }),
  ).toBeVisible();
  await expect(page.getByText("Synthetic Racer GT").first()).toBeVisible();
  expect(seen.analyses).toHaveLength(0);
  await expect
    .poll(() => seen.diagnostics)
    .toMatchObject([{ kind: "Loose", outcome: "matched" }]);
  await page.getByRole("button", { name: "Yeniden tara" }).click();
  await expect.poll(() => seen.analyses.length).toBe(1);
});
test("without AI scans left an unreadable car ends in the Pro offer", async ({
  page,
}) => {
  const seen = await setup(page, { aiLeft: 0 });
  await photo(page);
  await expect(
    page.getByRole("heading", { name: "Maalesef fotoğraf çözümlenemedi" }),
  ).toBeVisible();
  await expect(
    page.locator(".pro-offer").getByRole("link", { name: "Pro'ya yükselt" }),
  ).toHaveAttribute("href", "#pro");
  expect(seen.analyses).toHaveLength(0);
  await fits(page);
  await shot(page, "offer");
});
test("rejecting the device's results without AI scans left shows the Pro offer in view", async ({
  page,
}) => {
  const seen = await setup(page, {
    ocr: "SYNTHETIC RACER GT",
    found: true,
    aiLeft: 0,
  });
  await photo(page);
  await page.getByRole("button", { name: "Yeniden tara" }).click();
  await expect(
    page.getByRole("heading", { name: "Maalesef fotoğraf çözümlenemedi" }),
  ).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Aracını seç" })).toBeHidden();
  expect(seen.analyses).toHaveLength(0);
});
test("a carded photo without AI scans left shows the offer without asking for AI", async ({
  page,
}) => {
  const seen = await setup(page, { aiLeft: 0, session: { aiTrial: true } });
  await photo(page, "Kartonetli");
  await expect(
    page.getByRole("heading", { name: "Maalesef fotoğraf çözümlenemedi" }),
  ).toBeInViewport();
  expect(seen.analyses).toHaveLength(0);
});
test("after the free scans one Hot Point pays for an AI scan, and it says so first", async ({
  page,
}) => {
  const seen = await setup(page, { aiLeft: 0, hotPoints: 2 });
  await photo(page, "Kartonetli", false);
  await expect(page.getByText(/1 Hot Point kullanılır; 2 puanın/)).toBeVisible();
  await expect(page.getByRole("checkbox")).toBeChecked();
  expect(seen.analyses).toHaveLength(0);
  await page.getByRole("button", { name: "Analizi Başlat" }).click();
  await expect.poll(() => seen.analyses.length).toBe(1);
  expect(seen.analyses[0].useHotPoint).toBe(true);
});
test("the server's own limit also ends in the Pro offer", async ({ page }) => {
  const seen = await setup(page, { aiLeft: 1 });
  await photo(page);
  await expect(
    page.getByRole("heading", { name: "Maalesef fotoğraf çözümlenemedi" }),
  ).toBeVisible();
  expect(seen.analyses).toHaveLength(1);
});
test("the free trial's data use is explained and the permission starts unticked", async ({
  page,
}) => {
  const seen = await setup(page, { session: { aiTrial: true }, allowed: false });
  await photo(page);
  await expect(
    page.getByText(/Google fotoğrafları kendi ürünlerini/),
  ).toBeVisible();
  await expect(page.locator(".consent input")).not.toBeChecked();
  await expect(page.getByText(/yukarıdaki izni işaretleyip/)).toBeVisible();
  expect(seen.analyses).toHaveLength(0);
});
test("asking for AI without the permission keeps the results and says what to do", async ({
  page,
}) => {
  const seen = await setup(page, { ocr: "ABC12", found: true, allowed: false });
  await photo(page);
  await page.getByRole("button", { name: "Yeniden tara" }).click();
  await expect(
    page.getByRole("heading", { name: "Yapay zekâ için iznin gerekiyor" }),
  ).toBeInViewport();
  await expect(page.locator(".vehicle-card")).toHaveCount(1);
  expect(seen.analyses).toHaveLength(0);
  await page.locator(".consent input").check();
  await page.getByRole("button", { name: "Yeniden tara" }).click();
  await expect.poll(() => seen.analyses.length).toBe(1);
});
test("ads appear for Standard and never for Pro", async ({ page }) => {
  await setup(page);
  await page.goto("/#catalog");
  await expect(page.locator(".ad-slot")).toHaveCount(1);
  await page.unrouteAll();
  const seen = await setup(page, { plan: "Pro" });
  await page.reload();
  await expect(page.getByText("Synthetic Racer GT").first()).toBeVisible();
  await expect(page.locator(".ad-slot")).toHaveCount(0);
  expect(seen.external).toHaveLength(0);
});
const admin = {
  admin: true,
  owner: true,
  permissions: [],
};
test("administrators filter by plan, read usage and grant Pro", async ({
  page,
}) => {
  const seen = await setup(page, {
    plan: "Pro",
    session: admin,
    answers: {
      "/access/summary": {
        members: 3,
        pro: 1,
        standard: 2,
        used_up: 1,
        ai_scans: 7,
        active_7: 2,
        active_30: 3,
        joined_30: 1,
      },
      "/access/users": {
        total: 1,
        items: [
          {
            public_id: "11111111-1111-1111-1111-111111111111",
            display_name: "Sentetik Üye",
            account_status: "Active",
            access_version: 4,
            created_at: "2026-11-02T10:00:00Z",
            pro: false,
            plan_source: null,
            plan_until: null,
            ai_used: 5,
            device_scans: 12,
            days_used: 9,
            last_day: "2026-12-27",
            vehicles: 31,
            copies: 34,
            lists: 3,
            list_vehicles: 8,
          },
        ],
      },
      "/access/appeals": [],
    },
  });
  await page.goto("/#admin-users");
  const card = page.locator(".access-card");
  await expect(card).toContainText("5/5");
  await expect(card).toContainText("31 (34 kopya)");
  const filtered = page.waitForRequest(/access\/users\?.*plan=Standard/);
  await page.getByRole("combobox", { name: /^Plan/ }).selectOption("Standard");
  await filtered;
  await fits(page);
  await shot(page, "members");
  await card.getByRole("button", { name: "Pro yap" }).click();
  await page.getByLabel("Gerekçe").fill("Sentetik deneme");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect
    .poll(() => seen.writes)
    .toEqual([
      {
        path: "/access/users/11111111-1111-1111-1111-111111111111/plan",
        method: "PUT",
        body: {
          plan: "Pro",
          reason: "Sentetik deneme",
          version: 4,
          until: null,
        },
      },
    ]);
});
test("ad and payment settings are saved with their version", async ({
  page,
}) => {
  const units = { appId: "", banner: "", interstitial: "" };
  const days = Array.from({ length: 30 }, (_, i) => ({
    day: new Date(Date.UTC(2026, 10, 29 + i)).toISOString().slice(0, 10),
    impressions: (i * 37) % 90,
    clicks: i % 4,
  }));
  const seen = await setup(page, {
    plan: "Pro",
    session: admin,
    answers: {
      "/admin/ads": {
        version: 2,
        updatedAt: null,
        days,
        places: [
          { platform: "web", placement: "catalog", impressions: 40, clicks: 2 },
        ],
        value: {
          enabled: false,
          testMode: true,
          web: { clientId: "", slot: "" },
          android: units,
          ios: units,
          catalog: true,
          detail: true,
          collection: true,
          scan: true,
          everyScans: 3,
          minMinutes: 10,
          perDay: 4,
        },
      },
      "/admin/pricing": { version: 0, updatedAt: null, value: price },
      "/admin/payments": {
        subscriptions: [],
        settings: {
          version: 1,
          updatedAt: null,
          saved: { apiKey: true, secretKey: false, serviceAccount: false },
          value: {
            iyzico: {
              enabled: false,
              sandbox: true,
              planCode: "",
              apiKey: "",
              secretKey: "",
            },
            apple: { enabled: false, bundleId: "", productId: "" },
            google: {
              enabled: false,
              packageName: "",
              productId: "",
              serviceAccount: "",
            },
          },
        },
      },
    },
  });
  await page.goto("/#admin-ads");
  await page.getByLabel("Kaç taramada bir?").fill("5");
  await page.getByRole("switch", { name: /^Reklamlar açık/ }).check();
  await fits(page);
  await shot(page, "ads");
  await page.getByRole("button", { name: "Kaydet" }).click();
  await expect.poll(() => seen.writes.length).toBe(1);
  expect(seen.writes[0].body).toMatchObject({
    version: 2,
    value: { enabled: true, everyScans: 5 },
  });
  await page.goto("/#admin-plans");
  await expect(page.getByLabel("API anahtarı")).toHaveAttribute(
    "placeholder",
    /Kayıtlı/,
  );
  await fits(page);
  await shot(page, "payments");
});
