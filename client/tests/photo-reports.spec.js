import { test, expect } from "@playwright/test";
const photo = "00000000-0000-0000-0000-0000000000aa";
const variant = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
async function setup(page) {
  const writes = [];
  page.on("dialog", (d) => {
    writes.push({ path: "browser-dialog" });
    d.dismiss();
  });
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname;
    if (path === "/api/v1/photos/" + photo)
      return route.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"></svg>',
      });
    if (req.method() !== "GET")
      writes.push({ path, method: req.method(), body: req.postDataJSON() });
    let json = [];
    if (path.endsWith("/session"))
      json = { authenticated: true, name: "Admin", admin: true, owner: true };
    else if (path.endsWith("/admin/photo-reports"))
      json = [
        {
          id: "r1",
          photo_id: photo,
          reason: "WrongVehicle",
          notes: "Bu araç bu araç değil, görsel uyumsuz.",
          status: "Approved",
          variant_id: variant,
          catalog: { title: "Test Camaro" },
          created_at: "2026-12-17T09:30:00Z",
          photo_created_at: "2026-12-10T14:05:00Z",
          reviewed_at: "2026-12-11T08:00:00Z",
          photo_owner_name: "Ayşe Koleksiyoncu",
          reviewer_name: "Yönetici",
          reporter_name: null,
          moderation: { reviewedBy: "secret-json" },
        },
      ];
    else if (path === "/api/v1/catalog")
      json = {
        items: [
          {
            variant_id: other,
            catalog: {
              title: "Doğru Camaro",
              release_year: 2016,
              body_color: "Red",
              wheel_types: "MC5",
            },
          },
        ],
        total: 1,
        page: 1,
      };
    else if (path.endsWith("/lookup")) json = {};
    else if (path.endsWith("/admin/audit")) {
      const p = Number(url.searchParams.get("page") || 1),
        size = Number(url.searchParams.get("pageSize") || 20);
      json = {
        items: Array.from({ length: p < 3 ? size : 5 }, (_, i) => ({
          id: `a${p}-${i}`,
          action: "photo.review",
          reason: `Kayıt ${(p - 1) * size + i + 1}`,
          admin_name: "Yönetici",
          created_at: "2026-12-17T09:30:00Z",
        })),
        total: 2 * size + 5,
        page: p,
        pageSize: size,
      };
    } else if (path.endsWith("/admin/catalog-changes"))
      json = {
        items: [
          {
            id: "cc1",
            variant_id: variant,
            title: "Test Camaro",
            requester_name: "Ayşe Koleksiyoncu",
            created_at: "2026-12-18T10:00:00Z",
            note: "Kartonette 2015 yazıyor.",
            changes: {
              release_year: { from: 2014, to: 2015 },
              wheel_types: { from: null, to: "PR5" },
            },
          },
        ],
        total: 1,
        page: 1,
        pageSize: 12,
      };
    else if (path.endsWith("/photo-contributions")) json = [];
    return route.fulfill({ json: req.method() === "DELETE" ? {} : json });
  });
  return writes;
}

test("admin opens the reported vehicle, sees thumbnails with new-tab links, and removes without a reason in a site dialog", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto("/#admin-review");
  await expect(
    page.getByRole("heading", { name: "Yanlış araç", exact: true }),
  ).toBeVisible();
  const vehicle = page
    .locator(".report-card")
    .getByRole("link", { name: "Test Camaro" });
  await expect(vehicle).toHaveAttribute("href", "#vehicle/" + variant);
  await expect(
    page
      .locator(".report-card")
      .getByRole("link", { name: "Aracı yeni sekmede aç" }),
  ).toHaveAttribute("target", "_blank");
  // Who added, approved and reported the photo, instead of raw JSON.
  const card = page.locator(".report-card");
  const meta = (label) =>
    card.locator(".report-meta > div", { hasText: label }).locator("dd");
  await expect(meta("Fotoğrafı ekleyen")).toHaveText("Ayşe Koleksiyoncu");
  await expect(meta("Onaylayan")).toHaveText("Yönetici");
  await expect(meta("Şikâyet eden")).toHaveText("Adı kayıtlı değil");
  await expect(meta("Eklenme")).toContainText("2026");
  await expect(card.locator("pre")).toHaveCount(0);
  await expect(card).not.toContainText("secret-json");

  await page.getByRole("button", { name: "Doğru Çeşide Taşı" }).click();
  const correction = page.getByRole("dialog", {
    name: "Fotoğrafı Doğru Çeşide Taşı",
  });
  await correction.getByLabel("Taşınacak çeşidi ara").fill("Camaro");
  await correction.getByRole("button", { name: "Ara" }).click();
  await expect(correction.locator(".correction-thumb img")).toHaveCount(1);
  const newTab = correction.getByRole("link", {
    name: "Doğru Camaro yeni sekmede aç",
  });
  await expect(newTab).toHaveAttribute("href", "/#vehicle/" + other);
  await expect(newTab).toHaveAttribute("target", "_blank");
  await correction.getByRole("button", { name: "Kapat" }).click();

  await page.getByRole("button", { name: "Fotoğrafı Kaldır" }).click();
  const removal = page.getByRole("dialog", { name: "Fotoğrafı Kaldır" });
  await expect(removal).toBeVisible();
  await removal.getByRole("button", { name: "Fotoğrafı Kaldır" }).click();
  await expect(removal).toHaveCount(0);
  expect(writes).toContainEqual({
    path: "/api/v1/admin/photos/" + photo,
    method: "DELETE",
    body: { reason: null },
  });
  expect(writes.some((w) => w.path === "browser-dialog")).toBe(false);
});

test("report photo opens large and the action history is paged", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/#admin-review");
  await page.getByRole("button", { name: "Fotoğrafı büyüt" }).click();
  const zoom = page.getByRole("dialog", { name: "Test Camaro" });
  await expect(zoom.locator("img.report-zoom")).toHaveAttribute(
    "src",
    "/api/v1/photos/" + photo,
  );
  await page.keyboard.press("Escape");
  await expect(zoom).toHaveCount(0);

  const history = page.locator(".audit-list li");
  await expect(history).toHaveCount(20);
  await expect(history.first()).toContainText("Fotoğraf katkısı incelendi");
  await expect(history.first()).toContainText("Kayıt 1");
  const pager = page.getByRole("navigation", { name: "Sayfalama" });
  await pager.getByRole("button", { name: "Sayfa 3" }).click();
  await expect(history).toHaveCount(5);
  await expect(history.first()).toContainText("Kayıt 41");
  await expect(pager.getByRole("button", { name: "Sayfa 3" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("admin reviews catalog fix suggestions", async ({ page }) => {
  const writes = await setup(page);
  await page.goto("/#admin-review");
  const card = page.locator(".change-card");
  await expect(card.getByRole("link", { name: "Test Camaro" })).toBeVisible();
  const row = (label) => card.locator("tbody tr", { hasText: label });
  await expect(row("Çıkış yılı")).toContainText("2014");
  await expect(row("Çıkış yılı").locator("td.proposed")).toHaveText("2015");
  await expect(row("Jant").locator("td.unknown")).toHaveText("Bilinmiyor");
  await card.getByRole("button", { name: "Reddet" }).click();
  const dialog = page.getByRole("dialog", {
    name: "Düzeltme Önerisini Reddet",
  });
  await expect(dialog.getByRole("button", { name: "Reddet" })).toBeDisabled();
  await dialog.getByLabel("Reddetme gerekçesi").fill("Kaynak yok");
  await dialog.getByRole("button", { name: "Reddet" }).click();
  await card.getByRole("button", { name: "Onayla" }).click();
  await expect
    .poll(() => writes.filter((w) => w.path.includes("/catalog-changes/")))
    .toEqual([
      {
        path: "/api/v1/admin/catalog-changes/cc1/review",
        method: "PUT",
        body: { decision: "Rejected", reason: "Kaynak yok" },
      },
      {
        path: "/api/v1/admin/catalog-changes/cc1/review",
        method: "PUT",
        body: { decision: "Approved", reason: null },
      },
    ]);
});
