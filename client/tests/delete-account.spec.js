import { test, expect } from "@playwright/test";

// Synthetic responses only; no real account is deleted.
for (const accountStatus of ["Active", "Banned"])
  test(`the account is deleted only after the typed confirmation (${accountStatus})`, async ({ page }) => {
    const sent = [];
    await page.route("**/api/v1/**", (route) => {
      const url = new URL(route.request().url()).pathname.replace("/api/v1", "");
      if (url === "/account/delete") {
        sent.push(route.request().postDataJSON());
        return route.fulfill({ status: 204 });
      }
      const json = url === "/session" ? (sent.length ? { authenticated: false } : { authenticated: true, name: "Test", accountStatus })
        : url === "/access/status" ? { account: { account_status: accountStatus }, appeal: { canSubmit: false }, appeals: [], warnings: [] }
        : url === "/hot-points/history" ? { items: [], page: 1, hasMore: false }
        : url === "/hot-points" ? { total: 0 } : [];
      return route.fulfill({ json });
    });
    await page.goto("/#profile");
    await page.getByRole("button", { name: "Hesabımı Sil" }).click();
    const dialog = page.getByRole("dialog");
    const confirm = dialog.getByRole("button", { name: "Hesabımı Kalıcı Olarak Sil" });
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("textbox").fill("sil");
    await expect(confirm).toBeDisabled();
    await dialog.getByRole("button", { name: "Vazgeç" }).click();
    expect(sent).toEqual([]);
    await page.getByRole("button", { name: "Hesabımı Sil" }).click();
    await dialog.getByRole("textbox").fill("hesabımı sil");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}${accountStatus}-${test.info().project.name}.png` });
    await confirm.click();
    await expect(page).toHaveURL(/\/$/);
    expect(sent).toEqual([{ confirmation: "HESABIMI SİL" }]);
  });
