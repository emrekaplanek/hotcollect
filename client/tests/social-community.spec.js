import { test, expect } from "@playwright/test";
async function setup(page) {
  const queries = [];
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      u = new URL(r.url()),
      p = u.pathname;
    let json = [];
    if (p.endsWith("/session"))
      json = {
        authenticated: true,
        name: "Private Name",
        publicId: "self",
        admin: false,
      };
    else if (p === "/api/v1/lists") json = [];
    else if (p.endsWith("/hot-points")) json = { total: 0 };
    else if (p === "/api/v1/community/explore") {
      queries.push(u.searchParams.get("q"));
      json = {
        items: [
          {
            public_id: "other",
            slug: "jdm-garaji",
            username: "emre94",
            display_name: "Emre",
            name: "JDM Garajım",
            bio: "Japon klasikleri",
            votes: 4,
            variants: 5,
            featured: [],
          },
        ],
        page: 1,
        hasMore: false,
      };
    } else if (p === "/api/v1/community/content")
      json = {
        items: [
          {
            id: "topic-1",
            author_name: "Deniz",
            author_slug: "deniz-garaj",
            title: "İlk serimi tamamladım",
            body: "Bu hafta bulduğum yeni araçlarla seriyi tamamladım.",
            created_at: "2026-12-20T12:00:00Z",
            kind: "Topic",
            version: 1,
          },
        ],
        page: 1,
        hasMore: false,
      };
    else if (p === "/api/v1/community/feed")
      json = {
        items: [
          {
            id: "event-1",
            public_id: "other",
            slug: "jdm-garaji",
            display_name: "Emre",
            name: "JDM Garajım",
            kind: "NewVariant",
            created_at: "2026-12-20T12:00:00Z",
          },
        ],
        page: 1,
        hasMore: false,
      };
    else if (p === "/api/v1/community/categories")
      json = [
        {
          id: "category-1",
          name: "Genel Sohbet",
          admin_only: false,
          archived: false,
        },
      ];
    return route.fulfill({ json });
  });
  return queries;
}
test("community is primary navigation and opens real-content timeline", async ({
  page,
  isMobile,
}) => {
  await setup(page);
  await page.goto("/#community");
  if (isMobile) {
    await expect(
      page
        .getByRole("navigation", { name: "Mobil navigasyon" })
        .getByRole("link", { name: "Topluluk", exact: true }),
    ).toBeVisible();
  } else {
    await expect(
      page
        .locator(".sidebar > nav")
        .getByRole("link", { name: "Topluluk", exact: true }),
    ).toBeVisible();
    await expect(
      page
        .locator(".sidebar details")
        .getByRole("link", { name: "Topluluk", exact: true }),
    ).toHaveCount(0);
  }
  await expect(
    page.getByRole("heading", { name: "Topluluk", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".social-post")
      .getByRole("heading", { name: "İlk serimi tamamladım" }),
  ).toBeVisible();
  await expect(
    page.locator(".social-post").getByText("Deniz", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Takip Ettiklerin", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "İlk serimi tamamladım", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("member search distinguishes handle, name and garage and opens the public profile", async ({
  page,
}) => {
  const queries = await setup(page);
  await page.goto("/#community");
  await page.getByRole("searchbox", { name: "Toplulukta ara" }).fill("@emre94");
  await expect.poll(() => queries.at(-1)).toBe("@emre94");
  const cards = page.locator(".social-member-grid");
  await expect(
    cards.getByRole("heading", { name: "Emre", exact: true }),
  ).toBeVisible();
  await expect(cards).toContainText("@emre94");
  await expect(cards).toContainText("JDM Garajım");
  await expect(cards.locator("a.social-garage-card")).toHaveAttribute(
    "href",
    "/u/emre94",
  );
  await page.getByRole("button", { name: "Konular", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Konular", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
