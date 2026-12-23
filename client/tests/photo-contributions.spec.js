import { test, expect } from "@playwright/test";
const id = "00000000-0000-0000-0000-000000000001";
const catalog = {
  title: "Test Camaro",
  sku: "CFH97",
  release_year: 2015,
  body_color: "Purple",
  wheel_types: "MC5",
};
async function setup(page, admin = false) {
  const writes = [];
  await page.route("**/api/v1/**", (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname;
    if (req.method() !== "GET") writes.push({ path, body: req.postDataJSON() });
    let json = [];
    if (path.endsWith("/session"))
      json = {
        authenticated: true,
        name: "Test",
        admin,
        owner: admin,
        permissions: admin ? ["ModerationReview"] : [],
        mock: false,
      };
    else if (path === "/api/v1/catalog/" + id)
      json = {
        variant_id: id,
        catalog,
        owned: true,
        photo_id: null,
        contribution_reserved: false,
      };
    else if (path.endsWith("/photo-contributions") && req.method() === "POST")
      json = { id, status: "Pending" };
    else if (path.endsWith("/admin/photo-contributions"))
      json = [{ id, variant_id: id, catalog }];
    else if (path.endsWith("/review"))
      json = { status: "Approved", hotPointsAwarded: 1 };
    else if (path.endsWith("/hot-points/history"))
      json = { items: [], hasMore: false, page: 1 };
    else if (path.endsWith("/hot-points")) json = { total: 1 };
    else if (path.endsWith("/lookup")) json = {};
    return route.fulfill({ json });
  });
  return writes;
}
test("photo requires both confirmations and is sent only for admin review", async ({
  page,
}) => {
  const writes = await setup(page);
  await page.goto("/#vehicle/" + id);
  await page
    .getByRole("button", { name: "Kendi Fotoğrafımla Kataloğa Katkıda Bulun" })
    .click();
  const modal = page.getByRole("dialog");
  const button = modal.getByRole("button", { name: "Admin onayına gönder" });
  await expect(button).toBeDisabled();
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 300;
    c.height = 200;
    return c.toDataURL().split(",")[1];
  });
  await modal.locator("input[type=file]").setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await expect(
    modal.getByAltText("Katkı için seçtiğin fotoğraf"),
  ).toBeVisible();
  await expect(button).toBeDisabled();
  await modal.getByRole("checkbox").nth(0).check();
  await expect(button).toBeDisabled();
  await modal.getByRole("checkbox").nth(1).check();
  await button.click();
  await expect(modal).toHaveCount(0);
  const submitted = writes.filter((w) =>
    w.path.endsWith("/photo-contributions"),
  );
  expect(submitted).toHaveLength(1);
  expect(submitted[0].body).toMatchObject({
    variantId: id,
    consent: true,
    variantConfirmed: true,
  });
  expect(writes.filter((w) => w.path.includes("recognitions"))).toHaveLength(0);
});
test("admin reviews photo and profile displays Hot Point total", async ({
  page,
}) => {
  const writes = await setup(page, true);
  await page.goto("/#admin");
  await page.getByRole("link", { name: "Araç ve fotoğraf doğrulama" }).click();
  await page.getByRole("button", { name: "Fotoğrafı incele" }).click();
  const modal = page.getByRole("dialog");
  await expect(
    modal.getByAltText("Onay bekleyen kullanıcı fotoğrafı"),
  ).toBeVisible();
  await modal.getByRole("checkbox").check();
  // Approval needs no reason; rejection makes the reason required.
  await expect(modal.getByLabel("Not (isteğe bağlı)")).not.toHaveAttribute(
    "required",
  );
  await modal.getByLabel("Karar").selectOption("Rejected");
  await expect(modal.getByLabel("Reddetme gerekçesi")).toHaveAttribute(
    "required",
  );
  await modal.getByLabel("Karar").selectOption("Approved");
  await modal.getByRole("button", { name: "Kararı kaydet" }).click();
  await expect(modal).toHaveCount(0);
  expect(writes.find((w) => w.path.endsWith("/review")).body).toMatchObject({
    decision: "Approved",
    confirmed: true,
  });
  await page.goto("/#profile");
  await expect(
    page.getByText("Hot Point", { exact: false }).first(),
  ).toHaveText("1 Hot Point");
});
