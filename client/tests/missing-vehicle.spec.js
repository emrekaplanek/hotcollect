import { test, expect } from "@playwright/test";

// Synthetic responses only: no real Gemini request and no real vehicle.
const BASE = "/admin/catalog/missing-vehicles";
const photo = { contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#789"/></svg>' };
async function setup(page, { session = {}, share = false } = {}) {
  const calls = [];
  const report = {
    id: "one", packaging: "Carded", sku: "JKL02", model_name: "Supra <b>XL</b>", note: "Marketten aldım", share_consent: share, client: "web", app_version: "",
    status: "Open", created_at: "2026-12-29T12:00:00Z", reporter_name: "Test Koleksiyoncu", photo_id: "p1", suggestion: null, photos: [{ id: "p1", from_member: true }],
  };
  await page.route("**/api/v1/**", (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname.replace("/api/v1", "");
    if (path.includes("/photos/p") && r.method() === "GET") return route.fulfill(photo);
    if (r.method() !== "GET") {
      calls.push([r.method(), path, r.postDataJSON()]);
      if (path.endsWith("/evaluate"))
        return route.fulfill({ json: { isMock: false, model: "test", notes: ["Arka yüz okunmuyor."], fields: { title: { value: "Toyota Supra", basis: "photo" }, release_year: { value: 2026, basis: "knowledge" }, body_color: { value: "Red", basis: "photo" } } } });
      if (path.endsWith("/photos")) {
        report.photos = [...report.photos, { id: "p2", from_member: false }];
        return route.fulfill({ json: { id: "p2" } });
      }
      if (path.endsWith("/review")) return route.fulfill({ json: { status: "Approved", variantId: "new-car" } });
      return route.fulfill({ status: 204 });
    }
    const json =
      path === "/session" ? { authenticated: true, accountStatus: "Active", name: "Test", aiTrial: true, permissions: [], ...session }
      : path === BASE ? { items: [report], total: 1, page: 1, pageSize: 20 }
      : path === BASE + "/one" ? report
      : path === "/catalog" ? { items: r.url().includes("Supra") ? [{ variant_id: "old", catalog: { title: "Toyota Supra", sku: "ABC12", release_year: 2020 } }] : [], total: 0, page: 1, pageSize: 10 }
      : path.startsWith("/catalog/") ? { variant_id: "new-car", catalog: { title: "Toyota Supra GR" }, gallery: [] }
      : path === "/hot-points" ? { total: 0 }
      : [];
    return route.fulfill({ json });
  });
  return calls;
}
const admin = { admin: true, permissions: ["CatalogManage"] };
const fits = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test("Gemini runs only on the button; the administrator completes and approves", async ({ page }) => {
  const calls = await setup(page, { session: admin });
  await page.goto("/#admin");
  await page.getByRole("link", { name: /Eksik araç bildirimleri.*1 bekleyen/s }).click();
  await page.getByRole("link", { name: "İncele" }).click();
  await expect(page.getByRole("heading", { name: "Supra <b>XL</b> · JKL02" })).toBeVisible();
  await expect(page.getByLabel("Ürün kodu", { exact: true })).toHaveValue("JKL02");
  // The member did not allow publishing.
  await expect(page.getByLabel("Katalogda göster")).toBeDisabled();
  expect(calls).toEqual([]);

  await page.getByLabel("Renk", { exact: true }).fill("Dark Red");
  await page.getByRole("button", { name: "Gemini ile değerlendir" }).click();
  await expect(page.getByLabel("Araç adı")).toHaveValue("Toyota Supra");
  await expect(page.getByLabel("Çıkış yılı")).toHaveValue("2026");
  // Typed by the administrator, so the proposal is only shown next to it.
  await expect(page.getByLabel("Renk", { exact: true })).toHaveValue("Dark Red");
  await expect(page.getByText("Gemini: Red")).toBeVisible();
  await expect(page.getByText("Tahmin, kontrol et")).toHaveCount(1);
  await expect(page.getByText("Arka yüz okunmuyor.")).toBeVisible();
  expect(calls).toEqual([["POST", BASE + "/one/evaluate", {}]]);

  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = c.height = 300; return c.toDataURL().split(",")[1]; }), "base64");
  await page.getByLabel("Ek fotoğraf ekle").setInputFiles({ name: "extra.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("Yönetim ekledi · Kapak")).toBeVisible();
  await page.getByLabel("Araç adı").fill("Toyota Supra GR");
  const approve = page.getByRole("button", { name: "Onayla ve kataloğa ekle" });
  await expect(approve).toBeDisabled();
  await page.getByLabel(/Bilgileri kontrol ettim/).check();
  await page.getByLabel(/Seçtiğim 1 fotoğraf/).check();
  expect(await fits(page)).toBe(true);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/admin-" + test.info().project.name + ".png", fullPage: true });
  await approve.click();
  await page.getByRole("dialog").getByRole("button", { name: "Kataloğa ekle" }).click();
  await expect(page).toHaveURL(/#vehicle\/new-car$/);
  const [method, path, body] = calls.at(-1);
  expect([method, path]).toEqual(["PUT", BASE + "/one/review"]);
  expect(body).toMatchObject({ decision: "Approved", photos: ["p2"], confirmed: true, photosConfirmed: true, catalog: { title: "Toyota Supra GR", sku: "JKL02", release_year: 2026, body_color: "Dark Red", rarity: null } });
  expect(Object.keys(body.catalog)).toHaveLength(18);
});
test("a report is linked to a car that is already in the catalog, or refused with a reason", async ({ page }) => {
  const calls = await setup(page, { session: admin, share: true });
  await page.goto("/#admin-missing/one");
  await expect(page.getByLabel("Katalogda göster")).toBeEnabled();
  await page.getByRole("button", { name: "Reddet", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reddet" }).click();
  expect(calls).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Supra.*ara$/ }).click();
  await page.getByRole("button", { name: "Bu araç" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Eşleştir" }).click();
  await expect.poll(() => calls.at(-1)?.[2]).toEqual({ decision: "Matched", variantId: "old", reason: "" });
});
test("without the catalog permission the page asks for nothing", async ({ page }) => {
  await setup(page, { session: { admin: true, permissions: ["ModerationReview"] } });
  const asked = [];
  page.on("request", (r) => r.url().includes("missing-vehicles") && asked.push(r.url()));
  await page.goto("/#admin");
  await expect(page.getByRole("heading", { name: "Admin Paneli" })).toBeVisible();
  await expect(page.getByText("Eksik araç bildirimleri")).toHaveCount(0);
  await page.goto("/#admin-missing");
  await expect(page.getByRole("alert")).toContainText("katalog yönetme yetkisi");
  expect(asked).toEqual([]);
});
test("a catalog search without a result can be reported with a new photo", async ({ page }) => {
  const calls = await setup(page);
  await page.goto("/#catalog");
  await page.getByLabel("Katalogda ara").fill("Topolino");
  await page.getByRole("button", { name: "Koleksiyonda eksik, bildir" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Araç adı")).toHaveValue("Topolino");
  await dialog.getByRole("checkbox", { name: /incelemesine/ }).check();
  await dialog.getByRole("checkbox", { name: /herkese/ }).check();
  await expect(dialog.getByRole("button", { name: "Bildir", exact: true })).toBeDisabled();
  const png = Buffer.from(await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 2400; c.height = 1200; return c.toDataURL().split(",")[1]; }), "base64");
  await dialog.locator("input[type=file]").setInputFiles({ name: "car.png", mimeType: "image/png", buffer: png });
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/report-" + test.info().project.name + ".png" });
  await dialog.getByRole("button", { name: "Bildir", exact: true }).click();
  await expect(dialog).toBeHidden();
  const body = calls.at(-1)[2];
  expect(body).toMatchObject({ packaging: "Unknown", modelName: "Topolino" });
  const size = await page.evaluate(async (data) => { const i = new Image(); i.src = "data:image/jpeg;base64," + data; await i.decode(); return [i.naturalWidth, i.naturalHeight]; }, body.images[0].data);
  expect(size).toEqual([1600, 800]);
});
