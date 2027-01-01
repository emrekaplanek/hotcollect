import { test, expect } from "@playwright/test";
const user = "00000000-0000-0000-0000-000000000821",
  space = "00000000-0000-0000-0000-000000000822",
  variant = "00000000-0000-0000-0000-000000000823",
  photo = "00000000-0000-0000-0000-000000000824",
  imageHash = "a".repeat(64);
async function mock(
  page,
  own = true,
  { approved = false, local = false, broken = false, lists = [] } = {},
) {
  // Serve the SPA shell for fixture profiles even when the server has no matching user.
  await page.route("**/u/emre94", async (route) => {
    if (!route.request().isNavigationRequest()) return route.fallback();
    return route.fulfill({ response: await page.request.get("/") });
  });
  const writes = [];
  const vehicle = {
    variant_id: variant,
    title: "Skyline",
    year: "2027",
    photo_id: approved ? photo : null,
  };
  const profile = {
    public_id: user,
    username: "emre94",
    display_name: "Emre",
    bio: "Minyatür tutkusu",
    public: true,
    owned: own,
    followers: 3,
    following_count: 2,
    vehicles: 1,
    version: 0,
    featured: [],
    name: "Profil başlığı",
    slug: "legacy",
    cover: "jdm",
    public_lists: [],
  };
  const garage = {
    id: space,
    public_id: user,
    username: "emre94",
    display_name: "Emre",
    name: "JDM Garajım",
    description: "Japon klasikleri",
    public: true,
    version: 1,
    is_default: true,
    vehicles: 1,
    owned: own,
    preview: [vehicle],
  };
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      p = new URL(r.url()).pathname;
    let json = { items: [], hasMore: false, page: 1 };
    if (p.endsWith("/local-images/lookup"))
      return route.fulfill({ json: local ? { [variant]: imageHash } : {} });
    if (
      p.endsWith("/photos/" + photo) ||
      p === `/api/v1/local-images/${variant}/${imageHash}`
    ) {
      if (broken && p.endsWith("/photos/" + photo))
        return route.fulfill({ status: 404 });
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>',
      });
    }
    if (!["GET", "HEAD"].includes(r.method())) {
      writes.push({ path: p, body: r.postDataJSON() });
      return route.fulfill({ json: { id: "submitted" } });
    }
    if (p.endsWith("/session"))
      json = {
        authenticated: own,
        name: "Private Google Name",
        publicId: own ? user : "other",
      };
    else if (
      p === "/api/v1/lists" ||
      p === "/api/v1/community/blocks" ||
      p === "/api/v1/community/my-content"
    )
      json = [];
    else if (p.endsWith("/hot-points")) json = { total: 0 };
    else if (p === `/api/v1/community/profiles/${user}/lists`)
      json = { items: lists, hasMore: false, page: 1 };
    else if (p.endsWith("/mine") || p === "/api/v1/community/profiles/emre94")
      json = profile;
    else if (p.endsWith("/spaces"))
      json = { items: [garage], hasMore: false, page: 1 };
    else if (p === `/api/v1/community/spaces/${space}`) json = garage;
    else if (p.endsWith("/vehicles"))
      json = {
        items: [vehicle],
        hasMore: false,
        page: 1,
      };
    else if (p === "/api/v1/catalog/" + variant)
      json = {
        variant_id: variant,
        catalog: { title: "Skyline" },
        photo_id: approved ? photo : null,
      };
    else if (p === "/api/v1/community/categories")
      json = [
        {
          id: "00000000-0000-0000-0000-000000000102",
          name: "Koleksiyon Vitrini",
        },
      ];
    else if (p === "/api/v1/collection")
      json = {
        items: [
          {
            id: "item",
            variant_id: variant,
            catalog: { title: "Skyline" },
            quantity: 1,
          },
        ],
        total: 1,
        page: 1,
        pageSize: 24,
      };
    else if (p.endsWith("/lookup")) json = {};
    return route.fulfill({ json });
  });
  return writes;
}
test("username opens social profile, garage cards open a separate selected garage", async ({
  page,
}) => {
  await mock(page, false);
  await page.goto("/u/emre94");
  await expect(
    page.getByRole("heading", { name: "Emre", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("@emre94", { exact: true })).toBeVisible();
  await expect(page.getByText("Private Google Name")).toHaveCount(0);
  await page.getByRole("button", { name: "Garajlar", exact: true }).click();
  const card = page.getByRole("link", { name: /JDM Garajım.*1 araç/ });
  await expect(card).toHaveAttribute("href", "/garaj/" + space);
  await card.click();
  await expect(
    page.getByRole("heading", { name: "JDM Garajım", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Skyline" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /emre94 profilini gör/ }),
  ).toHaveAttribute("href", "/u/emre94");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("garage cards use the catalog archive and open the exact vehicle detail", async ({
  page,
}) => {
  const writes = await mock(page, true, { local: true });
  await page.goto("/u/emre94");
  await page.getByRole("button", { name: "Garajlar", exact: true }).click();
  const cover = page.locator(".profile-space-cover img");
  await expect(cover).toHaveAttribute(
    "src",
    `/api/v1/local-images/${variant}/${imageHash}`,
  );
  await page.getByRole("link", { name: /JDM Garajım.*1 araç/ }).click();
  const card = page.getByRole("link", { name: "Skyline detayları" });
  await expect(card).toHaveAttribute("href", "/#vehicle/" + variant);
  await expect(
    card.getByRole("img", { name: "Skyline", exact: true }),
  ).toHaveAttribute("src", `/api/v1/local-images/${variant}/${imageHash}`);
  await expect
    .poll(() => card.locator("img").evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
  await card.click();
  await expect(page).toHaveURL(new RegExp("/#vehicle/" + variant + "$"));
  await expect(
    page.getByRole("heading", { name: "Skyline", exact: true }),
  ).toBeVisible();
  expect(writes).toEqual([]);
});
test("approved garage photos take priority and broken ones fall back to the catalog archive", async ({
  page,
}) => {
  await mock(page, true, { approved: true, local: true, broken: true });
  await page.goto("/garaj/" + space);
  const image = page
    .getByRole("link", { name: "Skyline detayları" })
    .locator("img");
  await expect(image).toHaveAttribute(
    "src",
    `/api/v1/local-images/${variant}/${imageHash}`,
  );
  await expect
    .poll(() => image.evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
});
test("guest garage shows approved photos without accessing the private archive and retains the detail destination on login", async ({
  page,
}) => {
  const paths = [];
  page.on("request", (r) => paths.push(new URL(r.url()).pathname));
  await mock(page, false, { approved: true, local: true });
  await page.goto("/garaj/" + space);
  const card = page.getByRole("link", { name: "Skyline detayları" });
  await expect(card.locator("img")).toHaveAttribute(
    "src",
    "/api/v1/community/photos/" + photo,
  );
  await expect
    .poll(() => card.locator("img").evaluate((img) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(card).toHaveAttribute(
    "href",
    "/auth/google?returnUrl=" + encodeURIComponent("/#vehicle/" + variant),
  );
  expect(
    paths.filter(
      (p) => p.includes("/local-images/") || p.startsWith("/api/v1/photos/"),
    ),
  ).toEqual([]);
});
test("guest garage without an approved photo shows a placeholder and no archive request", async ({
  page,
}) => {
  const paths = [];
  page.on("request", (r) => paths.push(new URL(r.url()).pathname));
  await mock(page, false, { local: true });
  await page.goto("/garaj/" + space);
  const card = page.getByRole("link", { name: "Skyline detayları" });
  await expect(
    card.getByRole("img", { name: "Temsili araç görseli" }),
  ).toBeVisible();
  expect(paths.filter((p) => p.includes("/local-images/"))).toEqual([]);
});
test("photo publication requires explicit consent and sends one moderation submission without AI", async ({
  page,
}) => {
  const writes = await mock(page);
  await page.goto("/u/emre94");
  await page
    .getByRole("button", { name: "Koleksiyonundan bir hikâye paylaş…" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Toplulukta paylaş" });
  await dialog.getByLabel("Başlık", { exact: true }).fill("Yeni aracım");
  await dialog
    .getByLabel("Ne paylaşmak istersin?")
    .fill("Bugünkü bulduğum araç.");
  await dialog.getByLabel("Fotoğraf ekle (isteğe bağlı)").setInputFiles({
    name: "car.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await expect(
    dialog.getByRole("button", { name: "Gönder", exact: true }),
  ).toBeDisabled();
  expect(writes).toHaveLength(0);
  await dialog.getByRole("checkbox", { name: /kabul ediyorum/ }).check();
  await dialog.getByRole("checkbox", { name: /^(?!.*kabul ediyorum)/ }).check();
  await dialog.getByRole("button", { name: "Gönder", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({
    path: "/api/v1/community/content",
    body: {
      kind: "Topic",
      postType: "Update",
      photoConsent: true,
      title: "Yeni aracım",
    },
  });
  expect(writes[0].body).not.toHaveProperty("purchasePrice");
  expect(writes.some((w) => /recognition|gemini/.test(w.path))).toBe(false);
});
test("garage owner explicitly selects inventory in one request; browsing never posts", async ({
  page,
}) => {
  const writes = await mock(page);
  await page.goto("/garaj/" + space);
  expect(writes).toHaveLength(0);
  await page.getByRole("button", { name: "Koleksiyonumdan seç" }).click();
  const dialog = page.getByRole("dialog", { name: "Garajına araç seç" });
  await dialog.getByRole("checkbox", { name: /Skyline/ }).check();
  await dialog.getByRole("button", { name: "Seçilenleri Ekle" }).click();
  await expect(dialog).not.toBeVisible();
  expect(writes).toEqual([
    {
      path: `/api/v1/community/spaces/${space}/members`,
      body: { variantIds: [variant] },
    },
  ]);
});

test("garage manager creates a separate empty showcase without publishing inventory", async ({
  page,
}) => {
  const writes = await mock(page);
  await page.goto("/#garage-settings");
  await expect(
    page.getByRole("heading", { name: "Garajlarım", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Yeni garaj", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Yeni garaj", exact: true });
  await dialog.getByLabel("Garaj adı", { exact: true }).fill("Porsche Garajım");
  await dialog.getByLabel("Açıklama", { exact: true }).fill("Klasikler");
  await dialog
    .getByRole("checkbox", { name: "Profilimde herkese açık göster" })
    .uncheck();
  await dialog.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(writes).toEqual([
    {
      path: "/api/v1/community/spaces",
      body: {
        name: "Porsche Garajım",
        description: "Klasikler",
        public: false,
      },
    },
  ]);
});
test("vehicle opened from a garage goes back to that garage", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/garaj/" + space);
  await page.getByRole("link", { name: "Skyline detayları" }).click();
  const back = page.getByRole("link", { name: "Garaja dön" });
  await expect(back).toHaveAttribute("href", "/garaj/" + space);
  await back.click();
  await expect(page).toHaveURL(new RegExp("/garaj/" + space));
});
test("garage lists section shows only when a list is linked", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/garaj/" + space);
  await expect(
    page.getByRole("heading", { name: "JDM Garajım" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Garajın listeleri" }),
  ).toHaveCount(0);
  await page.unrouteAll();
  await mock(page, true, {
    lists: [{ id: "l1", name: "Favoriler", description: "", vehicles: 2 }],
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Garajın listeleri" }),
  ).toBeVisible();
});
async function openCoverPicker(page) {
  const button = page.locator(".cover-change");
  if (
    await page.evaluate(
      () => matchMedia("(hover: hover) and (pointer: fine)").matches,
    )
  ) {
    await page.mouse.move(0, 0);
    await expect(button).toHaveCSS("opacity", "0");
    await page.locator(".profile-cover").hover();
  }
  await expect(button).toHaveCSS("opacity", "1");
  await button.click();
}

test("profile shows its cover and the owner can pick another one", async ({
  page,
}) => {
  const writes = await mock(page);
  await page.goto("/u/emre94");
  await expect(page.locator(".profile-cover img")).toHaveAttribute(
    "src",
    "/covers/jdm.jpg",
  );
  await expect
    .poll(() =>
      page.locator(".profile-cover img").evaluate((img) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await openCoverPicker(page);
  const dialog = page.getByRole("dialog", { name: "Kapak fotoğrafı seç" });
  await expect(dialog.getByRole("button")).toHaveCount(10);
  await dialog.getByRole("button", { name: "Le Mans" }).click();
  await expect(dialog).not.toBeVisible();
  expect(writes).toEqual([
    { path: "/api/v1/community/mine/cover", body: { cover: "le-mans" } },
  ]);
  await expect(page.locator(".profile-cover img")).toHaveAttribute(
    "src",
    "/covers/le-mans.jpg",
  );
});
test("visitors do not get the cover change button", async ({ page }) => {
  await mock(page, false);
  await page.goto("/u/emre94");
  await expect(page.locator(".profile-cover img")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Kapak fotoğrafını değiştir" }),
  ).toHaveCount(0);
});

test("one garage stays compact at every screen width", async ({ page }) => {
  await mock(page);
  await page.goto("/#garage-settings");
  const row = page.locator(".garage-manager-item").first();
  await expect(row).toBeVisible();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    const bounds = await row.boundingBox();
    expect(bounds.height).toBeLessThan(260);
    expect(
      await row.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
    await expect(row.getByRole("button", { name: "Düzenle" })).toBeVisible();
  }
});

test("profile identity sits on cover above stats and owner actions", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/u/emre94");
  const header = page.locator(".public-garage > header");
  await expect(
    header.getByRole("link", { name: "Topluluğa dön" }),
  ).toHaveAttribute("href", "/#community");
  await expect(header.getByRole("link", { name: "Koleksiyonum" })).toHaveCount(
    0,
  );
  const hero = page.locator(".profile-hero");
  await expect(hero.locator(".profile-cover h1")).toHaveText("Emre");
  await expect(hero.locator(".profile-cover p")).toHaveText("@emre94");
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 840 });
    const box = (selector) => hero.locator(selector).boundingBox();
    const cover = await box(".profile-cover");
    const avatar = await box(".profile-identity .social-avatar");
    const change = await box(".cover-change");
    const counts = await box(".profile-toolbar .profile-counters");
    const actions = await box(".profile-toolbar .actions");
    expect(avatar.x - cover.x).toBeLessThan(36);
    expect(cover.y + cover.height - avatar.y - avatar.height).toBeCloseTo(
      20,
      0,
    );
    expect(change.y + change.height).toBeLessThanOrEqual(avatar.y);
    expect(counts.y).toBeGreaterThanOrEqual(cover.y + cover.height);
    expect(cover.x + cover.width - actions.x - actions.width).toBeLessThan(24);
    if (width >= 1024) expect(Math.abs(counts.y - actions.y)).toBeLessThan(8);
    expect(
      await hero.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBeTruthy();
  }
  await openCoverPicker(page);
  await expect(
    page.getByRole("dialog", { name: "Kapak fotoğrafı seç" }),
  ).toBeVisible();
});
