import { test, expect } from "@playwright/test";

const id = "00000000-0000-0000-0000-0000000000d1";
async function open(page, extra) {
  const item = {
    variant_id: id,
    photo_id: null,
    catalog: {
      title: "Nissan Skyline GT-R (R34)",
      oem: "Nissan",
      release_year: 2024,
      series_name: "HW J-Imports",
      body_color: "Blue",
      casting_number: null,
    },
    ...extra,
  };
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/session"))
      return route.fulfill({ json: { authenticated: true } });
    if (path.endsWith("/catalog/" + id)) return route.fulfill({ json: item });
    if (path.endsWith("/lookup")) return route.fulfill({ json: {} });
    return route.fulfill({ json: [] });
  });
  await page.goto("/#vehicle/" + id);
  await expect(
    page.getByRole("heading", { level: 1, name: item.catalog.title }),
  ).toBeVisible();
}

test("owned vehicle shows a right-aligned collection badge with a tooltip", async ({
  page,
}) => {
  await open(page, { owned: true, owned_copies: 2 });
  const badge = page.locator(".owned-badge");
  await expect(badge).toContainText("Koleksiyonumda · 2");
  const tip = page.getByRole("tooltip");
  await expect(tip).toBeHidden();
  await badge.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toContainText("2 fiziksel kopya");
  await expect(badge).toHaveAttribute("aria-describedby", "owned-badge-tip");
  const [title, b] = await Promise.all([
    page.locator(".detail-title").boundingBox(),
    badge.boundingBox(),
  ]);
  expect(Math.abs(title.x + title.width - (b.x + b.width))).toBeLessThan(2);
  await expect(badge).toHaveAttribute(
    "href",
    "#collection?q=" + encodeURIComponent("Nissan Skyline GT-R (R34)"),
  );
  // Specs are grouped, missing fields are left out and unknown ones are muted.
  await expect(page.getByRole("heading", { name: "Görünüm" })).toBeVisible();
  await expect(page.getByText("Taban malzemesi")).toHaveCount(0);
  await expect(page.locator("dd.unknown")).toHaveText("Bilinmiyor");
});

test("vehicle not in the collection has no badge", async ({ page }) => {
  await open(page, { owned: false });
  await expect(page.locator(".owned-badge")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Koleksiyonuma Ekle" }),
  ).toBeVisible();
});
