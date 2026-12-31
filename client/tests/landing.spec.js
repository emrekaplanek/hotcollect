import { test, expect } from "@playwright/test";

// The page itself is under test, so its session answer is synthetic and no backend has to run.
const signedOut = (page) =>
  page.route("**/api/v1/session", (route) =>
    route.fulfill({
      json: { authenticated: false, google: true, developmentLogin: false },
    }),
  );

test("public landing promotes the product and keeps sign-in at the top right", async ({
  page,
}) => {
  const privateRequests = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/v1/") && !/api\/v1\/(session|config)$/.test(r.url()))
      privateRequests.push(r.url());
  });
  await page.route("**/api/v1/session", (route) =>
    route.fulfill({
      json: { authenticated: false, google: true, mock: true },
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Küçük araçlar. Büyük bir tutku.",
    }),
  ).toBeVisible();
  const hero = page.getByAltText("Turuncu X-ışınlı Skyline R34 illüstrasyonu");
  await expect(hero).toBeVisible();
  await expect
    .poll(() => hero.evaluate((img) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  const auth = page.getByRole("navigation", { name: "Giriş seçenekleri" });
  await expect(
    auth.getByRole("link", { name: "Google ile giriş yap", exact: true }),
  ).toHaveAttribute("href", "/auth/google?returnUrl=%2F");
  await expect(
    auth.getByRole("button", { name: "Yerel garajı aç" }),
  ).toHaveCount(0);
  await expect(page.locator(".landing-feature")).toHaveCount(4);
  const scanArtwork = page.locator(".landing-scan-frame .scan-artwork-img");
  await expect(scanArtwork).toHaveCount(2);
  for (const image of await scanArtwork.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((img) => img.complete && img.naturalWidth > 0))
      .toBe(true);
  }
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await expect(
    page.getByText(
      "Görsel tanıma bu ortamda demo modunda; gerçek araç analizi etkin değil.",
    ),
  ).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const [header, buttons] = await Promise.all([
      page.locator(".landing-header").boundingBox(),
      auth.boundingBox(),
    ]);
    expect(
      Math.abs(header.x + header.width - (buttons.x + buttons.width)),
    ).toBeLessThan(3);
    expect(buttons.y).toBeLessThan(60);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(privateRequests).toEqual([]);
});

test("landing section navigation, FAQ and theme work without signing in", async ({
  page,
}, testInfo) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signedOut(page);
  await page.goto("/");
  await page
    .getByRole("link", { name: "HotCollect’i keşfet", exact: true })
    .click();
  await expect(page).toHaveURL(/#ozellikler$/);
  await expect
    .poll(async () => (await page.locator("#ozellikler").boundingBox()).y)
    .toBeLessThan(100);
  await page
    .getByRole("link", { name: "Giriş seçenekleri", exact: true })
    .click();
  await expect(page).toHaveURL(/#giris$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(40);
  const question = page
    .locator("summary")
    .filter({ hasText: "Aynı araçtan birden fazla varsa?" });
  await question.click();
  await expect(
    page.getByText("Her çeşit koleksiyonunda yalnızca bir kez listelenir.", {
      exact: false,
    }),
  ).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (value) => localStorage.setItem("hotcollect-theme", value),
      theme,
    );
    await page.goto("/");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.screenshot({
      path: `../artifacts/landing-${testInfo.project.name}-${theme}.png`,
      fullPage: true,
      scale: "css",
      animations: "disabled",
    });
  }
  expect(errors).toEqual([]);
});

test("landing retains authentication error feedback without public development access", async ({
  page,
}) => {
  await signedOut(page);
  await page.goto("/?authError=google");
  await expect(page.getByRole("alert")).toContainText(
    "Google girişi tamamlanamadı.",
  );
  await page
    .getByRole("link", { name: "Giriş seçenekleri", exact: true })
    .click();
  await expect(page).toHaveURL(/#giris$/);
  await expect(page.getByText("Yerel geliştirme profilleri")).toHaveCount(0);
});

test("a running backend refuses development sign-in", async ({ request }) => {
  const answer = await request.get("/api/v1/session").catch(() => null);
  test.skip(!answer?.ok(), "Needs a running backend.");
  expect((await answer.json()).developmentLogin).toBe(false);
  for (const mode of ["collector", "second", "admin", "owner"]) {
    const response = await request.post("/api/v1/development-login/" + mode, {
      headers: { "X-HotCollect": "1" },
    });
    expect([401, 403, 404]).toContain(response.status());
  }
});

test("brand scan moves across the car in both themes and respects reduced motion", async ({
  page,
}) => {
  await signedOut(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const logo = page.locator(".landing-brand .logo");
  const bar = logo.locator(".scan-bar");
  await expect(bar).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (t) => (document.documentElement.dataset.theme = t),
      theme,
    );
    await expect(logo.locator("img.logo-" + theme)).toBeVisible();
    const positions = await bar.evaluate((el) => {
      const animation = el.getAnimations()[0];
      animation.pause();
      const width = el.closest(".logo").getBoundingClientRect();
      return [0, 2200, 4400].map((time) => {
        animation.currentTime = time;
        const rect = el.getBoundingClientRect();
        return (rect.x - width.x) / width.width;
      });
    });
    expect(positions[0]).toBeGreaterThan(0.43);
    expect(positions[1]).toBeGreaterThan(0.93);
    expect(positions[2]).toBeCloseTo(positions[0]);
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(bar).toHaveCSS("animation-name", "none");
});
