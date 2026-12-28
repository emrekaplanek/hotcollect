import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ScanSearch } from "lucide-react";
import { useApp, go } from "../App";
import { request, details, variantDetails } from "../lib";
import { Modal, VehicleCard } from "../components";
import { InstanceForm } from "./Collection";
import PhotoContribution from "./PhotoContribution";
import ScanMethod from "./ScanMethod";
import { startOcrDiagnostic } from "../ocr/diagnostics";
import { ScanNotice } from "./AiFeatures";

async function hasCatalogPhoto(detail) {
  if (detail.photo_id) return true;
  try {
    const found = await request("/local-images/lookup", [detail.variant_id]);
    return /^[a-f0-9]{64}$/.test(found?.[detail.variant_id] || "");
  } catch {
    return false;
  }
}

export default function CardedScan({ image, onBusy, replace }) {
  const { act, busy, open, chooseList, session } = useApp();
  const [region, setRegion] = useState("label"),
    [stage, setStage] = useState("idle"),
    [message, setMessage] = useState(""),
    [matches, setMatches] = useState([]),
    [consent, setConsent] = useState(true),
    [usedGemini, setUsedGemini] = useState(false),
    [source, setSource] = useState("ocr"),
    [aiState, setAiState] = useState(null),
    [manual, setManual] = useState(false),
    [query, setQuery] = useState(""),
    [selected, setSelected] = useState(null),
    [add, setAdd] = useState(null),
    [share, setShare] = useState(null);
  const lock = useRef(false),
    attempted = useRef(false),
    current = useRef(null);
  const working = ["ocr", "catalog", "gemini"].includes(stage);
  useEffect(() => {
    setStage("idle");
    setMessage("");
    setMatches([]);
    setSource("ocr");
    setAiState(null);
    setUsedGemini(false);
    setManual(false);
    setQuery("");
    setConsent(true);
    attempted.current = false;
    return () => {
      current.current?.abort();
      lock.current = false;
      onBusy(false);
    };
  }, [image, onBusy]);
  useEffect(() => {
    if (!manual) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!query.trim()) {
        setMatches([]);
        setStage("done");
        return;
      }
      setStage("catalog");
      setMessage("Katalogda aranıyor…");
      try {
        const data = await request(
          "/catalog?q=" + encodeURIComponent(query.trim()) + "&pageSize=5",
          undefined,
          undefined,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setMatches(data.items.slice(0, 5));
        setSource("manual");
        setMessage(
          data.items.length
            ? "Katalogdan doğru aracı seç."
            : "Sonuç bulunamadı.",
        );
      } catch {
        if (!controller.signal.aborted) setMessage("Arama tamamlanamadı.");
      } finally {
        if (!controller.signal.aborted) setStage("done");
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, manual]);
  // Runs the prepared searches in order until one finds something.
  async function lookup(steps, signal, searched, diagnostic) {
    for (const { mode, params } of steps) {
      const path = "/catalog?" + new URLSearchParams(params) + "&pageSize=5";
      if (searched.has(path)) continue;
      searched.add(path);
      setStage("catalog");
      setMessage("Katalog aranıyor…");
      const result = await diagnostic.query(mode, path, signal);
      if (result.items.length) return result.items.slice(0, 5);
    }
    return [];
  }
  async function gemini(signal) {
    if (!consent || attempted.current) return;
    // Set before the request; failures and empty results must never trigger a retry.
    attempted.current = true;
    setUsedGemini(true);
    setSource("gemini");
    setAiState({ status: "running" });
    setStage("gemini");
    setMessage("AI yanıtı bekleniyor…");
    try {
      const data = await request(
        "/recognitions",
        { scanType: "Carded", images: [image], aiConsent: true },
        undefined,
        signal,
      );
      if (signal.aborted) return;
      if (typeof data.result.ai?.isMock !== "boolean")
        throw new Error("Geçersiz analiz yanıtı.");
      const mock = data.result.ai.isMock;
      setAiState({
        status: mock ? "mock" : "complete",
        cached: data.cached === true,
      });
      const candidates = (mock ? [] : data.result.matches)
        .slice(0, 5)
        .map((m) => ({
          variant_id: m.variantId,
          photo_id: m.photoId,
          catalog: m.catalog,
        }));
      setMatches(candidates);
      setSource("gemini");
      setMessage(
        mock
          ? data.cached
            ? "Önceki demo sonucu kullanıldı."
            : "AI analizi yapılmadı."
          : candidates.length
            ? "Doğru aracı seç."
            : "Eşleşme bulunamadı.",
      );
    } catch (error) {
      if (!signal.aborted) {
        setAiState({ status: error.status === 429 ? "quota" : "failed" });
        setMessage(
          error.status === 429
            ? "AI kullanım sınırı doldu."
            : "AI taraması tamamlanamadı.",
        );
      }
    }
  }
  async function run(onlyGemini = false) {
    if (lock.current || (onlyGemini && (!consent || attempted.current))) return;
    lock.current = true;
    onBusy(true);
    const controller = new AbortController();
    current.current = controller;
    const diagnostic = onlyGemini ? null : startOcrDiagnostic(region);
    let diagnosticOutcome = "ocr_error",
      timedOut = false;
    let reader, timer, ocr;
    let hasText = false,
      ocrFailed = false,
      catalogFailed = false;
    try {
      if (!onlyGemini) {
        setManual(false);
        setMatches([]);
        setSource("ocr");
        setStage("ocr");
        setMessage("Tarama hazırlanıyor…");
        ocr = new AbortController();
        controller.signal.addEventListener("abort", () => ocr.abort(), {
          once: true,
        });
        const work = async () => {
          const [{ createCardReader }, { catalogSteps, lastSteps }] =
            await Promise.all([
              import("../ocr/carded"),
              import("../ocr/cardText"),
            ]);
          reader = await createCardReader(ocr.signal, (value) => {
            if (!ocr.signal.aborted) setMessage(value);
          });
          const searched = new Set();
          const passes = [];
          const search = async (steps) => {
            try {
              return await lookup(steps, ocr.signal, searched, diagnostic);
            } catch (error) {
              if (!ocr.signal.aborted) catalogFailed = true;
              throw error;
            }
          };
          for (const pass of region === "full"
            ? ["full", "deep"]
            : ["label", "full", "deep"]) {
            if (ocr.signal.aborted) return [];
            setStage("ocr");
            setMessage("Yazı okunuyor…");
            const text =
              pass === "deep"
                ? await reader.deep(image)
                : await reader.read(image, pass === "full");
            diagnostic.read(text);
            hasText ||=
              text.codes.length > 0 ||
              text.models.length > 0 ||
              (text.lines?.length || 0) > 0 ||
              (text.loose || []).some((l) => l.score >= 60);
            passes.push(text);
            const found = await search(catalogSteps(text));
            if (found.length) return found;
          }
          return search(lastSteps(passes));
        };
        let found = [];
        try {
          found = await Promise.race([
            work(),
            new Promise((_, reject) => {
              timer = setTimeout(() => {
                timedOut = true;
                ocr.abort();
                reject(new Error("OCR zaman aşımı"));
              }, 60000);
            }),
          ]);
        } catch {
          ocrFailed = !catalogFailed;
        } finally {
          clearTimeout(timer);
          ocr.abort();
          reader?.close();
        }
        if (controller.signal.aborted) return;
        diagnosticOutcome = found.length
          ? "matched"
          : timedOut
            ? "timeout"
            : catalogFailed
              ? "catalog_error"
              : ocrFailed
                ? "ocr_error"
                : hasText
                  ? "nomatch"
                  : "notext";
        diagnostic.finish(diagnosticOutcome);
        if (found.length) {
          setMatches(found);
          setMessage("Doğru aracı seç.");
          return;
        }
        setMessage(
          attempted.current
            ? "Bu fotoğrafta AI zaten denendi."
            : catalogFailed
              ? "Kataloğa ulaşılamadı."
              : ocrFailed
                ? "Görsel tarama tamamlanamadı."
                : hasText
                  ? "Katalogda eşleşme bulunamadı."
                  : "Kartonet yazısı okunamadı.",
        );
      }
      if (!catalogFailed) await gemini(controller.signal);
    } finally {
      diagnostic?.finish(
        controller.signal.aborted ? "cancelled" : diagnosticOutcome,
      );
      clearTimeout(timer);
      reader?.close();
      if (!controller.signal.aborted) {
        setStage("done");
        onBusy(false);
        lock.current = false;
      }
    }
  }
  let method = { method: "ocr", title: "Görsel tarama" };
  if (manual) method = { method: "catalog", title: "Elle arama" };
  else if (stage === "gemini")
    method = { method: "ai", title: "AI taraması · Gemini" };
  else if (source === "gemini" && aiState)
    method = {
      method: "ai",
      title:
        aiState.status === "mock"
          ? "AI yapılmadı · Demo sonucu"
          : aiState.status === "quota"
            ? "AI taraması · Kullanım sınırı"
            : aiState.status === "failed"
              ? "AI taraması · Tamamlanamadı"
              : aiState.cached
                ? "AI taraması · Önceki sonuç"
                : "AI taraması · Tamamlandı",
    };
  else if (stage === "catalog")
    method = { method: "catalog", title: "Katalog aranıyor" };
  else if (stage === "done")
    method = {
      method: "ocr",
      title: matches.length
        ? "Görsel tarama · Eşleşme bulundu"
        : "Görsel tarama · Sonuç yok",
    };
  const hasResults = matches.length > 0;
  const startManual = () => {
    setManual(true);
    setMatches([]);
    setSource("manual");
    setMessage("Model adı veya ürün kodunu yaz.");
  };
  const resetSearch = () => {
    setManual(false);
    setMatches([]);
    setStage("idle");
    setSource("ocr");
    setMessage("");
  };
  return (
    <section className="panel carded-scan" aria-label="Kartonet yazısını oku">
      {hasResults ? (
        <header className="carded-result-heading" aria-live="polite">
          <h2>Aracını seç</h2>
          <ScanMethod
            {...method}
            title={
              source === "gemini"
                ? aiState?.cached
                  ? "AI · Önceki sonuç"
                  : "AI taraması"
                : manual
                  ? "Elle arama"
                  : "Görsel tarama"
            }
            compact
          />
        </header>
      ) : (
        <ScanMethod {...method} working={working} />
      )}
      {!hasResults && (
        <>
          <details>
            <summary>Tarama ayarları</summary>
            <label>
              Okuma alanı
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                disabled={working}
              >
                <option value="label">Otomatik</option>
                <option value="full">Tam fotoğraf</option>
              </select>
            </label>
          </details>
          <button
            className="primary scan-analyze"
            onClick={() => run()}
            disabled={working || manual}
          >
            <ScanSearch size={20} aria-hidden="true" />
            Fotoğrafı Analiz Et
          </button>
          <p role="status" aria-live="polite">
            {message}
          </p>
          <label className="checkbox consent">
            <input
              type="checkbox"
              checked={consent}
              disabled={working || usedGemini}
              onChange={(e) => setConsent(e.target.checked)}
            />
            Eşleşme bulunamazsa fotoğrafımın Google Gemini ile analiz edilmesine
            izin veriyorum. <ScanNotice />
          </label>
          {stage === "done" && !matches.length && !manual && (
            <>
              <button
                disabled={!consent || working || usedGemini}
                onClick={() => run(true)}
              >
                Gemini ile dene
              </button>
            </>
          )}
          {session.mock && (
            <p className="warning">
              Demo modu: Görseller gerçek yapay zekâ ile analiz edilmez.
            </p>
          )}
          <div className="actions">
            <button disabled={working} onClick={startManual}>
              Elle ara
            </button>
            <button disabled={working} onClick={() => go("catalog")}>
              Atla
            </button>
            <button disabled={working} onClick={replace}>
              Fotoğrafı değiştir
            </button>
          </div>
        </>
      )}
      {manual && (
        <label>
          Model adı veya ürün kodu
          <input
            type="search"
            maxLength={160}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Örn. CFH97 veya COPO Camaro"
          />
        </label>
      )}
      {matches.length > 0 && (
        <>
          <div className="vehicle-grid">
            {matches.map((item) => (
              <VehicleCard
                key={item.variant_id}
                item={item}
                open={setSelected}
                extra={
                  <>
                    <p>
                      {[item.catalog.wheel_types, item.catalog.sku]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <button
                      className="primary full"
                      onClick={() => setSelected(item)}
                    >
                      Bu araç
                    </button>
                  </>
                }
              />
            ))}
          </div>
          <div className="carded-result-options">
            <button disabled={working} onClick={startManual}>
              Hiçbiri · Elle ara
            </button>
            <details>
              <summary>
                Diğer seçenekler <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <div className="actions">
                <button disabled={working} onClick={resetSearch}>
                  Yeniden tara
                </button>
                <button disabled={working} onClick={replace}>
                  Fotoğrafı değiştir
                </button>
                <button disabled={working} onClick={() => go("catalog")}>
                  Atla
                </button>
              </div>
            </details>
          </div>
        </>
      )}
      {selected && (
        <Modal title="Seçtiğin araç" close={() => setSelected(null)}>
          <h3>{selected.catalog.title}</h3>
          <p>
            {[
              selected.catalog.release_year,
              selected.catalog.series_name,
              selected.catalog.body_color,
              selected.catalog.wheel_types,
              selected.catalog.sku,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <div className="stack">
            <button
              className="primary"
              disabled={busy}
              onClick={() => {
                setAdd(selected);
                setSelected(null);
              }}
            >
              Koleksiyonuma Ekle
            </button>
            <button
              disabled={busy}
              onClick={() => {
                chooseList(selected);
                setSelected(null);
              }}
            >
              Listeme Ekle
            </button>
            <button
              onClick={() => {
                open(selected);
                setSelected(null);
              }}
            >
              Araç detayları
            </button>
          </div>
        </Modal>
      )}
      {share && (
        <PhotoContribution
          variantId={share.variant_id}
          catalog={share.catalog}
          initialImage={image}
          close={() => {
            setShare(null);
            go("collection");
          }}
        />
      )}
      {add && (
        <Modal
          title="Seçtiğim Çeşidi Koleksiyona Ekle"
          close={() => setAdd(null)}
        >
          <p>{details(add.catalog.title, variantDetails(add.catalog))}</p>
          <InstanceForm
            busy={busy}
            submit={async (instance) => {
              if (
                await act(
                  () =>
                    request("/collection", {
                      variantId: add.variant_id,
                      instance,
                      addCopy: false,
                    }),
                  "Seçtiğin araç eklendi.",
                )
              ) {
                setAdd(null);
                try {
                  const detail = await request("/catalog/" + add.variant_id);
                  // Ask for a photo only when the vehicle has none yet; with a photo the
                  // user can still contribute later from the vehicle's detail page.
                  if (
                    detail.variant_id &&
                    !detail.contribution_reserved &&
                    !(await hasCatalogPhoto(detail))
                  ) {
                    setShare(detail);
                    return;
                  }
                } catch {
                  // Optional contribution must not turn a successful collection add into an error.
                }
                go("collection");
              }
            }}
          />
        </Modal>
      )}
    </section>
  );
}
