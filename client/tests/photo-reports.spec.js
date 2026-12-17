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
    if (req.method() !== "GET")
      writes.push({ path, method: req.method(), body: req.postDataJSON() });
    let json = [];
    if (path.endsWith("/session"))
      json = { authenticated: true, name: "Admin", admin: true };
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
    else if (path.endsWith("/photo-contributions") || path.endsWith("/audit"))
      json = [];
    return route.fulfill({ json: req.method() === "DELETE" ? {} : json });
  });
  return writes;
}

test("admin opens the reported vehicle, sees thumbnails with new-tab links, and removes without a reason in a site dialog", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto("/#admin");
  await expect(
    page.getByRole("heading", { name: "Yanlış araç", exact: true }),
  ).toBeVisible();
  const vehicle = page.getByRole("link", { name: "Test Camaro" });
  await expect(vehicle).toHaveAttribute("href", "#vehicle/" + variant);
  await expect(
    page.getByRole("link", { name: "Yeni sekmede aç ↗" }),
  ).toHaveAttribute("target", "_blank");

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
