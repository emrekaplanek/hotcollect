import { test, expect } from "@playwright/test";
async function setup(
  page,
  { deleted = false, pending = false, fail = false } = {},
) {
  const calls = { status: 0, session: 0, posts: 0 };
  let resolved = false;
  const reason = pending
    ? "İtirazınız inceleme bekliyor. Sonuçlanmadan yeni bir itiraz gönderemezsiniz."
    : null;
  await page.route("**/api/v1/**", (route) => {
    const r = route.request(),
      p = new URL(r.url()).pathname;
    let json = [];
    if (p.endsWith("/session")) {
      calls.session++;
      json = {
        authenticated: true,
        accountStatus: deleted ? "Deleted" : "Suspended",
        name: "Test",
      };
    } else if (p === "/api/v1/access/status") {
      calls.status++;
      json = {
        account: {
          account_status: deleted ? "Deleted" : "Suspended",
          status_reason: "İnceleme",
          community_restricted: false,
        },
        appeals: pending
          ? [
              {
                id: "appeal",
                message: "Önceki itiraz",
                status: resolved ? "Resolved" : "Pending",
                resolution: resolved ? "Başvurunuz değerlendirildi." : null,
              },
            ]
          : [],
        appeal: {
          canSubmit: !pending || resolved,
          pending: pending && !resolved,
          reason: resolved ? null : reason,
        },
      };
    } else if (p === "/api/v1/access/appeals") {
      calls.posts++;
      if (fail)
        return route.fulfill({
          status: 503,
          json: { error: "İtiraz şu an gönderilemedi. Tekrar deneyin." },
        });
      pending = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json });
  });
  return { calls, resolve: () => (resolved = true) };
}
test("appeal enables after text, sends once, and shows pending state", async ({
  page,
}) => {
  const { calls } = await setup(page);
  await page.goto("/");
  const send = page.getByRole("button", { name: "İtiraz gönder", exact: true });
  await expect(send).toBeDisabled();
  await page
    .getByLabel("İtiraz açıklaman")
    .fill("Kararın yeniden incelenmesini istiyorum.");
  await expect(send).toBeEnabled();
  await send.click();
  await expect(
    page.getByRole("button", { name: "İtiraz incelemede", exact: true }),
  ).toBeDisabled();
  expect(calls.posts).toBe(1);
});
test("status check refreshes appeal result as well as session without submitting", async ({
  page,
}) => {
  const { calls, resolve } = await setup(page, { pending: true });
  await page.goto("/");
  await expect(
    page.getByText("İnceleme bekliyor", { exact: true }),
  ).toBeVisible();
  const before = calls.status;
  resolve();
  await page
    .getByRole("button", { name: "Hesap durumunu kontrol et", exact: true })
    .click();
  await expect(
    page.getByText("Yanıt: Başvurunuz değerlendirildi."),
  ).toBeVisible();
  expect(calls.status).toBeGreaterThan(before);
  expect(calls.posts).toBe(0);
});
test("deleted account can submit an appeal and stays on restricted screen", async ({
  page,
}) => {
  const { calls } = await setup(page, { deleted: true });
  await page.goto("/");
  await expect(
    page.getByText("Hesabının silinmesi kararına itiraz edebilirsin.", {
      exact: false,
    }),
  ).toBeVisible();
  await page
    .getByLabel("İtiraz açıklaman")
    .fill("Silme kararına itiraz ediyorum.");
  await page
    .getByRole("button", { name: "İtiraz gönder", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "İtiraz incelemede", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText("Bu hesap silinmiş", { exact: true }),
  ).toBeVisible();
  expect(calls.posts).toBe(1);
});
test("failed submission keeps explanation and gives an inline error with retry available", async ({
  page,
}) => {
  await setup(page, { fail: true });
  await page.goto("/");
  await page.getByLabel("İtiraz açıklaman").fill("Açıklamam kaybolmasın.");
  await page
    .getByRole("button", { name: "İtiraz gönder", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "İtiraz şu an gönderilemedi.",
  );
  await expect(page.getByLabel("İtiraz açıklaman")).toHaveValue(
    "Açıklamam kaybolmasın.",
  );
  await expect(
    page.getByRole("button", { name: "İtiraz gönder", exact: true }),
  ).toBeEnabled();
});
