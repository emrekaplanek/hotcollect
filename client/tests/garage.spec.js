import { test, expect } from "@playwright/test";
test.use({ storageState: process.env.HOTCOLLECT_TEST_STORAGE });
// These tests create and delete real records. They must never run against the
// everyday app on port 3000, which uses the real hotmigrator database.
const isolatedUrl = process.env.HOTCOLLECT_URL || "";
const isolated =
  process.env.HOTCOLLECT_TEST_STORAGE &&
  process.env.HOTCOLLECT_E2E_ISOLATED === "1" &&
  isolatedUrl &&
  !/^https?:\/\/(localhost|127\.0\.0\.1):3000\/?$/.test(isolatedUrl);
test.beforeEach(async ({ page }) => {
  test.skip(
    !isolated,
    "Requires HOTCOLLECT_E2E_ISOLATED=1, HOTCOLLECT_TEST_STORAGE and a HOTCOLLECT_URL for an app instance on the hotmigrator_test database",
  );
  await page.goto("/#home");
  await expect(
    page.getByRole("heading", { name: "Ana Sayfa", level: 1 }),
  ).toBeVisible();
});
test("catalog search, pagination and variant details", async ({ page }) => {
  await page.goto("/#catalog");
  const search = page.getByRole("textbox", { name: "Katalogda ara" });
  await search.fill("CFH97");
  await expect(page.getByText("2 çeşit", { exact: true })).toBeVisible();
  await expect(page.locator(".vehicle-card")).toHaveCount(2);
  await page.locator(".vehicle-open").first().click();
  await expect(
    page.getByRole("heading", { level: 1, name: "'68 COPO Camaro" }),
  ).toBeVisible();
  await expect(page.getByText("Jant", { exact: true })).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/varyant/i);
});
test("themes, navigation and responsive overflow", async ({
  page,
}, testInfo) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const route of [
      "home",
      "catalog",
      "collection",
      "lists",
      "stats",
      "scan",
      "profile",
    ]) {
      await page.goto("/#" + route);
      await page.locator("main").waitFor();
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        .toBe(true);
    }
  }
  await page.goto("/#profile");
  await page.getByLabel("Tema tercihi").selectOption("dark");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.getByLabel("Tema tercihi").selectOption("light");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("navigation", { name: "Mobil navigasyon" }),
  ).toBeVisible();
  await page.screenshot({
    path: `../artifacts/${testInfo.project.name}-profile.png`,
    fullPage: true,
  });
});
test("custom list creation, edit and delete", async ({ page }) => {
  await page.goto("/#lists");
  await page
    .getByRole("button", { name: "Yeni Liste Oluştur", exact: false })
    .click();
  const dialog = page.getByRole("dialog");
  const name = "Tarayıcı Testi " + Date.now();
  await dialog.getByLabel("Liste adı").fill(name);
  await dialog.getByLabel("Açıklama").fill("Otomatik test seçkisi");
  await dialog.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.getByRole("link", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: name + " düzenle" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Liste adı")
    .fill(name + " Güncel");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Kaydet", exact: true })
    .click();
  await page.getByRole("button", { name: name + " Güncel sil" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Listeyi Sil", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: name + " Güncel", exact: true }),
  ).toHaveCount(0);
});
test("carded and loose guides, gallery edit, mock result and verification", async ({
  page,
}) => {
  await page.goto("/#scan");
  const artwork = page.locator(".scan-type > .scan-artwork .scan-artwork-img");
  await expect(artwork).toHaveCount(2);
  for (const image of await artwork.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((img) => img.complete && img.naturalWidth > 0))
      .toBe(true);
  }
  await page
    .locator(".scan-type")
    .nth(1)
    .getByRole("button", { name: "Galeriden Yükle" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Kartonetsiz Çekim Rehberi" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Anladım, Devam Et" }).click();
  const buffer = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 600;
    c.height = 450;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#52657a";
    ctx.fillRect(0, 0, 600, 450);
    return c.toDataURL("image/png").split(",")[1];
  });
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "synthetic-car.png",
      mimeType: "image/png",
      buffer: Buffer.from(buffer, "base64"),
    });
  await expect(page.getByAltText("Yüklediğin araç fotoğrafı 1")).toBeVisible();
  await page.getByRole("button", { name: "Fotoğraf 1 düzenle" }).click();
  await page.getByRole("slider").fill("90");
  await page.getByRole("button", { name: "90° Döndür" }).click();
  await page.getByRole("button", { name: "Düzenlemeyi Uygula" }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Fotoğrafları Analiz Et" }).click();
  await expect(
    page.getByRole("heading", { name: "Katalog adayları" }),
  ).toBeVisible();
  await expect(
    page.getByText("Demo sonucu; fotoğraftan özellik çıkarılmadı."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Hiçbiri · Doğrulama Talebi Oluştur" })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Doğrulama talebin oluşturuldu",
  );
  await page.getByRole("button", { name: "Tür Seçimi" }).click();
  await page
    .locator(".scan-type")
    .first()
    .getByRole("button", { name: "Galeriden Yükle" })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Kartonetli Çekim Rehberi" }),
  ).toBeVisible();
});
test("camera permission failure keeps gallery available", async ({
  page,
  context,
}) => {
  await context.clearPermissions();
  await page.addInitScript(() => {
    if (navigator.mediaDevices)
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException("Denied", "NotAllowedError");
      };
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Garajım" })).toBeVisible();
  await page.goto("/#scan");
  await page
    .locator(".scan-type")
    .nth(1)
    .getByRole("button", { name: "Fotoğraf Çek" })
    .click();
  await page.getByRole("button", { name: "Anladım, Devam Et" }).click();
  await expect(page.getByRole("alert")).toContainText("Kamera izni verilmedi");
  await expect(
    page
      .locator(".camera-error")
      .getByRole("button", { name: "Galeriden Yükle", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Kameradan Çık" }).click();
});
test("camera overlay is separate from captured pixels and tracks stop", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 640;
      c.height = 480;
      const x = c.getContext("2d");
      x.fillStyle = "rgb(35,80,130)";
      x.fillRect(0, 0, 640, 480);
      const media = c.captureStream(10);
      window.testCameraStream = media;
      window.testCameraCanvas = c;
      window.testCameraTimer = setInterval(
        () => x.fillRect(0, 0, 640, 480),
        100,
      );
      return media;
    };
  });
  await page.reload();
  await expect(page.getByRole("heading", { name: "Garajım" })).toBeVisible();
  await page.goto("/#scan");
  await page
    .locator(".scan-type")
    .first()
    .getByRole("button", { name: "Fotoğraf Çek" })
    .click();
  await page.getByRole("button", { name: "Anladım, Devam Et" }).click();
  await expect(
    page.getByRole("button", { name: "Fotoğraf Çek", exact: true }),
  ).toBeEnabled();
  await expect(page.locator(".camera-stage>.ghost")).toBeVisible();
  await page.getByRole("button", { name: "Fotoğraf Çek", exact: true }).click();
  await expect(page.getByAltText("Yüklediğin araç fotoğrafı 1")).toBeVisible();
  const result = await page.evaluate(async () => {
    const image = document.querySelector(".scan-previews img");
    await image.decode();
    const c = document.createElement("canvas");
    c.width = image.naturalWidth;
    c.height = image.naturalHeight;
    const x = c.getContext("2d");
    x.drawImage(image, 0, 0);
    const pixels = x.getImageData(0, 0, c.width, c.height).data;
    let orange = 0;
    for (let i = 0; i < pixels.length; i += 4)
      if (pixels[i] > 180 && pixels[i + 1] < 170 && pixels[i + 2] < 90)
        orange++;
    return {
      orange,
      stopped: window.testCameraStream
        .getTracks()
        .every((t) => t.readyState === "ended"),
    };
  });
  expect(result.orange).toBe(0);
  expect(result.stopped).toBe(true);
});
test("collection copy form saves and removes the same physical instance", async ({
  page,
}) => {
  await page.goto("/#catalog");
  await page.getByRole("textbox", { name: "Katalogda ara" }).fill("HWT05");
  await expect(page.locator(".vehicle-card")).toHaveCount(1);
  await page.locator(".vehicle-open").click();
  await expect(
    page.getByRole("heading", { level: 1, name: "'23 Corvette Z06" }),
  ).toBeVisible();
  const add = page.getByRole("button", {
    name: /^(Koleksiyonuma Ekle|Yeni Fiziksel Kopya Ekle)$/,
  });
  await add.click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("combobox", { name: "Ambalaj", exact: true })
    .selectOption("Loose");
  await dialog
    .getByRole("combobox", { name: "Kondisyon", exact: true })
    .selectOption("Good");
  await dialog
    .getByLabel("Kişisel not")
    .fill("Playwright fiziksel kopya testi");
  await dialog.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "Araç koleksiyonuna eklendi",
  );
  await page.goto("/#collection");
  await page.getByRole("textbox", { name: "Koleksiyonumda ara" }).fill("HWT05");
  await expect(page.locator(".vehicle-card")).toHaveCount(1);
  await page.getByRole("button", { name: /Kopyalar/ }).click();
  const copy = page
    .getByRole("dialog")
    .locator("article")
    .filter({ hasText: "Playwright fiziksel kopya testi" })
    .last();
  await expect(copy).toContainText("Kartonetsiz");
  await copy.getByRole("button", { name: "Kopyayı Çıkar" }).click();
  await page
    .getByRole("dialog", { name: "Fiziksel kopya çıkarılsın mı?" })
    .getByRole("button", { name: "Kopyayı Çıkar" })
    .click();
  await expect(page.getByRole("status")).toContainText("Kopya çıkarıldı");
});

test("Google sign-in appears only after OAuth credentials are configured", async ({
  page,
}) => {
  let ready = false;
  await page.route("**/api/v1/session", (route) =>
    route.fulfill({
      json: {
        authenticated: false,
        developmentLogin: true,
        googleEnabled: true,
        google: ready,
        mock: true,
      },
    }),
  );
  await page.goto("/");
  await expect(
    page.getByText("Google girişi için sunucu yapılandırması tamamlanmalı.", {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Google ile giriş yap", exact: true }),
  ).toHaveCount(0);
  ready = true;
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Google ile giriş yap", exact: true }),
  ).toHaveAttribute("href", "/auth/google");
});

test("admin queue filters, reviews and notifies without creating a collection item", async ({
  page,
}) => {
  const marker = "Admin tarayıcı testi " + Date.now();
  const image = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 500;
    c.height = 350;
    const x = c.getContext("2d");
    x.fillStyle = "#536c89";
    x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#fff";
    x.fillText(String(Date.now()), 10, 50);
    return {
      mimeType: "image/png",
      data: c.toDataURL("image/png").split(",")[1],
    };
  });
  const headers = { "X-HotCollect": "1" };
  const analyzed = await page.request.post("/api/v1/recognitions", {
    headers,
    data: { scanType: "Loose", images: [image], aiConsent: true },
  });
  expect(analyzed.ok()).toBeTruthy();
  const analysis = await analyzed.json();
  const created = await page.request.post("/api/v1/verifications", {
    headers,
    data: { analysisId: analysis.id, description: marker },
  });
  expect(created.ok()).toBeTruthy();
  const request = await created.json();
  await page.goto("/#profile");
  await page.getByRole("button", { name: "Yönetici", exact: true }).click();
  await expect(
    page.getByText("Yönetici hesabı", { exact: true }),
  ).toBeVisible();
  await page.goto("/#admin-review");
  await expect(
    page.getByRole("heading", {
      name: "Araç ve fotoğraf doğrulama",
      level: 1,
    }),
  ).toBeVisible();
  await page.locator(".request-card").filter({ hasText: marker }).click();
  const dialog = page.getByRole("dialog", { name: "Araç Doğrulama Talebi" });
  await expect(
    dialog.getByRole("heading", {
      name: "Gemini aday önerileri (doğrulanmış katalog değildir)",
    }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("combobox", { name: "İlişkilendirilecek talep" }),
  ).toBeVisible();
  await dialog
    .getByRole("combobox", { name: "İşlem", exact: true })
    .selectOption("InReview");
  await dialog
    .getByRole("textbox", { name: "Yönetici açıklaması" })
    .fill("Tarayıcı testinde incelemeye alındı.");
  await dialog.getByRole("button", { name: "Talebi Güncelle" }).click();
  await expect(page.getByRole("status")).toContainText("Talep güncellendi");
  await page
    .getByRole("combobox", { name: "Talep durumu", exact: true })
    .selectOption("InReview");
  await expect(
    page.locator(".request-card").filter({ hasText: marker }),
  ).toBeVisible();
  const detail = await (
    await page.request.get("/api/v1/admin/verifications/" + request.id)
  ).json();
  expect(detail.request.status).toBe("InReview");
  await page.goto("/#profile");
  await page.getByRole("button", { name: "Koleksiyoncu", exact: true }).click();
  await expect(page.getByText("Yönetici hesabı", { exact: true })).toHaveCount(
    0,
  );
  const forbidden = await page.request.get("/api/v1/admin/audit");
  expect(forbidden.status()).toBe(403);
  await page.goto("/#notifications");
  await expect(
    page
      .getByText(
        "Doğrulama talebin incelemeye alındı: Tarayıcı testinde incelemeye alındı.",
      )
      .first(),
  ).toBeVisible();
});

test("list screen recovers when a deployment removes its module", async ({
  page,
}) => {
  await page.route(
    "**/assets/Lists-*.js",
    (route) => route.fulfill({ status: 404 }),
    { times: 1 },
  );
  // On phones "Listelerim" lives in the "Diğer" menu.
  const lists = page.locator('nav a[href="#lists"]:visible');
  if (!(await lists.count()))
    await page.locator(".more-menu:visible summary").click();
  await page.locator('a[href="#lists"]:visible').first().click();
  await expect(
    page.getByRole("heading", { name: "Listelerim", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".list-card").first()).toBeVisible();
  await expect(page).toHaveURL(/#lists$/);
});

test("statistics show eight distinct icons and fit every width", async ({
  page,
}) => {
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/v1/statistics") && r.status() === 200,
  );
  await page.goto("/#stats");
  const cards = page.locator(".stats-kpis .kpi");
  await expect(cards).toHaveCount(8);
  const { totals } = await (await response).json();
  const keys = [
    "physical_count",
    "variant_count",
    "model_count",
    "treasure_hunt",
    "super_treasure_hunt",
    "completed_series",
    "carded",
    "loose",
  ];
  await expect(cards.locator("strong")).toHaveText(
    keys.map((k) => Number(totals[k]).toLocaleString("tr-TR")),
  );
  const icons = await cards
    .locator(".metric-icon > svg")
    .evaluateAll((nodes) => nodes.map((n) => n.outerHTML));
  expect(new Set(icons).size).toBe(8);
  for (const width of [320, 390, 520, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await cards.evaluateAll((nodes) =>
        nodes.every((card) => {
          // Phones drop the icon and align the text to the left.
          if (innerWidth < 520) return card.scrollWidth <= card.clientWidth;
          const icon = card
            .querySelector(".metric-icon")
            .getBoundingClientRect();
          return (
            card.scrollWidth <= card.clientWidth &&
            [...card.querySelectorAll(":scope > span, :scope > strong")].every(
              (el) =>
                getComputedStyle(el).textAlign === "right" &&
                el.getBoundingClientRect().left > icon.right &&
                el.scrollWidth <= el.clientWidth,
            )
          );
        }),
      ),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("avatar opens settings without logging out", async ({ page }) => {
  const logout = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/logout")) logout.push(r.url());
  });
  await page.locator(".top-actions .avatar").click();
  await page.getByRole("menuitem", { name: "Ayarlarım" }).click();
  await expect(page).toHaveURL(/#profile$/);
  await expect(
    page.getByRole("button", { name: "Oturumu Kapat" }),
  ).toBeVisible();
  expect(logout).toHaveLength(0);
});

test("Diğer menüsünden yardıma erişilir", async ({ page }) => {
  const menu = page.locator(".more-menu:visible");
  await menu.locator("summary").click();
  await menu.getByRole("link", { name: "Yardım ve Gizlilik" }).click();
  await expect(
    page.getByRole("heading", { name: "Yardım ve Gizlilik", level: 1 }),
  ).toBeVisible();
  await expect(menu).not.toHaveAttribute("open", "");
});
