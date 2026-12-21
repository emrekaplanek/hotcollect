import { test, expect } from "@playwright/test";
const user = "00000000-0000-0000-0000-000000000821",
  space = "00000000-0000-0000-0000-000000000822",
  variant = "00000000-0000-0000-0000-000000000823";
async function mock(page, own = true) {
  const writes = [];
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
    preview: [],
  };
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      p = new URL(r.url()).pathname;
    let json = { items: [], hasMore: false, page: 1 };
    if (p.endsWith("/local-images/lookup")) return route.fulfill({ json: {} });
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
    else if (p.endsWith("/mine") || p === "/api/v1/community/profiles/emre94")
      json = profile;
    else if (p.endsWith("/spaces"))
      json = { items: [garage], hasMore: false, page: 1 };
    else if (p === `/api/v1/community/spaces/${space}`) json = garage;
    else if (p.endsWith("/vehicles"))
      json = {
        items: [{ variant_id: variant, title: "Skyline", year: "2027" }],
        hasMore: false,
        page: 1,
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
    page.getByRole("link", { name: /emre94 profiline dön/ }),
  ).toHaveAttribute("href", "/u/emre94");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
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
  await dialog.getByRole("checkbox").check();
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
