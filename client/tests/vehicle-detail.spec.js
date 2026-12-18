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

test("user suggests catalog fixes from the detail page", async ({ page }) => {
  await open(page, { owned: false });
  const sent = [];
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() === "POST" && path.endsWith("/change-requests")) {
      sent.push(req.postDataJSON());
      return route.fulfill({ json: { id: "c1", status: "Pending" } });
    }
    return route.fallback();
  });
  const box = page.locator(".detail-contribute", {
    hasText: "Bilgilerde eksik ya da hata mı var?",
  });
  await box.getByRole("button", { name: "Bilgi Düzeltme Öner" }).click();
  const dialog = page.getByRole("dialog", { name: "Bilgi Düzeltme Öner" });
  const send = dialog.getByRole("button", { name: "Değişiklik yok" });
  await expect(send).toBeDisabled();
  // Unknown fields are marked and empty; known ones are prefilled and editable.
  await expect(dialog.getByLabel("Kalıp kodu")).toHaveValue("");
  await expect(
    dialog.locator(".change-field.unknown", { hasText: "Kalıp kodu" }),
  ).toBeVisible();
  await expect(dialog.getByLabel("Çıkış yılı")).toHaveValue("2024");
  await dialog.getByLabel("Çıkış yılı").fill("2023");
  await dialog.getByLabel("Kalıp kodu").fill("HW-123");
  await dialog.getByLabel("Açıklama (isteğe bağlı)").fill("Kartonette yazıyor");
  await dialog.getByRole("button", { name: "2 değişikliği gönder" }).click();
  await expect(dialog).toHaveCount(0);
  expect(sent).toEqual([
    {
      changes: { release_year: "2023", casting_number: "HW-123" },
      note: "Kartonette yazıyor",
    },
  ]);
});

test("pending suggestion replaces the button with a note", async ({ page }) => {
  await open(page, { owned: false, change_pending: true });
  await expect(
    page.getByText("Bu araç için gönderdiğin düzeltme önerisi admin onayında."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Bilgi Düzeltme Öner" }),
  ).toHaveCount(0);
});
