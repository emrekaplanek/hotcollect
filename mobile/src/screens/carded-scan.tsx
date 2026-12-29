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
  const c = useColors();
  const Icon = method === "ai" ? Sparkles : method === "catalog" ? Library : ScanLine;
  return (
    <Row gap={12} style={{ alignItems: "center" }}>
      <Icon size={22} color={c.accentText} />
      <View style={{ flex: 1 }} accessibilityLiveRegion="polite"><T kind="h3">{title}</T>{detail ? <T kind="small">{detail}</T> : null}</View>
      {working ? <><Badge text="İşleniyor" /><ActivityIndicator color={c.accent} /></> : null}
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
function noMatch(message: string, ai: Ai, seen: Data | null): { title: string; text?: string; problem?: boolean } {
  const title = message.replace(/\.$/, "");
  if (ai?.status === "complete") return seen?.modelName
    ? { title: IDENTIFIED, text: `Yapay zekâya göre bu araç: ${seen.modelName}. Bildir, inceleyip ekleyelim.` }
    : { title, text: "Yazı okuma ve yapay zekâ ile aradık, katalogda bulamadık." };
  if (ai?.status === "failed") return { title, text: "Sorun geçici olabilir. Bu tarama hakkından düşmedi.", problem: true };
  return { title, problem: !/eşleşme|okunamadı/i.test(title) };
}

/** Mount it with a key per photo: a new photo starts from zero, including its single Gemini attempt. */
export function CardedScan({ image, consent, setConsent, onBusy, replace, finished, leave, show }: { show?: (y: number) => void; finished?: () => void; leave?: () => void; image: Photo; consent: boolean; setConsent: (v: boolean) => void; onBusy: (v: boolean) => void; replace: () => void }) {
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
      setMessage("Katalogda aranıyor…");
      try {
        const data = await request<Data>("/catalog?" + query({ q: q.trim(), pageSize: 5 }), undefined, undefined, controller.signal);
        if (controller.signal.aborted) return;
        setMatches(data.items.slice(0, 5));
        setMessage(data.items.length ? "Katalogdan doğru aracı seç." : "Sonuç bulunamadı.");
      } catch {
        if (!controller.signal.aborted) setMessage("Arama tamamlanamadı.");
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
    setMessage("AI yanıtı bekleniyor…");
    try {
      const data = await request<Data>("/recognitions", { scanType: "Carded", images: [payload(image)], aiConsent: true, useHotPoint: paysWithPoint(membership) }, undefined, signal);
      if (signal.aborted) return;
      if (typeof data.result?.ai?.isMock !== "boolean") throw new Error("Geçersiz analiz yanıtı.");
      const mock = data.result.ai.isMock;
      if (!mock) setSeen(data.result.ai.features ?? null);
      const found = (mock ? [] : data.result.matches).slice(0, 5).map((m: Data) => ({ variant_id: m.variantId, photo_id: m.photoId, catalog: m.catalog }));
      setAi({ status: mock ? "mock" : "complete", cached: data.cached === true });
      setMatches(found);
      setMessage(mock ? (data.cached ? "Önceki demo sonucu kullanıldı." : "AI analizi yapılmadı.") : found.length ? "Doğru aracı seç." : "Eşleşme bulunamadı.");
    } catch (e) {
      if (signal.aborted) return;
      const locked = e instanceof ApiError && e.code === "pro_required";
      const quota = e instanceof ApiError && e.status === 429;
      setAi({ status: locked ? "pro" : quota ? "quota" : "failed" });
      setMessage(locked ? "Yapay zekâ tarama hakkın doldu." : quota ? "AI kullanım sınırı doldu." : "AI taraması tamamlanamadı.");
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
          setMessage(s === "ocr" ? "Kartonet yazıları cihazında okunuyor…" : "Katalog aranıyor…");
        });
        if (controller.signal.aborted) return;
        setReadCode(code ?? "");
        setScanned(reason !== "catalog");
        if (found.length) {
          setMatches(found);
          return setMessage("Doğru aracı seç.");
        }
        setMessage(attempted.current ? "Bu fotoğrafta AI zaten denendi." : reasons[reason]);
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
  const aiTitle = ai?.status === "mock" ? "AI yapılmadı · Demo sonucu" : ai?.status === "pro" ? "AI taraması · Hakkın doldu" : ai?.status === "quota" ? "AI taraması · Kullanım sınırı" : ai?.status === "failed" ? "AI taraması · Tamamlanamadı" : ai?.cached ? "AI taraması · Önceki sonuç" : "AI taraması · Tamamlandı";
  const method = manual ? { method: "catalog", title: "Elle arama" } as const
    : stage === "gemini" ? { method: "ai", title: "AI taraması · Gemini" } as const
    : source === "gemini" && ai ? { method: "ai", title: aiTitle } as const
    : stage === "catalog" ? { method: "catalog", title: "Katalog aranıyor" } as const
    : { method: "ocr", title: stage !== "done" ? "Görsel tarama" : matches.length ? "Görsel tarama · Eşleşme bulundu" : "Görsel tarama · Sonuç yok" } as const;
  const byHand = () => (setManual(true), setMatches([]), setSource("manual"), setMessage("Model adı veya ürün kodunu yaz."));
  // Reading the same photo again finds the same, so with permission AI takes the second look.
  const aiNext = scanned && consent && !usedGemini && canUseAi(membership);
  const again = () => (setManual(false), setMatches([]), void run(aiNext));
  const over = stage === "done" || manual;
  const outcome = noMatch(message, ai, seen);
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
      {message && (working || manual || matches.length) ? <T accessibilityLiveRegion="polite">{message}</T> : null}
      {!matches.length ? (
        <>
          {stage === "done" && !manual ? (ai?.status === "pro" ? <NotRead /> : <ScanOutcome {...outcome} note={method.title}>{identified ? report("now") : null}</ScanOutcome>) : null}
          {!manual && !usedGemini ? <AiConsent text="Eşleşme bulunamazsa fotoğrafımın Google Gemini ile analiz edilmesine izin veriyorum." value={consent} disabled={working} onChange={setConsent} /> : null}
          {!manual && stage !== "done" ? <StartButton working={working} onPress={() => void run()} /> : null}
          <AiRights />
          {session?.mock ? <T kind="small">Demo modu: Görseller gerçek yapay zekâ ile analiz edilmez.</T> : null}
        </>
      ) : null}
      {manual ? <SearchBox label="Model adı veya ürün kodu" placeholder="Örn. CFH97 veya COPO Camaro" value={q} onChange={(v) => setQ(v.slice(0, 160))} /> : null}
      {matches.length ? (
        <Grid items={matches} id={(i) => i.variant_id} render={(i) => (
          <VehicleCard item={i} onOpen={() => setSelected(i)} extra={<><T kind="small">{details(i.catalog.wheel_types, i.catalog.sku)}</T><Button compact kind="primary" title="Bu araç" label={`${i.catalog.title}, bu araç`} onPress={() => setSelected(i)} /></>} />
        )} />
      ) : null}
      {matches.length && !manual ? <AdSlot placement="scan" /> : null}
      {working ? null : (
        <ScanOptions title={!over ? "Başka bir yol seç" : matches.length ? "Aradığın araç bunlar değil mi?" : "Nasıl devam edelim?"} text={over ? "Sonuç istediğin gibi değilse biriyle devam et." : undefined}>
          {manual ? null : <ScanOption icon={Search} title="Elle ara" hint="Model adı veya kodla bul" onPress={byHand} />}
          {over ? <ScanOption icon={RotateCcw} title="Yeniden tara" hint={!aiNext ? "Aynı fotoğrafı bir kez daha oku" : paysWithPoint(membership) ? "Bu kez yapay zekâ incelesin (1 Hot Point)" : "Bu kez yapay zekâ incelesin"} onPress={again} /> : null}
          <ScanOption icon={ImagePlus} title="Fotoğrafı değiştir" hint="Daha net bir fotoğraf seç" onPress={replace} />
          {over && !identified && (!manual || q.trim() || seen) ? report("tile") : null}
          <ScanOption icon={SkipForward} title="Atla" hint="Taramayı bırak, kataloğa git" onPress={skip} />
        </ScanOptions>
      )}
      {selected ? (
        <Sheet title="Seçtiğin araç" close={() => setSelected(null)}>
          <T kind="h3">{selected.catalog.title}</T>
          <T kind="muted">{details(selected.catalog.release_year, selected.catalog.series_name, selected.catalog.body_color, selected.catalog.wheel_types, selected.catalog.sku)}</T>
          <Button kind="primary" title="Koleksiyonuma Ekle" disabled={busy} onPress={() => (setSelected(null), later(() => setAdd(selected)))} />
          <Button title="Listeme Ekle" disabled={busy} onPress={() => (setSelected(null), later(() => chooseList(selected)))} />
          <Button title="Araç detayları" onPress={() => (setSelected(null), router.push(`/vehicle/${selected.variant_id}`))} />
        </Sheet>
      ) : null}
      {add ? <AddScanned item={add} close={() => setAdd(null)} saved={() => void saved(add)} /> : null}
      {share ? <PhotoContribution variantId={share.variant_id} catalog={share.catalog} initialImage={image} close={() => (setShare(null), collection())} /> : null}
    </Panel></View>
  );
}
/** `addCopy: false` lets the backend refuse a second copy that was not asked for. */
export function AddScanned({ item, close, saved }: { item: Data; close: () => void; saved: () => void }) {
  const { act, busy } = useApp();
  return (
    <Sheet title="Seçtiğim Çeşidi Koleksiyona Ekle" close={close}>
      <T>{details(item.catalog.title, variantDetails(item.catalog))}</T>
      <InstanceForm busy={busy} submit={async (instance) => (await act(() => request("/collection", { variantId: item.variant_id, instance, addCopy: false }), "Seçtiğin araç eklendi.")) && saved()} />
    </Sheet>
  );
}
