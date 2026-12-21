import { test, expect } from "@playwright/test";
test("notification categories save separately from garage visibility", async ({
  page,
}) => {
  const writes = [];
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      path = new URL(r.url()).pathname;
    let json = [];
    if (path.endsWith("/session"))
      json = { authenticated: true, name: "Private account" };
    else if (path === "/api/v1/community/mine") {
      if (r.method() === "PUT") {
        writes.push(r.postDataJSON());
        return route.fulfill({ status: 204 });
      }
      json = {
        username: "collector-test",
        slug: "automatic-link",
        display_name: "Collector",
        name: "Garage",
        bio: "",
        tags: "",
        public: true,
        version: 0,
        featured: [],
        social_notifications: true,
        notification_preferences: {},
      };
    } else if (path === "/api/v1/community/spaces")
      json = { items: [], hasMore: false, page: 1 };
    else if (path.endsWith("/hot-points")) json = { total: 0 };
    return route.fulfill({ json });
  });
  await page.goto("/#garage-settings");
  await page.getByText("Bildirim türleri", { exact: true }).click();
  await page
    .getByRole("switch", { name: "Beğeni ve takip", exact: true })
    .uncheck();
  await page
    .getByRole("button", { name: "Tercihleri kaydet", exact: true })
    .click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]).toMatchObject({
    public: true,
    socialNotifications: true,
    notificationPreferences: { social: false },
    slug: "automatic-link",
  });
  await expect(page.getByLabel("Garaj adresi", { exact: true })).toHaveCount(0);
});
