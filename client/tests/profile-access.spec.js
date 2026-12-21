import { test, expect } from "@playwright/test";

// Exercise the delivered UI with synthetic responses without touching a real garage.
test("only the owner sees switching and can return", async ({ page }) => {
  let owner = false,
    profile = null;
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.includes("/development-login/")) {
      profile = path.endsWith("/owner") ? null : path.split("/").pop();
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({
      json: path.endsWith("/session")
        ? {
            authenticated: true,
            admin: !profile,
            developmentLogin: owner,
            developmentProfile: profile,
            name: "Test",
          }
        : path.endsWith("/hot-points/history") ? {items:[],page:1,hasMore:false} : path.endsWith("/hot-points") ? {total:0} : [],
    });
  });
  await page.goto("/#profile");
  await expect(
    page.getByRole("button", { name: "Oturumu Kapat", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Yerel geliştirme profilleri")).toHaveCount(0);
  owner = true;
  await page.reload();
  await page.getByRole("button", { name: "Koleksiyoncu", exact: true }).click();
  await page.getByRole("button", { name: "Asıl hesabıma dön" }).click();
  await expect(page.getByText("Yönetici hesabı")).toBeVisible();
  await expect(page.getByText("Asıl hesabıma dön")).toHaveCount(0);
});

test("collection details keep wishlist only in the list picker", async ({
  page,
}) => {
  const item = {
    id: "copy",
    variant_id: "test",
    catalog: { title: "Test" },
    owned: true,
    quantity: 1,
  };
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    const json = path.endsWith("/session")
      ? { authenticated: true, name: "Test" }
      : path.endsWith("/lists")
        ? [{ id: "w", kind: "wishlist", name: "Almak İstediklerim", count: 1 }]
        : path.endsWith("/statistics")
          ? { totals: {} }
          : path.endsWith("/collection")
            ? { items: [item], total: 1 }
            : item;
    return route.fulfill({ json });
  });
  await page.goto("/#collection");
  await page.locator(".vehicle-open").click();
  const picker = page.getByRole("button", {
    name: "Listeme Ekle",
    exact: true,
  });
  await expect(picker).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Almak İstediklerim/ }),
  ).toHaveCount(0);
  await picker.click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: /Almak İstediklerim/ }),
  ).toBeVisible();
});
