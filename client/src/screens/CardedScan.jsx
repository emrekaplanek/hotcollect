import React, { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  RotateCcw,
  ScanSearch,
  Search,
  SkipForward,
} from "lucide-react";
import { useApp, go } from "../App";
import { request, details, variantDetails } from "../lib";
import { Modal, VehicleCard } from "../components";
import { InstanceForm } from "./Collection";
import PhotoContribution from "./PhotoContribution";
import ScanMethod from "./ScanMethod";
import { startOcrDiagnostic } from "../ocr/diagnostics";
import {
  AiConsent,
  canUseAi,
  paysWithPoint,
  startingConsent,
} from "./AiFeatures";
import ScanOutcome, { IDENTIFIED } from "./ScanOutcome";
import { AiRights, NotRead } from "./Pro";
import AdSlot from "../AdSlot";
import MissingVehicle from "./MissingVehicle";
import ScanOptions, { ScanOption } from "./ScanOptions";

async function hasCatalogPhoto(detail) {
  if (detail.photo_id) return true;
  try {
    const found = await request("/local-images/lookup", [detail.variant_id]);
    return /^[a-f0-9]{64}$/.test(found?.[detail.variant_id] || "");
  } catch {
    return false;
  }
}

// What to tell when the scan ended without a car.
function noMatch({ message, aiState, seen }) {
  const title = message.replace(/\.$/, "");
  if (aiState?.status === "complete")
    return {
      title: seen?.modelName ? IDENTIFIED : title,
      text: seen?.modelName
        ? `Yapay zekâya göre bu araç: ${seen.modelName}. Bildir, inceleyip ekleyelim.`
        : "Yazı okuma ve yapay zekâ ile aradık, katalogda bulamadık.",
    };
  if (aiState?.status === "failed")
    return {
      title,
      text: "Sorun geçici olabilir. Bu tarama hakkından düşmedi.",
      problem: true,
    };
  return { title, problem: !/eşleşme|okunamadı/i.test(title) };
}

export default function CardedScan({ image, onBusy, replace }) {
  const { act, busy, open, chooseList, session, membership, refresh } =
    useApp();
  const [stage, setStage] = useState("idle"),
    [message, setMessage] = useState(""),
    [matches, setMatches] = useState([]),
    [consent, setConsent] = useState(startingConsent),
    [usedGemini, setUsedGemini] = useState(false),
    [source, setSource] = useState("ocr"),
    [aiState, setAiState] = useState(null),
    [manual, setManual] = useState(false),
    [query, setQuery] = useState(""),
    // What the scans read, offered as a start when the member reports a missing car.
    [readCode, setReadCode] = useState(""),
    [seen, setSeen] = useState(null),
    // The device has read this photo, so another try may go straight to AI.
    [scanned, setScanned] = useState(false),
    [selected, setSelected] = useState(null),
    [add, setAdd] = useState(null),
    [share, setShare] = useState(null);
  const lock = useRef(false),
    attempted = useRef(false),
    current = useRef(null),
    panel = useRef(null);
  // The outcome appears below the photo, on a phone often out of sight.
  useEffect(() => {
    if (stage === "done") panel.current?.scrollIntoView({ block: "nearest" });
  }, [stage]);
  const working = ["ocr", "catalog", "gemini"].includes(stage);
  useEffect(() => {
    setStage("idle");
    setMessage("");
    setMatches([]);
    setSource("ocr");
    setAiState(null);
    setReadCode("");
    setSeen(null);
    setScanned(false);
    setUsedGemini(false);
    setManual(false);
    setQuery("");
    setConsent(startingConsent());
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
    if (attempted.current) return;
    // Comes before the permission: without scans left, giving it would change nothing.
    if (!canUseAi(membership)) return setAiState({ status: "pro" });
    if (!consent) return;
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
        { scanType: "Carded", images: [image], aiConsent: true, useHotPoint: paysWithPoint(membership) },
        undefined,
        signal,
      );
      if (signal.aborted) return;
      if (typeof data.result.ai?.isMock !== "boolean")
        throw new Error("Geçersiz analiz yanıtı.");
      const mock = data.result.ai.isMock;
      if (!mock) setSeen(data.result.ai.features);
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
        const locked = error.code === "pro_required";
        setAiState({
          status: locked ? "pro" : error.status === 429 ? "quota" : "failed",
        });
        setMessage(
          locked
            ? "Yapay zekâ tarama hakkın doldu."
            : error.status === 429
              ? "AI kullanım sınırı doldu."
              : "AI taraması tamamlanamadı.",
        );
      }
    }
    // The number of scans left has changed.
    if (!signal.aborted) refresh();
  }
  async function run(onlyGemini = false) {
    if (lock.current || (onlyGemini && (!consent || attempted.current))) return;
    lock.current = true;
    onBusy(true);
    const controller = new AbortController();
    current.current = controller;
    const diagnostic = onlyGemini ? null : startOcrDiagnostic("label");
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
          for (const pass of ["label", "full", "deep"]) {
            if (ocr.signal.aborted) return [];
            setStage("ocr");
            setMessage("Yazı okunuyor…");
            const text =
              pass === "deep"
                ? await reader.deep(image)
                : await reader.read(image, pass === "full");
            diagnostic.read(text);
            if (text.codes[0]) setReadCode((old) => old || text.codes[0]);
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
        setScanned(!catalogFailed);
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
          : aiState.status === "pro"
            ? "AI taraması · Hakkın doldu"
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
  const finished = stage === "done" || manual;
  const startManual = () => {
    setManual(true);
    setMatches([]);
    setSource("manual");
    setMessage("Model adı veya ürün kodunu yaz.");
  };
  // Reading the same photo again finds the same, so with permission AI takes the second look.
  const aiNext = scanned && consent && !usedGemini && canUseAi(membership);
  const again = () => {
    setManual(false);
    setMatches([]);
    run(aiNext);
  };
  const outcome = noMatch({ message, aiState, seen });
  const identified = !hasResults && !manual && outcome.title === IDENTIFIED;
  const report = (look) => (
    <MissingVehicle
      images={[image]}
      packaging="Carded"
      query={manual ? query : ""}
      code={readCode}
      ai={seen}
      look={look}
    />
  );
  return (
    <section
      className="panel carded-scan"
      aria-label="Kartonet yazısını oku"
      ref={panel}
    >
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
        // Before the scan there is nothing to report yet.
        (working || manual) && (
          <ScanMethod {...method} working={working} />
        )
      )}
      {!hasResults && (
        <>
          {stage === "done" && !manual && aiState?.status === "pro" && (
            <NotRead />
          )}
          {stage === "done" && !manual && aiState?.status !== "pro" && (
            <ScanOutcome {...outcome} note={method.title}>
              {identified && report("now")}
            </ScanOutcome>
          )}
          {message && (manual || stage !== "done") && (
            <p role="status" aria-live="polite">
              {message}
            </p>
          )}
          {!manual && !usedGemini && (
            <AiConsent value={consent} onChange={setConsent} disabled={working}>
              Eşleşme bulunamazsa fotoğrafımın Google Gemini ile analiz
              edilmesine izin veriyorum.
            </AiConsent>
          )}
          {!manual && stage !== "done" && (
            <button
              className="primary scan-analyze"
              onClick={() => run()}
              disabled={working}
            >
              <ScanSearch size={26} aria-hidden="true" />
              {working ? "Analiz sürüyor…" : "Analizi Başlat"}
            </button>
          )}
          {session.mock && (
            <p className="warning">
              Demo modu: Görseller gerçek yapay zekâ ile analiz edilmez.
            </p>
          )}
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
        </>
      )}
      {!hasResults && <AiRights />}
      {!working && (
        <ScanOptions
          title={
            finished
              ? hasResults
                ? "Aradığın araç bunlar değil mi?"
                : "Nasıl devam edelim?"
              : "Başka bir yol seç"
          }
          text={finished && "Sonuç istediğin gibi değilse biriyle devam et."}
        >
          {!manual && (
            <ScanOption
              icon={Search}
              title="Elle ara"
              hint="Model adı veya kodla bul"
              onClick={startManual}
            />
          )}
          {finished && (
            <ScanOption
              icon={RotateCcw}
              title="Yeniden tara"
              hint={
                aiNext
                  ? paysWithPoint(membership)
                    ? "Bu kez yapay zekâ incelesin (1 Hot Point)"
                    : "Bu kez yapay zekâ incelesin"
                  : "Aynı fotoğrafı bir kez daha oku"
              }
              onClick={again}
            />
          )}
          <ScanOption
            icon={ImagePlus}
            title="Fotoğrafı değiştir"
            hint="Daha net bir fotoğraf seç"
            onClick={replace}
          />
          {stage === "done" && !identified && (!manual || query.trim() || seen) && (
            report("tile")
          )}
          <ScanOption
            icon={SkipForward}
            title="Atla"
            hint="Taramayı bırak, kataloğa git"
            onClick={() => go("catalog")}
          />
        </ScanOptions>
      )}
      {matches.length > 0 && !manual && <AdSlot placement="scan" />}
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
