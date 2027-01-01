import { test, expect } from "@playwright/test";
const own = "00000000-0000-0000-0000-000000000021",
  missing = "00000000-0000-0000-0000-000000000022";
async function mock(page) {
  const queries = [];
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      p = url.pathname;
    let json = [];
    if (p.endsWith("/session"))
      json = {
        authenticated: true,
        name: "Test",
        owner: true,
        admin: true,
        permissions: ["UsersRead", "AdminsRead", "ModerationReview"],
      };
    else if (p === "/api/v1/community/mine")
      json = {
        username: "hc-generated",
        slug: "hc-generated",
        display_name: "Koleksiyoncu",
        name: "Garaj",
        public: true,
        featured: [],
        version: 0,
      };
    else if (p === "/api/v1/community/spaces")
      json = { items: [], page: 1, hasMore: false };
    else if (p.endsWith("/hot-points")) json = { total: 0 };
    else if (p.endsWith("/local-images/lookup")) json = {};
    else if (p.endsWith("/collection/series"))
      json = {
        items: [
          {
            name: "Test Series",
            year: "2027",
            segment: "Mainline",
            owned: 1,
            total: 2,
            verified: true,
            progress: 50,
          },
        ],
        page: 1,
        hasMore: false,
      };
    else if (p.endsWith("/collection/series/vehicles"))
      json = {
        items: [
          { variant_id: own, catalog: { title: "Owned Car" }, owned: true },
          {
            variant_id: missing,
            catalog: { title: "Missing Car" },
            owned: false,
          },
        ],
        owned: 1,
        total: 2,
        page: 1,
        pageSize: 24,
        verified: true,
      };
    else if (p.endsWith("/collection"))
      json = { items: [], total: 0, page: 1, pageSize: 24 };
    else if (p.endsWith("/access/users") || p.endsWith("/access/admins")) {
      queries.push(Object.fromEntries(url.searchParams));
      json = { items: [], total: 0, page: 1, pageSize: 24 };
    } else if (p.endsWith("/catalog/facets"))
      json = {
        release_year: [{ value: "2025" }, { value: "2027" }, { value: "2026" }],
        oem: [],
        series_name: [],
        body_color: [],
        segment: [],
        rarity: [],
      };
    else if (p.endsWith("/catalog")) {
      queries.push(Object.fromEntries(url.searchParams));
      const rarity = url.searchParams.get("rarity");
      json = {
        items: [
          {
            variant_id: rarity === "Treasure Hunt" ? missing : own,
            catalog: {
              title:
                rarity === "Treasure Hunt" ? "Second Slide" : "First Slide",
              release_year: 2027,
              rarity,
            },
          },
        ],
        total: 1,
        page: 1,
        pageSize: 24,
      };
    }
    return route.fulfill({ json });
  });
  return queries;
}
test("themes, autoplay and reduced motion", async ({ page }) => {
  await mock(page);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.goto("/#home");
  const hero = page.getByRole("region", { name: "2027 nadir araç vitrini" });
  await expect(
    hero.getByRole("heading", { name: "First Slide" }),
  ).toBeVisible();
  await page.mouse.move(0, 0);
  await page.clock.fastForward(5100);
  await expect(
    hero.getByRole("heading", { name: "Second Slide" }),
  ).toBeVisible();
  await hero.getByRole("button", { name: "Otomatik geçişi durdur" }).click();
  await page.clock.fastForward(5100);
  await expect(
    hero.getByRole("heading", { name: "Second Slide" }),
  ).toBeVisible();
  await hero.getByRole("button", { name: "Otomatik geçişi başlat" }).click();
  await page.clock.fastForward(5100);
  await expect(
    hero.getByRole("heading", { name: "First Slide" }),
  ).toBeVisible();
  const light = await hero.evaluate((n) => getComputedStyle(n).backgroundColor);
  // The surface is white glass: same colour, translucent.
  expect(light).toMatch(/^rgba?\(255, 255, 255/);
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"));
  const dark = await hero.evaluate((n) => getComputedStyle(n).backgroundColor);
  expect(light).not.toBe(dark);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.runFor(1);
  await expect(
    hero.getByRole("button", { name: "Otomatik geçişi durdur" }),
  ).toHaveCount(0);
  await page.clock.fastForward(5100);
  await expect(
    hero.getByRole("heading", { name: "First Slide" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("series tab shows all variants with owned marker, settings are next to add", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/#collection");
  await expect(
    page.getByRole("region", { name: "Koleksiyonumdaki seriler" }),
  ).toHaveCount(0);
  await expect(
    page
      .locator(".collection-heading-actions")
      .getByRole("link", { name: "Garaj ayarları" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Serilerim", exact: true }).click();
  await page.getByRole("link", { name: /Test Series.*1\/2/ }).click();
  await expect(page.getByRole("heading", { name: "Owned Car" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Missing Car" }),
  ).toBeVisible();
  await expect(
    page.getByRole("img", { name: "Koleksiyonumda", exact: true }),
  ).toHaveCount(1);
  await page.getByRole("link", { name: "Serilerime dön" }).click();
  await expect(
    page.getByRole("button", { name: "Serilerim", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
});
test("catalog browse requires image, search removes it, years descending", async ({
  page,
}) => {
  const queries = await mock(page);
  await page.goto("/#catalog");
  await expect.poll(() => queries.at(-1)?.withImage).toBe("true");
  await page.getByRole("button", { name: /Filtreler/ }).click();
  await page.getByRole("button", { name: "Çıkış yılı", exact: true }).click();
  const years = page.getByRole("checkbox").filter({ hasText: /./ });
  const labels = await page
    .locator(".multi-menu")
    .getByRole("checkbox")
    .evaluateAll((nodes) =>
      nodes.map((n) => n.closest("label").textContent.trim()),
    );
  expect(labels).toEqual(["2027", "2026", "2025"]);
  await page.keyboard.press("Escape");
  if (await page.getByRole("dialog").count())
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Kapat", exact: true })
      .click();
  await page
    .getByPlaceholder(/Model, marka|Araç, marka|Model adı|Model veya|Ara/)
    .first()
    .fill("unpictured");
  await expect.poll(() => queries.at(-1)?.q).toBe("unpictured");
  expect(queries.at(-1).withImage).toBeUndefined();
});
test("settings hide slug input and admin filters can be cleared with back link", async ({
  page,
}) => {
  const queries = await mock(page);
  await page.goto("/#profile");
  await expect(
    page.getByRole("button", { name: /Herkese açık.*Diğer koleksiyoncular/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Garaj adresi", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("group", { name: "Paylaşım tercihleri" }).getByRole("switch")).toHaveCount(6);
  await page.goto("/#admin-users");
  await page.getByLabel("Kayıt başlangıcı").fill("2026-01-01");
  await page.getByLabel("Garaj görünürlüğü").selectOption("public");
  await expect.poll(() => queries.at(-1)?.from).toBe("2026-01-01");
  await expect.poll(() => queries.at(-1)?.visibility).toBe("public");
  await page.getByRole("button", { name: "Filtreleri temizle" }).click();
  await expect.poll(() => queries.at(-1)?.visibility).toBeUndefined();
  await expect(
    page.getByRole("link", { name: "Admin Paneline Dön" }),
  ).toBeVisible();

});

test('spotlight photo stays entirely within its frame instead of growing to intrinsic grid size',async({page})=>{
 await mock(page);
 await page.route('**/api/v1/catalog?*',route=>route.fulfill({json:{items:[{variant_id:own,photo_id:'spotlight-test',catalog:{title:'Full-frame test car',release_year:2027,rarity:'Super Treasure Hunt'}}],total:1,page:1}}));
 await page.route('**/api/v1/photos/spotlight-test',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="white"/><rect x="5" y="5" width="990" height="990" fill="none" stroke="orange" stroke-width="10"/><path d="M100 580L250 580L350 400H650L780 580H900V700H100Z" fill="green"/><circle cx="280" cy="700" r="60"/><circle cx="740" cy="700" r="60"/></svg>'}));
 await page.goto('/#home');
 const frame=page.locator('.spotlight-visual'),image=frame.locator('img');
 await expect(image).toHaveJSProperty('naturalWidth',1000);
 const bounds=await frame.boundingBox(),photo=await image.boundingBox();
 expect(photo.x).toBeGreaterThanOrEqual(bounds.x+8);expect(photo.y).toBeGreaterThanOrEqual(bounds.y+8);
 expect(photo.x+photo.width).toBeLessThanOrEqual(bounds.x+bounds.width-8);
 expect(photo.y+photo.height).toBeLessThanOrEqual(bounds.y+bounds.height-8);
 expect(await image.evaluate(el=>getComputedStyle(el).objectFit)).toBe('contain');
});

test("admin return links stay left above headings", async ({ page }) => {
  await mock(page);
  for (const screen of ["admin-users", "admin-admins"]) {
    await page.goto("/#" + screen);
    const back = page.getByRole("link", { name: "Admin Paneline Dön" });
    await expect(back).toBeVisible();
    const heading = page.getByRole("heading", { name: screen === "admin-users" ? "Kullanıcılar" : "Adminler", exact: true });
    const linkBox = await back.boundingBox();
    const headingBox = await heading.boundingBox();
    expect(Math.abs(linkBox.x - headingBox.x)).toBeLessThan(2);
    expect(linkBox.y + linkBox.height).toBeLessThanOrEqual(headingBox.y);
  }
});
