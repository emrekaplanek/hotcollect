import { test, expect } from "@playwright/test";
if (process.env.HOTCOLLECT_OCR_PHOTO)
  test.use({ trace: "off", screenshot: "off", video: "off" });
const variants = Array.from({ length: 6 }, (_, i) => ({
  variant_id: `00000000-0000-0000-0000-00000000000${i + 1}`,
  photo_id: null,
  catalog: {
    title: "'68 COPO Camaro",
    sku: "CFH97",
    wheel_types: i ? "PR5" : "MC5",
    body_color: "Purple",
    release_year: 2015,
  },
}));
const blocks = (text, confidence = 95) => [
  {
    paragraphs: [
      {
        lines: text.map((text) => ({
          text,
          words: text.split(" ").map((text) => ({ text, confidence })),
        })),
      },
    ],
  },
];
async function setup(
  page,
  {
    text = ["CFH97"],
    ocrMatch = true,
    provider = 200,
    realOcr = false,
    nameOnly = false,
    mockResult = false,
    cached = false,
    recognitionGate = null,
    exactModel = null,
    allowFuzzyPhoto = false,
    aiFeatures = {},
    contributionReserved = false,
    archivePhoto = false,
    labelFallbackText = null,
    longLabels = false,
    aiMatches = false,
  } = {},
) {
  const candidates = longLabels
    ? variants.map((v, i) => ({
        ...v,
        catalog: {
          ...v.catalog,
          title: "'98 SUBARU IMPREZA 22B-STI VERSION",
          wheel_types: i
            ? "10SP 10-Spoke"
            : "RR-5SPM Real Riders 5-Spoke Modern",
          sku: i ? "HCY04" : "HKF16",
          series_name: "Rally Champs",
          release_year: 2023,
          rarity: i === 1 ? "Treasure Hunt" : null,
        },
      }))
    : variants;
  const observed = {
    diagnostics: [],
    analyses: [],
    lookups: [],
    writes: [],
    external: [],
    assets: [],
    contributions: [],
  };
  const origin = new URL(
    test.info().project.use.baseURL ||
      process.env.HOTCOLLECT_URL ||
      "http://localhost:3000",
  ).origin;
  await page.addInitScript(() => {
    localStorage.setItem("hotcollect-guide-Carded", "done");
    localStorage.setItem("hotcollect-guide-Loose", "done");
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      observed.external.push(url.origin);
      return route.abort();
    }
    if (url.pathname.startsWith("/ocr/")) {
      observed.assets.push(url.pathname);
      if (!realOcr && url.pathname.endsWith("/worker.min.js"))
        return route.fulfill({
          contentType: "text/javascript",
          body: `let reads=0;self.onmessage=({data:m})=>self.postMessage({workerId:m.workerId,jobId:m.jobId,action:m.action,status:'resolve',data:m.action==='recognize'?{blocks:${labelFallbackText ? `++reads===1?[]:${JSON.stringify(blocks(labelFallbackText))}` : JSON.stringify(blocks(text))}}:{}});`,
        });
      return route.continue();
    }
    if (!url.pathname.startsWith("/api/v1/")) return route.continue();
    const path = url.pathname;
    if (path === "/api/v1/ocr-diagnostics") {
      observed.diagnostics.push(route.request().postDataJSON());
      return route.fulfill({ status: 204 });
    }
    if (path.endsWith("/session"))
      return route.fulfill({
        json: { authenticated: true, name: "OCR test", mock: false },
      });
    if (path === "/api/v1/catalog/" + variants[0].variant_id)
      return route.fulfill({
        json: { ...variants[0], contribution_reserved: contributionReserved },
      });
    if (
      path.endsWith("/photo-contributions") &&
      route.request().method() === "POST"
    ) {
      observed.contributions.push(route.request().postDataJSON());
      return route.fulfill({ json: { id: "test-photo", status: "Pending" } });
    }
    if (path.endsWith("/recognitions")) {
      observed.analyses.push(route.request().postDataJSON());
      if (recognitionGate) await recognitionGate;
      return provider === 200
        ? route.fulfill({
            json: {
              id: "test-analysis",
              cached,
              result: {
                ai: {
                  isMock: mockResult,
                  features: { suggestedAngles: ["Base"], ...aiFeatures },
                },
                matches:
                  mockResult || aiMatches
                    ? candidates.map((v) => ({
                        variantId: v.variant_id,
                        catalog: v.catalog,
                        score: 90,
                        reasons: [],
                      }))
                    : [],
              },
            },
          })
        : route.fulfill({
            status: provider,
            json: { error: "Controlled test failure" },
          });
    }
    if (path.endsWith("/catalog")) {
      const normalized = (v) =>
        (v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
      const photoMatch =
        allowFuzzyPhoto &&
        exactModel &&
        url.searchParams.has("ocrFuzzy") &&
        normalized(url.searchParams.get("ocrFuzzy")).includes(
          normalized(exactModel).replace(/^\d{2}/, ""),
        );
      observed.lookups.push(Object.fromEntries(url.searchParams));
      const found =
        url.searchParams.has("q") ||
        photoMatch ||
        (ocrMatch &&
          (exactModel
            ? (url.searchParams.get("ocrModel") || "")
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "") ===
              exactModel.toLowerCase().replace(/[^a-z0-9]/g, "")
            : nameOnly
              ? url.searchParams.has("ocrModel")
              : url.searchParams.has("ocrSku")));
      return route.fulfill({
        json: {
          items: found ? candidates.slice(0, 5) : [],
          total: found ? 6 : 0,
          page: 1,
          pageSize: 5,
        },
      });
    }
    if (path.endsWith("/missing-vehicles")) {
      observed.missing = route.request().postDataJSON();
      return route.fulfill({ json: { id: "report", status: "Open" } });
    }
    if (route.request().method() !== "GET" && !path.includes("/local-images/"))
      observed.writes.push(path);
    return route.fulfill({
      json: path.endsWith("/lookup")
        ? archivePhoto
          ? { [variants[0].variant_id]: "a".repeat(64) }
          : {}
        : path.endsWith("/statistics")
          ? { totals: {} }
          : [],
    });
  });
  await page.goto("/#scan");
  const firstPhoto = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 800;
    c.height = 1000;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 800, 1000);
    ctx.fillStyle = "black";
    ctx.font = "bold 64px Arial";
    ctx.fillText("CFH97", 80, 760);
    ctx.font = "bold 48px Arial";
    ctx.fillText("68 COPO CAMARO", 80, 900);
    return c.toDataURL("image/png").split(",")[1];
  });
  async function upload(type = "Carded") {
    await page
      .locator(".scan-type")
      .nth(type === "Carded" ? 0 : 1)
      .getByRole("button", { name: "Galeriden Yükle" })
      .click();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "synthetic-card.png",
        mimeType: "image/png",
        buffer: Buffer.from(firstPhoto, "base64"),
      });
    await expect(
      page.getByAltText("Yüklediğin araç fotoğrafı 1"),
    ).toBeVisible();
  }
  return { observed, upload, firstPhoto };
}
const start = (page) =>
  page.getByRole("button", { name: "Analizi Başlat" }).click();
test("OCR keeps same-SKU variants separate, caps five and never uploads the photo", async ({
  page,
}) => {
  const { observed, upload } = await setup(page);
  await upload();
  expect(observed.assets).toHaveLength(0);
  // Even with AI consent, an OCR match must use zero inference calls.
  await page.getByRole("checkbox").check();
  await start(page);
  await expect(
    page.getByRole("heading", { name: "Aracını seç" }),
  ).toBeVisible();
  await expect(page.locator(".vehicle-card")).toHaveCount(5);
  await expect(
    page.getByRole("region", { name: "Tarama yöntemi" }),
  ).toContainText("Görsel tarama");
  await expect(
    page.getByRole("region", { name: "Tarama yöntemi" }),
  ).toHaveAttribute("data-method", "ocr");
  await expect(page.locator(".vehicle-card").first()).toContainText("MC5");
  await expect(page.locator(".vehicle-card").nth(1)).toContainText("PR5");
  expect(observed.lookups[0]).toEqual({ ocrSku: "CFH97", pageSize: "5" });
  expect(observed.analyses).toHaveLength(0);
  expect(observed.writes).toHaveLength(0);
  await expect.poll(() => observed.diagnostics.length).toBe(1);
  expect(observed.diagnostics[0].outcome).toBe("matched");
  expect(observed.diagnostics[0].searches[0]).toEqual({
    mode: "sku",
    status: 200,
    count: 5,
  });
  expect(JSON.stringify(observed.diagnostics)).not.toContain("CFH97");
  expect(observed.external).toHaveLength(0);
});
test("carded camera capture uses one clean photo and follows the same local OCR path", async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 1000;
      const ctx = c.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 800, 1000);
      window.ocrCameraCanvas = c;
      return c.captureStream(10);
    };
  });
  const { observed } = await setup(page);
  await page
    .locator(".scan-type")
    .first()
    .getByRole("button", { name: "Fotoğraf Çek" })
    .click();
  const shutter = page.getByRole("button", {
    name: "Fotoğraf Çek",
    exact: true,
  });
  await expect(shutter).toBeEnabled();
  await shutter.click();
  await expect(page.locator(".scan-previews img")).toHaveCount(1);
  await start(page);
  await expect(page.locator(".vehicle-card")).toHaveCount(5);
  expect(observed.analyses).toHaveLength(0);
  expect(observed.writes).toHaveLength(0);
});
test("model-only OCR sends a normalized-model lookup and ignores branding and serial/year numbers", async ({
  page,
}) => {
  const { observed, upload } = await setup(page, {
    text: [
      "HOT WHEELS",
      "HW SCREEN TIME",
      "2/10",
      "© 2025 Mattel",
      "'68 COPO CAMARO",
    ],
    nameOnly: true,
  });
  await upload();
  await start(page);
  await expect(page.locator(".vehicle-card")).toHaveCount(5);
  expect(observed.lookups).toEqual([
    { ocrModel: "'68 COPO CAMARO", pageSize: "5" },
  ]);
  expect(observed.analyses).toHaveLength(0);
});
test("unreadable card uses exactly the same photo once with consent, including after no result", async ({
  page,
}) => {
  const { observed, upload, firstPhoto } = await setup(page, { text: [] });
  await upload();
  const shot = async (name) => {
    if (process.env.SHOTS)
      await page.screenshot({
        path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png`,
      });
  };
  await shot("scan-idle");
  await page.getByRole("checkbox").check();
  await start(page);
  await expect(
    page.getByRole("heading", { name: "Eşleşme bulunamadı" }),
  ).toBeVisible();
  await shot("scan-done");
  expect(observed.analyses).toEqual([
    {
      scanType: "Carded",
      images: [{ mimeType: "image/png", data: firstPhoto }],
      aiConsent: true,
      useHotPoint: false,
    },
  ]);
  await page.getByRole("button", { name: "Yeniden tara", exact: true }).click();
  await expect(page.getByText("Bu fotoğrafta AI zaten denendi")).toBeVisible();
  expect(observed.analyses).toHaveLength(1);
  expect(observed.writes).toHaveLength(0);
});
test("no consent means no upload; explicit Gemini choice reuses the photo", async ({
  page,
}) => {
  const { observed, upload, firstPhoto } = await setup(page, {
    text: ["NO SUCH MODEL"],
    ocrMatch: false,
  });
  await upload();
  // The permission starts unticked, which keeps the photo away from Gemini.
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await start(page);
  await expect(
    page.getByRole("heading", { name: "Eşleşme bulunamadı" }),
  ).toBeInViewport();
  await expect(page.getByText(/izin kutusunu işaretle/)).toBeVisible();
  expect(observed.analyses).toHaveLength(0);
  // With the permission given later, trying again goes straight to AI.
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Yeniden tara", exact: true }).click();
  await expect(page.locator(".scan-outcome")).toContainText(
    "AI taraması · Tamamlandı",
  );
  expect(observed.analyses).toHaveLength(1);
  expect(observed.analyses[0].images[0].data).toBe(firstPhoto);
});
for (const provider of [429, 502, 504])
  test(`Gemini ${provider} keeps manual search and photo replacement available without retry`, async ({
    page,
  }) => {
    const { observed, upload } = await setup(page, { text: [], provider });
    await upload();
    await page.getByRole("checkbox").check();
    await start(page);
    await expect(
      page.getByText(
        provider === 429
          ? "AI kullanım sınırı doldu"
          : "AI taraması tamamlanamadı",
      ),
    ).toBeVisible();
    await page.getByRole("button", { name: "Elle ara", exact: true }).click();
    await page
      .getByLabel("Model adı veya ürün kodu", { exact: true })
      .fill("CFH97");
    await expect(page.locator(".vehicle-card")).toHaveCount(5);
    expect(observed.analyses).toHaveLength(1);
    expect(observed.writes).toHaveLength(0);
    await expect(
      page.getByRole("button", { name: "Atla", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Fotoğrafı değiştir", exact: true }),
    ).toBeVisible();
  });
test("loose scan without readable text goes on to Gemini and the Base follow-up", async ({
  page,
}) => {
  const { observed, upload } = await setup(page, { text: [] });
  await upload("Loose");
  // The analyse button is ready without the permission; AI needs the tick.
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("checkbox").check();
  await expect(
    page.getByRole("button", { name: "Analizi Başlat" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Analizi Başlat" }).click();
  await expect(
    page.getByRole("button", { name: "Alt yüz", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Alt yüz", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Kartonetsiz Çekim Rehberi" }),
  ).toBeVisible();
  expect(observed.analyses).toHaveLength(1);
  expect(observed.analyses[0].scanType).toBe("Loose");
});
test("real Tesseract runs locally on the scan screen and caches the English model", async ({
  page,
}) => {
  test.setTimeout(90000);
  const { observed, upload } = await setup(page, { realOcr: true });
  await upload();
  expect(observed.assets).toHaveLength(0);
  // Without the permission a second look is on this device again.
  await page.getByRole("checkbox").uncheck();
  await start(page);
  await expect(
    page.getByRole("heading", { name: "Aracını seç", exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".vehicle-card")).toHaveCount(5);
  expect(observed.lookups[0].ocrSku).toBe("CFH97");
  const models = observed.assets.filter((p) =>
    p.endsWith("eng.traineddata.gz"),
  ).length;
  expect(models).toBe(1);
  await page.getByRole("button", { name: "Yeniden tara", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Aracını seç", exact: true }),
  ).toBeVisible({ timeout: 75000 });
  await expect(page.locator(".vehicle-card")).toHaveCount(5);
  expect(
    observed.assets.filter((p) => p.endsWith("eng.traineddata.gz")),
  ).toHaveLength(models);
  expect(observed.analyses).toHaveLength(0);
  expect(observed.external).toHaveLength(0);
});

test("method banner shows AI while waiting and labels an empty real result accurately", async ({
  page,
}) => {
  let release;
  const recognitionGate = new Promise((resolve) => {
    release = resolve;
  });
  const { observed, upload } = await setup(page, { text: [], recognitionGate });
  await upload();
  // Nothing is running yet, so no method is claimed.
  await expect(
    page.getByRole("region", { name: "Tarama yöntemi" }),
  ).toHaveCount(0);
  await page.getByRole("checkbox").check();
  await start(page);
  const method = page.getByRole("region", { name: "Tarama yöntemi" });
  await expect(method).toContainText("AI taraması · Gemini");
  await expect(method).toHaveAttribute("aria-busy", "true");
  await method.screenshot({
    path: `../artifacts/scan-method-${test.info().project.name}-ai-wait.png`,
  });
  release();
  await expect(page.locator(".scan-outcome")).toContainText(
    "AI taraması · Tamamlandı",
  );
  await expect(
    page.getByRole("heading", { name: "Eşleşme bulunamadı" }),
  ).toBeVisible();
  expect(observed.analyses).toHaveLength(1);
});
for (const mockResult of [true, false])
  test(`cached ${mockResult ? "demo" : "AI"} result is identified without claiming a new inference`, async ({
    page,
  }) => {
    const { observed, upload } = await setup(page, {
      text: [],
      mockResult,
      cached: true,
    });
    await upload();
    await page.getByRole("checkbox").check();
    await start(page);
    await expect(page.locator(".scan-outcome")).toContainText(
      mockResult ? "AI yapılmadı · Demo sonucu" : "AI taraması · Önceki sonuç",
    );
    await expect(page.locator(".vehicle-card")).toHaveCount(0);
    if (mockResult)
      await expect(
        page.getByText("Önceki demo sonucu kullanıldı"),
      ).toBeVisible();
    expect(observed.analyses).toHaveLength(1);
    expect(observed.writes).toHaveLength(0);
  });

test.describe("local private photo diagnosis", () => {
  test("reads a local supplied card without uploads or AI", async ({
    page,
  }) => {
    test.skip(
      !process.env.HOTCOLLECT_OCR_PHOTO ||
        !process.env.HOTCOLLECT_OCR_EXPECTED_MODEL,
      "Private photo stays outside the repository.",
    );
    test.setTimeout(90000);
    const expected = process.env.HOTCOLLECT_OCR_EXPECTED_MODEL;
    const { observed } = await setup(page, {
      realOcr: true,
      exactModel: expected,
      allowFuzzyPhoto: true,
    });
    await page
      .locator(".scan-type")
      .first()
      .getByRole("button", { name: "Galeriden Yükle" })
      .click();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(process.env.HOTCOLLECT_OCR_PHOTO);
    await start(page);
    await expect(page.locator(".vehicle-card")).toHaveCount(5, {
      timeout: 75000,
    });
    expect(
      observed.lookups.some(
        (q) =>
          (q.ocrModel || "").toLowerCase().replace(/[^a-z0-9]/g, "") ===
            expected.toLowerCase().replace(/[^a-z0-9]/g, "") ||
          (q.ocrFuzzy || "")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "")
            .includes(
              expected
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "")
                .replace(/^\d{2}/, ""),
            ),
      ),
    ).toBe(true);
    expect(observed.analyses.length).toBe(0);
    expect(observed.writes.length).toBe(0);
    expect(observed.external.length).toBe(0);
  });
});

for (const [label, options] of [
  ["no photo yet", {}],
  ["contribution waiting", { contributionReserved: true }],
  ["catalog already has a photo", { archivePhoto: true }],
])
  test(`collection add asks for the scan photo only when the vehicle has none (${label})`, async ({
    page,
  }) => {
    const reserved = Boolean(
      options.contributionReserved || options.archivePhoto,
    );
    const { observed, upload, firstPhoto } = await setup(page, options);
    await upload();
    await start(page);
    await page
      .locator(".vehicle-card")
      .first()
      .getByRole("button", { name: "Bu araç", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Koleksiyonuma Ekle", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Kaydet", exact: true })
      .click();
    if (reserved) {
      await expect(page.getByRole("dialog")).toHaveCount(0);
    } else {
      const modal = page.getByRole("dialog");
      await expect(
        modal.getByRole("heading", { name: "Katalog Fotoğrafı Katkısı" }),
      ).toBeVisible();
      expect(observed.contributions).toHaveLength(0);
      await modal.getByRole("checkbox").nth(0).check();
      await modal.getByRole("checkbox").nth(1).check();
      await modal.getByRole("button", { name: "Admin onayına gönder" }).click();
      await expect(modal).toHaveCount(0);
      expect(observed.contributions).toHaveLength(1);
      expect(observed.contributions[0].image.data).toBe(firstPhoto);
    }
    expect(observed.analyses).toHaveLength(0);
    expect(observed.contributions).toHaveLength(reserved ? 0 : 1);
  });

test("small label fallback works when sparse OCR detects no text boxes", async ({
  page,
}) => {
  const { observed, upload } = await setup(page, {
    labelFallbackText: ["HONDA CIVIC SI"],
    nameOnly: true,
  });
  await upload();
  await start(page);
  await expect(page.locator(".vehicle-card")).toHaveCount(5);
  expect(observed.lookups).toContainEqual({
    ocrModel: "HONDA CIVIC SI",
    pageSize: "5",
  });
  expect(observed.analyses).toHaveLength(0);
  expect(observed.writes).toHaveLength(0);
  expect(observed.external).toHaveLength(0);
});

test("matched carded scan shows a simple choice and reveals actions only after selection", async ({
  page,
}) => {
  const { observed, upload } = await setup(page);
  await upload();
  await start(page);
  await expect(
    page.getByRole("heading", { name: "Aracını seç", exact: true }),
  ).toBeVisible();
  for (const name of ["Analizi Başlat", "Koleksiyonuma Ekle", "Listeme Ekle"])
    await expect(page.getByRole("button", { name, exact: true })).toHaveCount(
      0,
    );
  await expect(page.getByText("Tarama ayarları", { exact: true })).toHaveCount(
    0,
  );
  await expect(page.getByText("Doğru aracı seç.", { exact: true })).toHaveCount(
    0,
  );
  // Recovery actions stay visible and compact with usable touch targets.
  const sizes = [];
  for (const name of [
    "Elle ara",
    "Yeniden tara",
    "Fotoğrafı değiştir",
    "Koleksiyonda eksik, bildir",
  ]) {
    const option = page.getByRole("button", { name, exact: true });
    await expect(option).toBeVisible();
    const box = await option.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeLessThanOrEqual(112);
    sizes.push(Math.round(box.width));
  }
  expect(new Set(sizes).size).toBe(1);
  await expect(
    page.getByRole("button", { name: "Bu araç", exact: true }),
  ).toHaveCount(5);
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      theme,
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: `../artifacts/carded-simple-${test.info().project.name}-${theme}.png`,
      fullPage: true,
    });
  }
  await page
    .locator(".vehicle-card")
    .first()
    .getByRole("button", { name: "Bu araç", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Seçtiğin araç" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Koleksiyonuma Ekle", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Listeme Ekle", exact: true }),
  ).toBeVisible();
  expect(observed.writes).toHaveLength(0);
  expect(observed.analyses).toHaveLength(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // The device's matches were wrong, so with permission AI takes the second look.
  // The permission starts unticked, so it is offered beside the matches too.
  await expect(page.getByText("Aynı fotoğrafı bir kez daha oku")).toBeVisible();
  await page.locator(".consent input").check();
  await expect(page.getByText("Bu kez yapay zekâ incelesin")).toBeVisible();
  await page.getByRole("button", { name: "Yeniden tara", exact: true }).click();
  await expect.poll(() => observed.analyses.length).toBe(1);
  await expect(page.locator(".scan-outcome")).toBeVisible();
});
test("a car AI names but the catalog lacks is reported with that name, still editable", async ({
  page,
}) => {
  const { observed, upload } = await setup(page, {
    text: ["JBY69"],
    ocrMatch: false,
    aiFeatures: { modelName: "Fiat 500 Topolino", productCode: null },
  });
  await upload();
  await page.getByRole("checkbox").check();
  await expect(
    page.getByRole("button", { name: "Koleksiyonda eksik, bildir" }),
  ).toHaveCount(0);
  await start(page);
  const outcome = page.locator(".scan-outcome");
  await expect(outcome).toContainText(
    "Katalogda güvenilir bir eşleşme bulunamadı",
  );
  await expect(outcome).toContainText("Fiat 500 Topolino");
  await expect(outcome).toBeInViewport();
  if (process.env.SHOTS)
    await page.screenshot({
      path: `${process.env.SHOTS}/scan-identified-${test.info().project.name}.png`,
    });
  await outcome.getByRole("button", { name: "Hemen bildir" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Araç adı")).toHaveValue("Fiat 500 Topolino");
  await expect(dialog.getByLabel("Ürün kodu")).toHaveValue("JBY69");
  await expect(dialog.getByText("Adı yapay zekâ önerdi")).toBeVisible();
  await dialog.getByLabel("Araç adı").fill("Fiat 500 Topolino (1936)");
  const send = dialog.getByRole("button", { name: "Bildir", exact: true });
  await expect(send).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /incelemesine/ }).check();
  await expect(
    dialog.getByRole("button", { name: "Bildir", exact: true }),
  ).toBeDisabled();
  await dialog.getByRole("checkbox", { name: /herkese/ }).check();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await send.click();
  await expect(dialog).toBeHidden();
  expect(observed.missing).toMatchObject({
    packaging: "Carded",
    modelName: "Fiat 500 Topolino (1936)",
    sku: "JBY69",
    reviewConsent: true,
    shareConsent: true,
    client: "web",
  });
  expect(observed.missing.images).toHaveLength(1);
  expect(observed.missing.images[0].mimeType).toBe("image/jpeg");
  await expect(
    page.getByRole("button", { name: "Bildirimin gönderildi" }),
  ).toBeDisabled();
  // Reporting costs no further AI scan.
  expect(observed.analyses).toHaveLength(1);
});
for (const type of ["Carded", "Loose"])
  test(`${type}: when AI fails the member types the name and reports the car`, async ({
    page,
  }) => {
    const { observed, upload } = await setup(page, { text: [], provider: 502 });
    await upload(type);
    await page.getByRole("checkbox").check();
    await page.locator(".scan-analyze").click();
    await page
      .getByRole("button", { name: "Koleksiyonda eksik, bildir" })
      .click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByLabel("Araç adı")).toHaveValue("");
    await dialog.getByRole("checkbox", { name: /incelemesine/ }).check();
    await expect(
      dialog.getByRole("button", { name: "Bildir", exact: true }),
    ).toBeDisabled();
    await dialog.getByRole("checkbox", { name: /herkese/ }).check();
    const send = dialog.getByRole("button", { name: "Bildir", exact: true });
    await expect(send).toBeDisabled();
    await dialog.getByLabel("Araç adı").fill("Fiat 500 Topolino");
    await send.click();
    await expect(dialog).toBeHidden();
    expect(observed.missing).toMatchObject({
      packaging: type,
      modelName: "Fiat 500 Topolino",
      sku: "",
    });
  });
test("a code typed by hand without a result starts the report", async ({
  page,
}) => {
  const { observed, upload } = await setup(page, { ocrMatch: false });
  await page.route("**/api/v1/catalog?q=**", (route) =>
    route.fulfill({ json: { items: [], total: 0, page: 1, pageSize: 5 } }),
  );
  await upload();
  await page.getByRole("button", { name: "Elle ara" }).click();
  await page.getByLabel("Model adı veya ürün kodu").fill("jkl02");
  await page
    .getByRole("button", { name: "Koleksiyonda eksik, bildir" })
    .click();
  await expect(page.getByLabel("Ürün kodu (biliyorsan)")).toHaveValue("JKL02");
  await expect(page.getByLabel("Araç adı")).toHaveValue("");
  expect(observed.analyses).toHaveLength(0);
});

for (const mode of ["OCR", "Carded AI", "Loose AI"])
  test(`${mode} candidates keep long names and wheel details above full-width actions`, async ({
    page,
  }) => {
    const { observed, upload } = await setup(page, {
      longLabels: true,
      text: mode === "OCR" ? ["CFH97"] : [],
      aiMatches: true,
      aiFeatures: { suggestedAngles: [] },
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await upload(mode === "Loose AI" ? "Loose" : "Carded");
    if (mode !== "OCR") await page.getByRole("checkbox").check();
    await start(page);
    const cards = page.locator(".scan-candidate-card");
    await expect(cards).toHaveCount(5);
    for (const width of [320, 375, 390, 768]) {
      await page.setViewportSize({ width, height: 844 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(
          (t) => (document.documentElement.dataset.theme = t),
          theme,
        );
        for (const card of await cards.all()) {
          const box = await card.boundingBox();
          expect(box.height).toBeLessThan(550);
          await expect(card.locator("h3")).toHaveText(
            "'98 SUBARU IMPREZA 22B-STI VERSION",
          );
          await expect(card.locator(".compare-toggle")).toHaveCount(0);
          for (const action of await card.locator("footer button").all()) {
            const rect = await action.boundingBox();
            const expected = await action.evaluate(e => {
              const footer=e.closest('footer'), style=getComputedStyle(footer);
              return footer.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
            });
            expect(Math.abs(rect.width - expected)).toBeLessThanOrEqual(1);
            expect(rect.height).toBeGreaterThanOrEqual(44);
            expect(rect.height).toBeLessThan(100);
          }
          const footer = await card.locator("footer").boundingBox(),
            copy = await card.locator(".vehicle-copy").boundingBox();
          expect(footer.y).toBeGreaterThanOrEqual(copy.y + copy.height - 1);
          if (mode !== "Loose AI") {
            const meta = await card
              .locator(".scan-candidate-meta")
              .boundingBox();
            expect(meta.width).toBeGreaterThan(box.width - 3);
            expect(footer.y).toBeGreaterThanOrEqual(meta.y + meta.height - 1);
          }
        }
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        if (width === 390)
          await page.screenshot({
            path: `../artifacts/scan-results-${mode.replaceAll(" ", "-")}-${theme}-${test.info().project.name}.png`,
            fullPage: true,
          });
      }
    }
    expect(observed.analyses).toHaveLength(mode === "OCR" ? 0 : 1);
    expect(observed.writes).toHaveLength(0);
    if (mode !== "Loose AI") {
      await cards
        .first()
        .getByRole("button", { name: "Bu araç", exact: true })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Seçtiğin araç" }),
      ).toBeVisible();
      expect(observed.writes).toHaveLength(0);
    }
  });
