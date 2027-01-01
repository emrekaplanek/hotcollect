import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { ImagePlus, Library, RotateCcw, ScanLine, Search, SkipForward, Sparkles } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { ApiError, query, request, type Row as Data } from "@/lib/api";
import { AdSlot } from "@/lib/ads";
import { scanCard } from "@/lib/card-scan";
import { payload, type Photo } from "@/lib/photo";
import { useApp, useColors } from "@/lib/state";
import { details, variantDetails } from "@/lib/tools";
import { InstanceForm, PhotoContribution } from "@/ui/forms";
import { Badge, Button, Grid, Panel, Row, SearchBox, Sheet, T } from "@/ui/kit";
import { VehicleCard } from "@/ui/vehicle";
import { MissingVehicle } from "./missing";
import { AiRights, NotRead } from "./pro-offer";
import { AiConsent, canUseAi, IDENTIFIED, paysWithPoint, ScanOption, ScanOptions, ScanOutcome, StartButton } from "./scan-options";

/** iOS cannot open a modal while another one is still closing. */
export const MODAL_GAP = 450;
export const later = (fn: () => void) => void setTimeout(fn, MODAL_GAP);

export function ScanMethod({ method, title, detail, working }: { method: "ocr" | "catalog" | "ai"; title: string; detail?: string; working?: boolean }) {
  useHCTranslation(["common","cardedscan"]);

  const c = useColors();
  const Icon = method === "ai" ? Sparkles : method === "catalog" ? Library : ScanLine;
  return (
    <Row gap={12} style={{ alignItems: "center" }}>
      <Icon size={22} color={c.accentText} />
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite"><T kind="h3">{title}</T>{detail ? <T kind="small">{detail}</T> : null}</View>
      {working ? <><Badge text={_t("m_aaf957d0")} /><ActivityIndicator color={c.accent} /></> : null}
    </Row>
  );
}
async function hasCatalogPhoto(detail: Data) {
  if (detail.photo_id) return true;
  try {
    const found = await request<Data>("/local-images/lookup", [detail.variant_id]);
    return /^[a-f0-9]{64}$/.test(found?.[detail.variant_id] || "");
  } catch {
    return false;
  }
}
type Stage = "idle" | "ocr" | "catalog" | "gemini" | "done";
type Ai = { status: "running" | "mock" | "complete" | "quota" | "failed" | "pro"; cached?: boolean } | null;
const reasons = { catalog: "Kataloğa ulaşılamadı.", ocr: "Görsel tarama tamamlanamadı.", nomatch: "Katalogda eşleşme bulunamadı.", notext: "Kartonet yazısı okunamadı.", "": "" };

/** What to tell when the scan ended without a car. */
function noMatch(message: string, ai: Ai, seen: Data | null, hint?: string): { title: string; text?: string; problem?: boolean } {
  const title = _ui(message).replace(/\.$/, "");
  if (ai?.status === "complete") return seen?.modelName
    ? { title: IDENTIFIED, text: _t("m_cae38f20", {p0: seen.modelName}) }
    : { title, text: _t("m_1083203a") };
  if (ai?.status === "failed") return { title, text: _t("m_d55890f4"), problem: true };
  return { title, text: hint, problem: !["Katalogda eşleşme bulunamadı.","Kartonet yazısı okunamadı."].some(s=>_ui(s).replace(/\.$/,"")===title) };
}

/** Mount it with a key per photo: a new photo starts from zero, including its single Gemini attempt. */
export function CardedScan({ image, consent, setConsent, onBusy, replace, finished, leave, show }: { show?: (y: number) => void; finished?: () => void; leave?: () => void; image: Photo; consent: boolean; setConsent: (v: boolean) => void; onBusy: (v: boolean) => void; replace: () => void }) {
  useHCTranslation(["common","cardedscan"]);

  const { act, busy, chooseList, session, membership, refresh } = useApp();
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("idle");
  const [message, setMessage] = useState("");
  const [matches, setMatches] = useState<Data[]>([]);
  const [usedGemini, setUsedGemini] = useState(false);
  const [source, setSource] = useState<"ocr" | "manual" | "gemini">("ocr");
  const [ai, setAi] = useState<Ai>(null);
  // What a missing-car report starts with: the code read on the device and what AI saw.
  const [readCode, setReadCode] = useState("");
  const [seen, setSeen] = useState<Data | null>(null);
  // The device has read this photo, so another try may go straight to AI.
  const [scanned, setScanned] = useState(false);
  const [manual, setManual] = useState(false);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Data | null>(null);
  const [add, setAdd] = useState<Data | null>(null);
  const [share, setShare] = useState<Data | null>(null);
  const lock = useRef(false);
  const attempted = useRef(false);
  const current = useRef<AbortController | null>(null);
  const working = stage === "ocr" || stage === "catalog" || stage === "gemini";
  useEffect(() => () => {
    current.current?.abort();
    onBusy(false);
  }, []);
  useEffect(() => {
    if (!manual) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (!q.trim()) return setMatches([]);
      setMessage(_t("m_49547108"));
      try {
        const data = await request<Data>("/catalog?" + query({ q: q.trim(), pageSize: 5 }), undefined, undefined, controller.signal);
        if (controller.signal.aborted) return;
        setMatches(data.items.slice(0, 5));
        setMessage(data.items.length ? _t("m_4c4b2dcf") : _t("m_c4188487"));
      } catch {
        if (!controller.signal.aborted) setMessage(_t("m_ed43cb82"));
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, manual]);

  const gemini = async (signal: AbortSignal) => {
    if (attempted.current) return;
    // Comes before the permission: without scans left, giving it would change nothing.
    if (!canUseAi(membership)) return setAi({ status: "pro" });
    if (!consent) return;
    // Set before the request: a failure or an empty result must never cause a second one.
    attempted.current = true;
    setUsedGemini(true);
    setSource("gemini");
    setAi({ status: "running" });
    setStage("gemini");
    setMessage(_t("m_bdacb03d"));
    try {
      const data = await request<Data>("/recognitions", { scanType: "Carded", images: [payload(image)], aiConsent: true, useHotPoint: paysWithPoint(membership) }, undefined, signal);
      if (signal.aborted) return;
      if (typeof data.result?.ai?.isMock !== "boolean") throw new Error(_t("m_d7104b10"));
      const mock = data.result.ai.isMock;
      if (!mock) setSeen(data.result.ai.features ?? null);
      const found = (mock ? [] : data.result.matches).slice(0, 5).map((m: Data) => ({ variant_id: m.variantId, photo_id: m.photoId, catalog: m.catalog }));
      setAi({ status: mock ? "mock" : "complete", cached: data.cached === true });
      setMatches(found);
      setMessage(mock ? (data.cached ? _t("m_0f0c6cbe") : _t("m_7a035445")) : found.length ? _t("m_b600cf1b") : _t("m_7201f42d"));
    } catch (e) {
      if (signal.aborted) return;
      const locked = e instanceof ApiError && e.code === "pro_required";
      const quota = e instanceof ApiError && e.status === 429;
      setAi({ status: locked ? "pro" : quota ? "quota" : "failed" });
      setMessage(locked ? _t("m_820e25ff") : quota ? _t("m_66266bae") : _t("m_b165f3a0"));
    }
    // The number of scans left has changed.
    refresh();
  };
  const run = async (onlyGemini = false) => {
    if (lock.current || (onlyGemini && (!consent || attempted.current))) return;
    lock.current = true;
    onBusy(true);
    const controller = (current.current = new AbortController());
    try {
      if (!onlyGemini) {
        setManual(false);
        setMatches([]);
        setSource("ocr");
        const { found, reason, code } = await scanCard(image, controller.signal, (s) => {
          if (controller.signal.aborted) return;
          setStage(s);
          setMessage(s === "ocr" ? _t("m_2a8443ef") : _t("m_f5c9acf7"));
        });
        if (controller.signal.aborted) return;
        setReadCode(code ?? "");
        setScanned(reason !== "catalog");
        if (found.length) {
          setMatches(found);
          return setMessage(_t("m_b600cf1b"));
        }
        setMessage(attempted.current ? _t("m_c1fa823a") : reasons[reason]);
        if (reason === "catalog") return;
      }
      await gemini(controller.signal);
    } finally {
      lock.current = false;
      if (!controller.signal.aborted) {
        setStage("done");
        finished?.();
        onBusy(false);
      }
    }
  };
  const aiTitle = ai?.status === "mock" ? _t("m_72d8a8de") : ai?.status === "pro" ? _t("m_18aad5d6") : ai?.status === "quota" ? _t("m_85642be7") : ai?.status === "failed" ? _t("m_a88d2273") : ai?.cached ? _t("m_8f523008") : _t("m_70ec27e8");
  const method = manual ? { method: "catalog", title: _t("m_678894ff") } as const
    : stage === "gemini" ? { method: "ai", title: _t("m_6ad50d2b") } as const
    : source === "gemini" && ai ? { method: "ai", title: aiTitle } as const
    : stage === "catalog" ? { method: "catalog", title: _t("m_ec9175ab") } as const
    : { method: "ocr", title: stage !== "done" ? _t("m_7a7cc152") : matches.length ? _t("m_e2dcccda") : _t("m_a687a1c2") } as const;
  const byHand = () => (setManual(true), setMatches([]), setSource("manual"), setMessage(_t("m_e255d225")));
  // Reading the same photo again finds the same, so with permission AI takes the second look.
  const aiNext = scanned && consent && !usedGemini && canUseAi(membership);
  const again = () => (setManual(false), setMatches([]), void run(aiNext));
  const over = stage === "done" || manual;
  const askConsent = scanned && !consent && !usedGemini && canUseAi(membership);
  const outcome = noMatch(message, ai, seen, askConsent ? _t("scan.aiNeedsConsentCard") : undefined);
  const identified = !matches.length && !manual && outcome.title === IDENTIFIED;
  const report = (look: "tile" | "now") => <MissingVehicle look={look} images={[image]} packaging="Carded" typed={manual ? q : ""} code={readCode} ai={seen} />;
  const skip = () => router.navigate("/catalog");
  const collection = () => (router.navigate("/collection" as Href), later(() => leave?.()));
  const saved = async (item: Data) => {
    setAdd(null);
    try {
      const detail = await request<Data>("/catalog/" + item.variant_id);
      // A photo is asked for only when the vehicle has none yet.
      if (detail.variant_id && !detail.contribution_reserved && !(await hasCatalogPhoto(detail))) return later(() => setShare(detail));
    } catch {
      // The optional contribution must not turn a saved vehicle into an error.
    }
    collection();
  };
  // The outcome appears below the photo, so it is brought into view.
  const top = useRef(0);
  useEffect(() => {
    if (stage === "done") show?.(top.current - 8);
  }, [stage]);
  return (
    <View onLayout={(e) => void (top.current = e.nativeEvent.layout.y)}><Panel>
      {/* Before the scan there is nothing to report yet. */}
      {working || manual || matches.length ? <ScanMethod {...method} working={working} /> : null}
      {message && (working || manual || matches.length) ? <T accessibilityLiveRegion="polite">{_ui(message)}</T> : null}
      {!matches.length ? (
        <>
          {stage === "done" && !manual ? (ai?.status === "pro" ? <NotRead /> : <ScanOutcome {...outcome} note={method.title}>{identified ? report("now") : null}</ScanOutcome>) : null}
          {!manual && !usedGemini ? <AiConsent text={_t("m_4d910489")} value={consent} disabled={working} onChange={setConsent} /> : null}
          {!manual && stage !== "done" ? <StartButton working={working} onPress={() => void run()} /> : null}
          <AiRights />
          {session?.mock ? <T kind="small">{_t("m_ae042b53")}</T> : null}
        </>
      ) : null}
      {manual ? <SearchBox label={_t("m_71026688")} placeholder={_t("m_6a8a7b29")} value={q} onChange={(v) => setQ(v.slice(0, 160))} /> : null}
      {matches.length ? (
        <Grid items={matches} id={(i) => i.variant_id} render={(i) => (
          <VehicleCard item={i} onOpen={() => setSelected(i)} extra={<><T kind="small">{details(i.catalog.wheel_types, i.catalog.sku)}</T><Button compact kind="primary" title={_t("m_f45a2573")} label={_t("m_4f4e5bbf", {p0: i.catalog.title})} onPress={() => setSelected(i)} /></>} />
        )} />
      ) : null}
      {/* Without the permission a second look by AI would be impossible here. */}
      {matches.length && over && !manual && !usedGemini && canUseAi(membership) ? <AiConsent text={_t("m_4d910489")} value={consent} disabled={working} onChange={setConsent} /> : null}
      {matches.length && !manual ? <AdSlot placement="scan" /> : null}
      {working ? null : (
        <ScanOptions title={!over ? _t("m_930c86e1") : matches.length ? _t("m_225ec377") : _t("m_662293b2")} text={over ? _t("m_65efddd3") : undefined}>
          {manual ? null : <ScanOption icon={Search} title={_t("m_389e9801")} hint={_t("m_3570a6e7")} onPress={byHand} />}
          {over ? <ScanOption icon={RotateCcw} title={_t("m_e8ef5e69")} hint={!aiNext ? _t("m_60620cbf") : paysWithPoint(membership) ? _t("m_1da77d95") : _t("m_d5c37f40")} onPress={again} /> : null}
          <ScanOption icon={ImagePlus} title={_t("m_a14703f7")} hint={_t("m_1312db94")} onPress={replace} />
          {over && !identified && (!manual || q.trim() || seen) ? report("tile") : null}
          <ScanOption icon={SkipForward} title={_t("m_8f99ec17")} hint={_t("m_d1c84c60")} onPress={skip} />
        </ScanOptions>
      )}
      {selected ? (
        <Sheet title={_t("m_0ba61438")} close={() => setSelected(null)}>
          <T kind="h3">{selected.catalog.title}</T>
          <T kind="muted">{details(selected.catalog.release_year, selected.catalog.series_name, selected.catalog.body_color, selected.catalog.wheel_types, selected.catalog.sku)}</T>
          <Button kind="primary" title={_t("m_e3300f5d")} disabled={busy} onPress={() => (setSelected(null), later(() => setAdd(selected)))} />
          <Button title={_t("m_b530f451")} disabled={busy} onPress={() => (setSelected(null), later(() => chooseList(selected)))} />
          <Button title={_t("m_6a532143")} onPress={() => (setSelected(null), router.push(`/vehicle/${selected.variant_id}`))} />
        </Sheet>
      ) : null}
      {add ? <AddScanned item={add} close={() => setAdd(null)} saved={() => void saved(add)} /> : null}
      {share ? <PhotoContribution variantId={share.variant_id} catalog={share.catalog} initialImage={image} close={() => (setShare(null), collection())} /> : null}
    </Panel></View>
  );
}
/** `addCopy: false` lets the backend refuse a second copy that was not asked for. */
export function AddScanned({ item, close, saved }: { item: Data; close: () => void; saved: () => void }) {
  useHCTranslation(["common","cardedscan"]);

  const { act, busy } = useApp();
  return (
    <Sheet title={_t("m_206780ab")} close={close}>
      <T>{details(item.catalog.title, variantDetails(item.catalog))}</T>
      <InstanceForm busy={busy} submit={async (instance) => (await act(() => request("/collection", { variantId: item.variant_id, instance, addCopy: false }), _t("m_0fc0b6e6"))) && saved()} />
    </Sheet>
  );
}
