import { test, expect } from "@playwright/test";
test("deactivate and reopen use reversible status updates and never delete account data", async ({
  page,
}) => {
  let status = "Active",
    version = 3;
  const writes = [];
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      p = new URL(r.url()).pathname;
    let json = [];
    if (p.endsWith("/session"))
      json = {
        authenticated: true,
        admin: true,
        name: "Admin",
        permissions: ["UsersRead", "UsersRestrict"],
      };
    else if (p.endsWith("/hot-points")) json = { total: 0 };
    else if (p === "/api/v1/access/users")
      json = {
        items: [
          {
            public_id: "user-id",
            display_name: "Collector",
            verified_email: "collector@example.test",
            account_status: status,
            access_version: version,
          },
        ],
        total: 1,
        page: 1,
      };
    else if (p === "/api/v1/access/users/user-id/status") {
      const body = r.postDataJSON();
      writes.push({ method: r.method(), body });
      status = body.action;
      version++;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json });
  });
  await page.goto("/#admin-users");
  await expect(
    page.getByRole("button", { name: "Hesabı sil", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Pasife al", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Hesap faaliyetleri" });
  await expect(dialog.getByRole("combobox",{name:"İşlem",exact:true})).toHaveValue(
    "Inactive",
  );
  await expect(dialog).toContainText("koleksiyon ve fotoğraflar korunur");
  await dialog
    .getByLabel("Gerekçe", { exact: true })
    .fill("İnceleme için pasif.");
  await dialog.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(
    page.getByText("collector@example.test", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Yeniden aç", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Hesap faaliyetleri" });
  await expect(dialog.getByRole("combobox",{name:"İşlem",exact:true})).toHaveValue(
    "Active",
  );
  await dialog
    .getByLabel("Gerekçe", { exact: true })
    .fill("İnceleme tamamlandı.");
  await dialog.getByRole("button", { name: "Kaydet", exact: true }).click();
  await expect(dialog).not.toBeVisible();
  expect(writes.map((w) => w.method)).toEqual(["PUT", "PUT"]);
  expect(writes.map((w) => w.body.action)).toEqual(["Inactive", "Active"]);
});
