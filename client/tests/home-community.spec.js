import { test, expect } from "@playwright/test";
async function mock(page, { empty = false, error = false } = {}) {
  const queries = [];
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      u = new URL(r.url()),
      p = u.pathname;
    let json = [];
    if (p.endsWith("/session"))
      json = { authenticated: true, name: "Collector" };
    else if (p === "/api/v1/community/content") {
      queries.push(Object.fromEntries(u.searchParams));
      if (error)
        return route.fulfill({
          status: 503,
          json: { error: "Akış geçici olarak kullanılamıyor." },
        });
      json = {
        items: empty
          ? []
          : [1, 2, 3].map((n) => ({
              id: "post-" + n,
              title: "Koleksiyon hikâyesi " + n,
              body: "Yeni koleksiyon hikâyesi.",
              author_name: "Koleksiyoncu " + n,
              author_username: "collector-" + n,
              created_at: "2026-12-20T12:00:00Z",
            })),
        hasMore: false,
        page: 1,
      };
    } else if (p === "/api/v1/community/discover")
      json = {
        items: [
          {
            id: "showcase-1",
            name:
              u.searchParams.get("kind") === "spaces"
                ? "JDM Garajı"
                : "Porsche Seçkisi",
            description: "Herkese açık seçki",
            username: "collector-1",
            display_name: "Koleksiyoncu 1",
            vehicles: 3,
          },
        ],
        hasMore: false,
        page: 1,
      };
    else if (p === "/api/v1/community/explore")
      json = { items: [], hasMore: false, page: 1 };
    else if (p.endsWith("/statistics"))
      json = { totals: { physical_count: 0 }, series: [] };
    else if (p.endsWith("/hot-points")) json = { total: 0 };
    else if (p.endsWith("/collection") || p.endsWith("/catalog"))
      json = { items: [], total: 0, page: 1 };
    else if (p.endsWith("/collection/series"))
      json = { items: [], hasMore: false, page: 1 };
    else if (p.endsWith("/lookup")) json = {};
    return route.fulfill({ json });
  });
  return queries;
}
test("home previews three approved posts and opens the full social feed", async ({
  page,
}) => {
  const queries = await mock(page);
  await page.goto("/#home");
  const section = page.getByRole("region", {
    name: "Topluluktan",
    exact: true,
  });
  await expect(section).toBeVisible();
  await expect(section.locator("article")).toHaveCount(3);
  await expect
    .poll(() => queries[0])
    .toMatchObject({ pageSize: "3", latest: "true", page: "1" });
  await expect(
    section.getByRole("link", { name: "Koleksiyoncu 1", exact: true }),
  ).toHaveAttribute("href", "/u/collector-1");
  await expect(
    section.getByRole("link", { name: /Koleksiyon hikâyesi 1/ }),
  ).toHaveAttribute("href", "#community?tab=topics&topic=post-1");
  await section.getByRole("link", { name: "Tümünü gör" }).click();
  await expect(
    page.getByRole("button", { name: "Senin İçin", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("button", { name: "Takip Ettiklerin", exact: true })
    .click();
  await expect.poll(() => queries.at(-1)?.following).toBe("true");
});
test("discovery separates collectors, public garages and shared lists", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/#community?tab=explore");
  await expect(
    page.getByRole("button", { name: "Keşfet", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const types = page.getByRole("navigation", { name: "Keşif türü" });
  await types.getByRole("button", { name: "Garajlar", exact: true }).click();
  await expect(page.getByRole("link", { name: /JDM Garajı/ })).toHaveAttribute(
    "href",
    "/garaj/showcase-1",
  );
  await types.getByRole("button", { name: "Listeler", exact: true }).click();
  await expect(
    page.getByRole("link", { name: /Porsche Seçkisi/ }),
  ).toHaveAttribute("href", "/u/collector-1?list=showcase-1");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
});
test("home social preview has honest empty and error states", async ({
  page,
}) => {
  await mock(page, { empty: true });
  await page.goto("/#home");
  let section = page.getByRole("region", { name: "Topluluktan", exact: true });
  await expect(
    section.getByRole("heading", {
      name: "Koleksiyon hikâyeleri burada buluşacak.",
    }),
  ).toBeVisible();
  await expect(
    section.getByRole("link", { name: "Topluluğu keşfet" }),
  ).toHaveAttribute("href", "#community?tab=explore");
  await page.unroute("**/api/v1/**");
  await mock(page, { error: true });
  await page.reload();
  section = page.getByRole("region", { name: "Topluluktan", exact: true });
  await expect(section.getByRole("alert")).toContainText(
    "Akış geçici olarak kullanılamıyor.",
  );
});
