import { test, expect } from "@playwright/test";
const variant = "00000000-0000-0000-0000-000000000312",
  space = "00000000-0000-0000-0000-000000000313",
  post = "00000000-0000-0000-0000-000000000314";
async function mock(
  page,
  {
    generated = false,
    owned = false,
    garageError = false,
    collectionError = false,
  } = {},
) {
  const writes = [];
  let named = !generated;
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      url = new URL(r.url()),
      p = url.pathname;
    if (p === "/api/v1/local-images/lookup") return route.fulfill({ json: {} });
    if (r.method() !== "GET") {
      writes.push({ path: p, method: r.method(), body: r.postDataJSON() });
      if (
        (garageError && p.endsWith("/members")) ||
        (collectionError && p === "/api/v1/collection")
      )
        return route.fulfill({
          status: 503,
          json: { error: "Geçici servis hatası." },
        });
      if (p.endsWith("/mine/username")) named = true;
      return route.fulfill(
        p === "/api/v1/collection"
          ? { json: { id: variant } }
          : { status: 204 },
      );
    }
    let json = [];
    if (p.endsWith("/session"))
      json = {
        authenticated: true,
        name: "Sema Test",
        accountStatus: "Active",
        publicId: "00000000-0000-0000-0000-000000000399",
      };
    else if (p === "/api/v1/community/mine")
      json = {
        username: named ? "sema-garaj" : "hc-123",
        slug: named ? "sema-garaj" : "hc-123",
        display_name: "Sema",
        name: "Mini Garajım",
        public: true,
        generated: !named,
        version: 1,
        featured: [],
        public_lists: [{ id: "list-1", public: false, space_id: null }],
      };
    else if (p === "/api/v1/lists")
      json = [{ id: "list-1", name: "Favorilerim", count: 3 }];
    else if (p === "/api/v1/catalog/" + variant)
      json = {
        variant_id: variant,
        owned,
        catalog: { title: "Test Skyline" },
        images: [],
      };
    else if (p === "/api/v1/community/spaces")
      json = {
        items: [{ id: space, name: "JDM Rafı", public: true, vehicles: 2 }],
        hasMore: false,
        page: 1,
      };
    else if (p === "/api/v1/community/content")
      json = {
        items: [
          {
            id: post,
            kind: "Topic",
            title: "Yeni rafım",
            body: "Japon klasikleri.",
            author_name: "Emre",
            author_username: "emre94",
            author_slug: "emre94",
            created_at: "2026-12-20T10:00:00Z",
            likes: 0,
          },
        ],
        hasMore: false,
        page: 1,
      };
    else if (p === "/api/v1/catalog")
      json = {
        items: [
          { variant_id: variant, owned, catalog: { title: "Test Skyline" } },
        ],
        total: 1,
      };
    else if (p.endsWith("/hot-points")) json = { total: 0 };
    else if (p.includes("/collection") || p.includes("/explore"))
      json = { items: [], hasMore: false, page: 1, total: 0 };
    return route.fulfill({ json });
  });
  return writes;
}
test("first sign-in asks for a username before anything else", async ({
  page,
}) => {
  const writes = await mock(page, { generated: true });
  await page.goto("/#collection");
  await expect(
    page.getByRole("heading", { name: "Kullanıcı adını belirle" }),
  ).toBeVisible();
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await page.getByLabel("Kullanıcı adı").fill("@sema-garaj");
  await page.getByRole("button", { name: "Devam et" }).click();
  await expect(page.getByRole("heading", { name: "Ana Sayfa" })).toBeVisible();
  expect(writes).toEqual([
    {
      path: "/api/v1/community/mine/username",
      method: "PUT",
      body: { username: "sema-garaj" },
    },
  ]);
});
test("avatar menu links profile, settings, garage settings and sign-out", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/#collection");
  await page.getByLabel("Hesap menüsü").click();
  const menu = page.locator(".account-menu [role=menu]");
  await expect(menu.getByRole("menuitem", { name: "Profil" })).toHaveAttribute(
    "href",
    "/u/sema-garaj",
  );
  await expect(
    menu.getByRole("menuitem", { name: "Ayarlarım" }),
  ).toHaveAttribute("href", "#profile");
  await expect(
    menu.getByRole("menuitem", { name: "Garaj ayarları" }),
  ).toHaveAttribute("href", "#garage-settings");
  await expect(
    menu.getByRole("menuitem", { name: "Oturumu kapat" }),
  ).toBeVisible();
  await page.goto("/#garage-settings");
  await expect(
    page.getByRole("heading", { name: "Garaj ayarları", level: 1 }),
  ).toBeVisible();
  await expect(page.getByText("Profil görünürlüğü")).toHaveCount(0);
  await expect(page.getByText("Liste paylaşımı")).toHaveCount(0);
});
test("topics have no inline new-topic form and authors open their profile", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/#community?tab=topics");
  await expect(page.getByText("Yeni rafım").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "Konu aç" })).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /Emre/ }).first(),
  ).toHaveAttribute("href", "/u/emre94");
  const search = page.getByRole("searchbox", { name: "Toplulukta ara" });
  const icon = page.locator(".social-search svg");
  const [a, b] = [await search.boundingBox(), await icon.boundingBox()];
  expect(Math.abs(a.y + a.height / 2 - (b.y + b.height / 2))).toBeLessThan(8);
});
test("adding to the collection can also add to chosen garages", async ({
  page,
}) => {
  const writes = await mock(page);
  await page.goto("/#catalog");
  await page
    .getByRole("button", { name: /Koleksiyon|ekle/i })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /JDM Rafı/ }).check();
  await dialog
    .getByRole("button", { name: /Ekle|Kaydet/ })
    .last()
    .click();
  const saved = () => writes.filter((w) => !w.path.includes("local-images"));
  await expect.poll(() => saved().length).toBe(2);
  expect(saved()[0].path).toBe("/api/v1/collection");
  expect(saved()[1]).toEqual({
    path: `/api/v1/community/spaces/${space}/members`,
    method: "POST",
    body: { variantIds: [variant] },
  });
});
test("vehicle detail add-to-collection also offers garages", async ({
  page,
}) => {
  const writes = await mock(page);
  await page.goto("/#catalog/" + variant);
  await page.getByRole("button", { name: "Koleksiyonuma Ekle" }).click();
  const dialog = page.getByRole("dialog");
  const box = dialog.getByRole("checkbox", { name: /JDM Rafı/ });
  expect((await box.boundingBox()).width).toBeLessThan(24);
  await box.check();
  await dialog
    .getByRole("button", { name: /Ekle|Kaydet/ })
    .last()
    .click();
  const saved = () => writes.filter((w) => !w.path.includes("local-images"));
  await expect.poll(() => saved().length).toBe(2);
  expect(saved()[1]).toEqual({
    path: `/api/v1/community/spaces/${space}/members`,
    method: "POST",
    body: { variantIds: [variant] },
  });
});
for (const detail of [false, true]) {
  for (const owned of [false, true]) {
    test(`${detail ? "detail" : "catalog"}: garage failure closes the saved ${owned ? "copy" : "vehicle"} form`, async ({
      page,
    }) => {
      const writes = await mock(page, { owned, garageError: true });
      await page.goto("/#catalog" + (detail ? "/" + variant : ""));
      await page
        .getByRole("button", { name: /Koleksiyon|ekle/i })
        .first()
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("checkbox", { name: /JDM Rafı/ }).check();
      await dialog
        .getByRole("button", { name: /Ekle|Kaydet/ })
        .last()
        .click();
      await expect(dialog).toHaveCount(0);
      await expect(page.getByRole("status")).toContainText(
        "Araç koleksiyonuna eklendi. Bazı garajlara eklenemedi",
      );
      const copies = writes.filter((w) => w.path === "/api/v1/collection");
      expect(copies).toHaveLength(1);
      expect(copies[0].body.addCopy).toBe(owned);
      expect(writes.filter((w) => w.path.endsWith("/members"))).toHaveLength(1);
    });
  }
  test(`${detail ? "detail" : "catalog"}: collection failure keeps the form and never shares`, async ({
    page,
  }) => {
    const writes = await mock(page, { collectionError: true });
    await page.goto("/#catalog" + (detail ? "/" + variant : ""));
    await page
      .getByRole("button", { name: /Koleksiyon|ekle/i })
      .first()
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("checkbox", { name: /JDM Rafı/ }).check();
    await dialog
      .getByRole("button", { name: /Ekle|Kaydet/ })
      .last()
      .click();
    await expect(page.getByRole("status")).toContainText("Geçici servis hatası.");
    await expect(dialog).toBeVisible();
    expect(writes.filter((w) => w.path === "/api/v1/collection")).toHaveLength(
      1,
    );
    expect(writes.filter((w) => w.path.endsWith("/members"))).toHaveLength(0);
  });
}
test("composer shows only on Akış and Konular", async ({ page }) => {
  await mock(page);
  await page.goto("/#community");
  await expect(
    page.getByRole("button", { name: "Akış", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".social-composer")).toBeVisible();
  for (const tab of ["following", "explore"]) {
    await page.goto("/#community?tab=" + tab);
    await expect(page.locator(".social-tabbar")).toBeVisible();
    await expect(page.locator(".social-composer")).toHaveCount(0);
  }
  await page.goto("/#community?tab=topics");
  await expect(page.locator(".social-composer")).toBeVisible();
});
test("list sharing uses a switch per list", async ({ page }) => {
  const writes = await mock(page);
  await page.goto("/#profile");
  const toggle = page.getByRole("switch", { name: "Favorilerim herkese açık" });
  await expect(toggle).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Özel yap" })).toHaveCount(0);
  await toggle.click();
  await expect
    .poll(() => writes.find((w) => w.path === "/api/v1/community/lists/list-1"))
    .toEqual({
      path: "/api/v1/community/lists/list-1",
      method: "PUT",
      body: { public: true },
    });
  await expect(toggle).toBeChecked();
});
