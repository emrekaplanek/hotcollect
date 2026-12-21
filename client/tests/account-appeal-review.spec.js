import { test, expect } from "@playwright/test";
for (const deleted of [false, true])
  for (const decision of ["Approved", "Rejected"])
    test(`appeal review shows ${deleted ? "deleted account placeholders" : "current name, email and username"} before ${decision} decision`, async ({
      page,
    }) => {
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
          json = { items: [], total: 0, page: 1 };
        else if (p === "/api/v1/access/appeals")
          json = [
            {
              id: "review",
              public_id: "public-user-id",
              display_name: deleted
                ? "Silinmiş kullanıcı"
                : "Test Koleksiyoncu",
              verified_email: deleted ? null : "review@example.test",
              username: deleted ? null : "collector94",
              profile_name: deleted ? null : "Koleksiyoncu",
              identity_visible: true,
              account_status: deleted ? "Deleted" : "Suspended",
              version: 1,
              account_version: 4,
              status: deleted ? "Resolved" : "Pending",
              status_reason: "İnceleme gerekçesi",
              created_at: "2026-12-20T12:00:00Z",
              account_created_at: "2026-12-01T12:00:00Z",
              message: "Kararın tekrar incelenmesini istiyorum.",
            },
          ];
        else if (p === "/api/v1/access/appeals/review") {
          writes.push(r.postDataJSON());
          return route.fulfill({ status: 204 });
        }
        return route.fulfill({ json });
      });
      await page.goto("/#admin-users");
      await page
        .getByRole("button", { name: "Sonuçlandır", exact: true })
        .click();
      const dialog = page.getByRole("dialog", { name: "İtiraz sonucu" });
      await expect(
        dialog.getByRole("heading", {
          name: deleted ? "Silinmiş kullanıcı" : "Test Koleksiyoncu",
          exact: true,
        }),
      ).toBeVisible();
      await expect(dialog).toContainText("public-user-id");
      await expect(dialog).toContainText("İnceleme gerekçesi");
      await expect(dialog).toContainText(
        "Kararın tekrar incelenmesini istiyorum.",
      );
      if (deleted) {
        await expect(dialog).toContainText(
          "Silinen hesapta e-posta bilgisi kaldırılmış.",
        );
        await expect(dialog).not.toContainText("review@example.test");
      } else {
        await expect(dialog).toContainText("review@example.test");
        await expect(dialog).toContainText("@collector94");
      }
      await dialog
        .getByLabel("Açıklama", { exact: true })
        .fill("Başvurunuz incelendi.");
      await dialog
        .getByRole("button", {
          name: decision === "Approved" ? "Kabul et ve hesabı aç" : "Reddet",
          exact: true,
        })
        .click();
      await expect(dialog).not.toBeVisible();
      expect(writes).toEqual([
        {
          decision,
          resolution: "Başvurunuz incelendi.",
          version: 1,
          accountVersion: 4,
        },
      ]);
    });
