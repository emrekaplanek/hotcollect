import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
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
function noMatch({ message, aiState, seen, hint }) {
  const title = _ui(message).replace(/\.$/, "");
  if (aiState?.status === "complete")
    return {
      title: seen?.modelName ? IDENTIFIED : title,
      text: seen?.modelName
        ? _t("m_cae38f20", {p0: seen.modelName})
        : _t("m_1083203a"),
    };
  if (aiState?.status === "failed")
    return {
      title,
      text: _t("m_d55890f4"),
      problem: true,
    };
  return { title, text: hint, problem: !["Katalogda eşleşme bulunamadı.","Kartonet yazısı okunamadı."].some(s=>_ui(s).replace(/\.$/,"")===title) };
}

export default function CardedScan({ image, onBusy, replace }) {
  useHCTranslation(["common","cardedscan"]);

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
      setMessage(_t("m_49547108"));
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
            ? _t("m_4c4b2dcf")
            : _t("m_c4188487"),
        );
      } catch {
        if (!controller.signal.aborted) setMessage(_t("m_ed43cb82"));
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
      setMessage(_t("m_f5c9acf7"));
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
    setMessage(_t("m_bdacb03d"));
    try {
      const data = await request(
        "/recognitions",
        { scanType: "Carded", images: [image], aiConsent: true, useHotPoint: paysWithPoint(membership) },
        undefined,
        signal,
      );
      if (signal.aborted) return;
      if (typeof data.result.ai?.isMock !== "boolean")
        throw new Error(_t("m_d7104b10"));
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
            ? _t("m_0f0c6cbe")
            : _t("m_7a035445")
          : candidates.length
            ? _t("m_b600cf1b")
            : _t("m_7201f42d"),
      );
    } catch (error) {
      if (!signal.aborted) {
        const locked = error.code === "pro_required";
        setAiState({
          status: locked ? "pro" : error.status === 429 ? "quota" : "failed",
        });
        setMessage(
          locked
            ? _t("m_820e25ff")
            : error.status === 429
              ? _t("m_66266bae")
              : _t("m_b165f3a0"),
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
        setMessage(_t("m_22f3fad3"));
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
            setMessage(_t("m_66df4902"));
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
                reject(new Error(_t("m_943303bd")));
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
          setMessage(_t("m_b600cf1b"));
          return;
        }
        setMessage(
          attempted.current
            ? _t("m_c1fa823a")
            : catalogFailed
              ? _t("m_69d0819d")
              : ocrFailed
                ? _t("m_0dd94519")
                : hasText
                  ? _t("m_0f84ffed")
                  : _t("m_46bc23bb"),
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
  let method = { method: "ocr", title: _t("m_7a7cc152") };
  if (manual) method = { method: "catalog", title: _t("m_678894ff") };
  else if (stage === "gemini")
    method = { method: "ai", title: _t("m_6ad50d2b") };
  else if (source === "gemini" && aiState)
    method = {
      method: "ai",
      title:
        aiState.status === "mock"
          ? _t("m_72d8a8de")
          : aiState.status === "pro"
            ? _t("m_18aad5d6")
            : aiState.status === "quota"
              ? _t("m_85642be7")
              : aiState.status === "failed"
                ? _t("m_a88d2273")
                : aiState.cached
                  ? _t("m_8f523008")
                  : _t("m_70ec27e8"),
    };
  else if (stage === "catalog")
    method = { method: "catalog", title: _t("m_ec9175ab") };
  else if (stage === "done")
    method = {
      method: "ocr",
      title: matches.length
        ? _t("m_e2dcccda")
        : _t("m_a687a1c2"),
    };
  const hasResults = matches.length > 0;
  const finished = stage === "done" || manual;
  const startManual = () => {
    setManual(true);
    setMatches([]);
    setSource("manual");
    setMessage(_t("m_e255d225"));
  };
  // Reading the same photo again finds the same, so with permission AI takes the second look.
  const aiNext = scanned && consent && !usedGemini && canUseAi(membership);
  const again = () => {
    setManual(false);
    setMatches([]);
    run(aiNext);
  };
  const askConsent = scanned && !consent && !usedGemini && canUseAi(membership);
  const outcome = noMatch({ message, aiState, seen, hint: askConsent ? _t("scan.aiNeedsConsentCard") : undefined });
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
      aria-label={_t("m_3f5da3c6")}
      ref={panel}
    >
      {hasResults ? (
        <header className="carded-result-heading" aria-live="polite">
          <h2>{_t("m_9e4a86e9")}</h2>
          <ScanMethod
            {...method}
            title={
              source === "gemini"
                ? aiState?.cached
                  ? _t("m_2309aa46")
                  : _t("m_ea2beee9")
                : manual
                  ? _t("m_678894ff")
                  : _t("m_7a7cc152")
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
              {_ui(message)}
            </p>
          )}
          {!manual && !usedGemini && (
            <AiConsent value={consent} onChange={setConsent} disabled={working}>{_t("m_4d910489")}</AiConsent>
          )}
          {!manual && stage !== "done" && (
            <button
              className="primary scan-analyze"
              onClick={() => run()}
              disabled={working}
            >
              <ScanSearch size={26} aria-hidden="true" />
              {working ? _t("m_d0537215") : _t("m_9f7f89aa")}
            </button>
          )}
          {session.mock && (
            <p className="warning">{_t("m_ae042b53")}</p>
          )}
        </>
      )}
      {manual && (
        <label>{_t("m_71026688")}<input
            type="search"
            maxLength={160}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={_t("m_6a8a7b29")}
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
                    >{_t("m_f45a2573")}</button>
                  </>
                }
              />
            ))}
          </div>
        </>
      )}
      {/* Without the permission a second look by AI would be impossible here. */}
      {hasResults && finished && !manual && !usedGemini && canUseAi(membership) && (
        <AiConsent value={consent} onChange={setConsent} disabled={working}>{_t("m_4d910489")}</AiConsent>
      )}
      {!hasResults && <AiRights />}
      {!working && (
        <ScanOptions
          title={
            finished
              ? hasResults
                ? _t("m_225ec377")
                : _t("m_662293b2")
              : _t("m_930c86e1")
          }
          text={finished && _t("m_65efddd3")}
        >
          {!manual && (
            <ScanOption
              icon={Search}
              title={_t("m_389e9801")}
              hint={_t("m_3570a6e7")}
              onClick={startManual}
            />
          )}
          {finished && (
            <ScanOption
              icon={RotateCcw}
              title={_t("m_e8ef5e69")}
              hint={
                aiNext
                  ? paysWithPoint(membership)
                    ? _t("m_1da77d95")
                    : _t("m_d5c37f40")
                  : _t("m_60620cbf")
              }
              onClick={again}
            />
          )}
          <ScanOption
            icon={ImagePlus}
            title={_t("m_a14703f7")}
            hint={_t("m_1312db94")}
            onClick={replace}
          />
          {stage === "done" && !identified && (!manual || query.trim() || seen) && (
            report("tile")
          )}
          <ScanOption
            icon={SkipForward}
            title={_t("m_8f99ec17")}
            hint={_t("m_d1c84c60")}
            onClick={() => go("catalog")}
          />
        </ScanOptions>
      )}
      {matches.length > 0 && !manual && <AdSlot placement="scan" />}
      {selected && (
        <Modal title={_t("m_0ba61438")} close={() => setSelected(null)}>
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
            >{_t("m_e3300f5d")}</button>
            <button
              disabled={busy}
              onClick={() => {
                chooseList(selected);
                setSelected(null);
              }}
            >{_t("m_b530f451")}</button>
            <button
              onClick={() => {
                open(selected);
                setSelected(null);
              }}
            >{_t("m_6a532143")}</button>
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
          title={_t("m_206780ab")}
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
                  _t("m_0fc0b6e6"),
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
                go(_t("m_7fad8491"));
              }
            }}
          />
        </Modal>
      )}
    </section>
  );
}
