import { ui as _ui, t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { Camera, CircleHelp, Crop, Image as ImageIcon, RotateCcw, Trash2 } from "lucide-react-native";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Image, ScrollView, View } from "react-native";
import { AdSlot, useScanAd } from "@/lib/ads";
import { PRO_AND_ADS_HIDDEN } from "@/lib/config";
import { ApiError, request, type Row as Data } from "@/lib/api";
import { brightness, scanLoose } from "@/lib/card-scan";
import {catalogRoute} from "@/lib/links";
import {LoosePhotoSlots} from "@/screens/loose-photo-slots";
import { payload, type Photo, photoUri, pickPhoto, qualityText } from "@/lib/photo";
import { useApp, useColors } from "@/lib/state";
import { readJson, usePreference, writeJson } from "@/lib/storage";
import { details } from "@/lib/tools";
import { CameraModal } from "@/screens/camera";
import { AddScanned, CardedScan, later, ScanMethod } from "@/screens/carded-scan";
import { MissingVehicle } from "@/screens/missing";
import { AiRights, NotRead } from "@/screens/pro-offer";
import { AiConsent, canUseAi, IDENTIFIED, paysWithPoint, ScanOption, ScanOptions, ScanOutcome, StartButton } from "@/screens/scan-options";
import { Disclosure } from "@/screens/saved-filters";
import { angleLabels, Guide, PhotoEditor, ScanArtwork, type ScanType } from "@/screens/scan-guide";
import { AiFeatures } from "@/screens/verification";
import { Badge, Button, Field, Grid, IconButton, Panel, Row, Screen, T } from "@/ui/kit";
import { radius } from "@/ui/theme";
import { VehicleCard } from "@/ui/vehicle";

const MAX_PHOTOS = 3;
type Shot = Photo & { key: number; slot:string };
type Source = "camera" | "gallery" | "help" | "extra";
const kinds: [ScanType, string, string][] = [
  ["Carded", "Kartonetli Araç Tara", "Kartonet üzerindeki isim, kod ve seri bilgilerini birlikte oku."],
  ["Loose", "Kartonetsiz Araç Tara", "Gövde, renk ve jant detaylarından yola çık."],
];
export default function Scan() {
  useHCTranslation(["common"]);

  const { notify, session, pro } = useApp();
  const router = useRouter();
  const ad = useScanAd();
  const c = useColors();
  const [type, setType] = useState<ScanType | null>(null);
  const [images, setImages] = useState<Shot[]>([]);
  const [guide, setGuide] = useState<Source | null>(null);
  const [camera, setCamera] = useState(false);
  const [angle, setAngle] = useState("Front");
  const [quality, setQuality] = useState("");
  // Require an explicit choice; preserve a member's saved permission.
  const [consent, setConsent] = usePreference("hotcollect-ai-trial-consent", false);
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const targetSlot=useRef<string|null>("Front");
  const carded = type === "Carded";
  const receive = (photo: Photo, t = type) => {
    const slot=targetSlot.current || `Extra-${Date.now()}`;
    const shot = { ...photo, key: Date.now(),slot };
    setImages((old) => (t === "Carded" ? [shot] : [...old.filter(p=>p.slot!==slot), shot].slice(0, MAX_PHOTOS)));
    setQuality("");
    void brightness(photo).then((value) => setQuality(qualityText(photo, value)));
  };
  const gallery = async (t = type) => {
    try {
      const photo = await pickPhoto();
      if (photo) receive(photo, t);
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const select = async (t: ScanType, source: "camera" | "gallery") => {
    setType(t);
    targetSlot.current="Front";setAngle("Front");
    if ((await readJson("hotcollect-guide-" + t, "")) !== "done") setGuide(source);
    else if (source === "camera") setCamera(true);
    else void gallery(t);
  };
  // The home-screen widget opens the camera at once. It is a Pro feature, so others see what Pro offers.
  // A build without Pro has nothing to offer there: the camera opens for everyone and the server still counts AI scans.
  const link = useLocalSearchParams<{ type?: string; k?: string; from?: string }>();
  const opened = useRef("");
  useEffect(() => {
    if (!session || !link.k || opened.current === link.k || (link.type !== "Carded" && link.type !== "Loose")) return;
    opened.current = link.k;
    if (link.from === "widget" && !pro && !PRO_AND_ADS_HIDDEN) return router.push("/pro?from=widget");
    setImages([]);
    setQuality("");
    setCamera(false);
    later(() => void select(link.type as ScanType, "camera"));
  }, [link.k, !session]);
  const scroll = useRef<ScrollView>(null);
  const shown = useRef(false);
  useEffect(() => {
    if (!images.length) shown.current = false;
  }, [images.length]);
  const show = (y: number) => scroll.current?.scrollTo({ y, animated: true });
  const reset = () => (ad.leave(), setType(null), setImages([]), setQuality(""), setAngle("Front"));
  const pickAngle=(slot:string,source:'camera'|'gallery')=>{targetSlot.current=slot;setAngle(slot);if(source==='camera')setCamera(true);else void gallery();};
  const loosePhotos=<LoosePhotoSlots images={images} disabled={working} take={s=>pickAngle(s,'camera')} gallery={s=>pickAngle(s,'gallery')} edit={setEditing} remove={i=>setImages(old=>old.filter((_,n)=>n!==i))}/>;
  return (
    <Screen scrollRef={scroll}>
      <Row><T kind="h1" style={{ flex: 1 }}>{_t("m_9f0fbc9c")}</T>{type ? <Button compact title={_t("m_02613f25")} disabled={working} onPress={reset} /> : null}</Row>
      {!type ? kinds.map(([t, title, text]) => (
        <Panel key={t}>
          <ScanArtwork type={t} />
          <T kind="h2">{_ui(title)}</T>
          <T kind="muted">{_ui(text)}</T>
          <Row>
            <Button kind="primary" icon={Camera} title={_t("m_d114cc60")} label={_t("m_189fc7c4", {p0: _ui(title)})} onPress={() => void select(t, "camera")} style={{ flex: 1 }} />
            <Button icon={ImageIcon} title={_t("m_74c4f5d3")} label={_t("m_e1ce1dc7", {p0: _ui(title)})} onPress={() => void select(t, "gallery")} style={{ flex: 1 }} />
          </Row>
        </Panel>
      )) : (
        <>
          <Row><T kind="h2" style={{ flex: 1 }}>{carded ? _t("m_ba7e207f") : _t("m_b6d7d92e")}</T><Button compact icon={CircleHelp} title={_t("m_c7ed274b")} onPress={() => setGuide("help")} /></Row>
          {images.length ? (
            <>
              {/* The photo goes to the top, so that "Analizi Başlat" below it is on the screen at once. */}
              {carded ? <>
              <View onLayout={(e) => { const y = e.nativeEvent.layout.y; if (!shown.current) { shown.current = true; show(Math.max(0, y - 8)); } }}>
              <Row gap={8} style={{ alignItems: "flex-start" }}>
                {images.map((image, i) => (
                  <View key={image.key} style={{ flex: 1, gap: 4, opacity: working ? 0.7 : 1 }}>
                    <Image accessibilityLabel={_t("m_39da4e65", {p0: i + 1})} source={{ uri: photoUri(image) }} resizeMode="contain" style={{ width: "100%", height: 180, borderRadius: radius.m, backgroundColor: c.photo }} />
                    <Row gap={2}>
                      <T kind="small" style={{ flex: 1 }}>{_t("m_046ccb5b", {p0: i + 1})}</T>
                      <IconButton plain icon={Crop} size={18} disabled={working} label={_t("m_4d399fb9", {p0: i + 1})} onPress={() => setEditing(i)} />
                      <IconButton plain icon={Trash2} size={18} disabled={working} label={_t("m_73dc981a", {p0: i + 1})} onPress={() => setImages((old) => old.filter((_, n) => n !== i))} />
                    </Row>
                  </View>
                ))}
              </Row>
              </View>
              </> : loosePhotos}
              {quality ? <T kind="muted" accessibilityLiveRegion="polite">{_t("m_655e87be", {p0: quality})}</T> : null}
              {carded ? <CardedScan key={images[0].key} image={images[0]} consent={consent} setConsent={setConsent} onBusy={setWorking} finished={() => void ad.finished()} leave={ad.leave} show={show} replace={() => void gallery()} /> : (
                <>
                  <LooseScan key={images.map((i) => i.key).join()} images={images} consent={consent} setConsent={setConsent} onBusy={setWorking} finished={() => void ad.finished()} leave={ad.leave} show={show} askAngle={(a) => {targetSlot.current=["Base","BaseText"].includes(a)?"Base":null;setAngle(a);setGuide("extra");}} />
                </>
              )}
            </>
          ) : !carded ? loosePhotos : (
            <Panel>
              <ScanArtwork type={type} />
              <T kind="h2">{_t("m_4d26d269")}</T>
              <T>{carded ? _t("m_6bf3d841") : _t("m_f4138e90")}</T>
              <Button kind="primary" icon={Camera} title={_t("m_b6a19900")} onPress={() => setCamera(true)} />
              <Button icon={ImageIcon} title={_t("m_74c4f5d3")} onPress={() => void gallery()} />
            </Panel>
          )}
        </>
      )}
      {type && guide ? <Guide type={type} angle={angle} close={() => setGuide(null)} complete={() => {
        const source = guide;
        void writeJson("hotcollect-guide-" + type, "done");
        setGuide(null);
        if (source === "camera" || source === "extra") later(() => setCamera(true));
        if (source === "gallery") later(() => void gallery());
      }} /> : null}
      {type && camera ? <CameraModal type={type} angle={angle} close={() => setCamera(false)} capture={(p) => (setCamera(false), receive(p))} gallery={() => (setCamera(false), later(() => void gallery()))} /> : null}
      {editing !== null && images[editing] ? <PhotoEditor image={images[editing]} close={() => setEditing(null)} save={(p) => (setImages((old) => old.map((x, i) => (i === editing ? { ...x, ...p, key: Date.now() } : x))), setEditing(null))} /> : null}
    </Screen>
  );
}
/** A changed photo set gets a new key, so an old result never stays next to new photos. */
function LooseScan({ images, consent, setConsent, onBusy, finished, leave, show, askAngle }: { finished: () => void; leave: () => void; show: (y: number) => void; images: Shot[]; consent: boolean; setConsent: (v: boolean) => void; onBusy: (v: boolean) => void; askAngle: (angle: string) => void }) {
  useHCTranslation(["common"]);

  const { act, busy, notify, chooseList, session, membership, refresh } = useApp();
  const router=useRouter();
  const [analyzing, setAnalyzing] = useState(false);
  // "ocr" and "ai" while working, then "found", "consent" (AI not allowed by the member), "locked" (no AI scans left) or "failed".
  const [step, setStep] = useState<"" | "ocr" | "ai" | "found" | "consent" | "locked" | "failed">("");
  const [read, setRead] = useState<Data[]>([]);
  const reading = useRef<AbortController | null>(null);
  useEffect(() => () => (reading.current?.abort(), onBusy(false)), []);
  const [result, setResult] = useState<Data | null>(null);
  const [description, setDescription] = useState("");
  const [requested, setRequested] = useState(false);
  const [add, setAdd] = useState<Data | null>(null);
  const analyze = async () => {
    if (analyzing) return;
    const allowed = canUseAi(membership);
    setAnalyzing(true);
    onBusy(true);
    setResult(null);
    setRead([]);
    setStep("ocr");
    const { signal } = (reading.current = new AbortController());
    // The photo is read on this device first; AI is asked only when that finds nothing.
    const found = await scanLoose(images, !consent || !allowed, signal);
    if (signal.aborted) return;
    if (!found.length && allowed && consent) return askAi();
    setRead(found);
    setStep(found.length ? "found" : allowed ? "consent" : "locked");
    setAnalyzing(false);
    onBusy(false);
    finished();
  };
  const askAi = async () => {
    if (!canUseAi(membership)) {
      setRead([]);
      return setStep("locked");
    }
    // What the device found stays on screen while the permission is asked for.
    if (!consent) return setStep("consent");
    setAnalyzing(true);
    onBusy(true);
    setStep("ai");
    try {
      const r = await request<Data>("/recognitions", { scanType: "Loose", images: images.map(payload), aiConsent: true, useHotPoint: paysWithPoint(membership) });
      setRequested(false);
      setResult(r);
      setRead([]);
      setStep("");
      notify(r.result.ai.isMock ? _t("m_c89e6ccb") : _t("m_a70bb863"));
    } catch (e) {
      const locked = e instanceof ApiError && e.code === "pro_required";
      if (locked) setRead([]);
      setStep(locked ? "locked" : read.length ? "found" : "failed");
      // The server's own words for this case recommend Pro; the panel below says the rest.
      if (!locked || !PRO_AND_ADS_HIDDEN) notify((e as Error).message);
    } finally {
      setAnalyzing(false);
      onBusy(false);
      // The number of scans left has changed.
      refresh();
      finished();
    }
  };
  // The outcome appears below the photos and the permission, so it is brought into view.
  const button = useRef(0);
  useEffect(() => {
    if (result || step === "found" || step === "consent" || step === "locked" || step === "failed") show(button.current - 8);
  }, [step, result]);
  const mock = result?.result.ai.isMock;
  const matches: Data[] = result?.result.matches ?? [];
  const model: string = result?.result.ai.features?.modelName ?? "";
  const angles: string[] = result?.result.ai.features?.suggestedAngles ?? [];
  return (
    <>
      <AiConsent text={_t("m_3252ecf2")} value={consent} disabled={analyzing} onChange={setConsent} />
      {session?.mock ? <T kind="small">{_t("m_348fc9b4")}</T> : null}
      <View onLayout={(e) => void (button.current = e.nativeEvent.layout.y)}>
        <StartButton working={analyzing} onPress={() => void analyze()} />
      </View>
      <AiRights />
      {step === "ocr" ? <Panel><ScanMethod method="ocr" title={_t("m_7a7cc152")} detail={_t("m_597eb914")} working /></Panel> : null}
      {step === "consent" ? read.length ? <ScanOutcome title={_t("scan.aiNeedsConsent")} text={_t("scan.aiNeedsConsentText")} /> : <ScanOutcome title={_t("m_a876cb11")} text={_t("m_50afbe5d")} /> : null}
      {step === "locked" ? <NotRead /> : null}
      {step === "failed" ? <ScanOutcome problem title={_t("m_12f101ce")} text={_t("m_7d4ca48a")} /> : null}
      {!read.length && (step === "consent" || step === "locked" || step === "failed") ? <ScanOptions title={_t("m_662293b2")}><MissingVehicle look="tile" images={images} packaging="Loose" /></ScanOptions> : null}
      {read.length ? (
        <>
          <Panel><ScanMethod method="ocr" title={_t("m_e2dcccda")} detail={_t("m_5051edda")} /></Panel>
          <T kind="h2">{_t("m_9e4a86e9")}</T>
          <Grid items={read} id={(i) => i.variant_id} render={(i) => (
            <VehicleCard item={i} extra={
              <View style={{ gap: 6 }}>
                <Button compact kind="primary" title={_t("m_e3300f5d")} onPress={() => setAdd(i)} />
                <Button compact title={_t("m_b530f451")} onPress={() => chooseList(i)} />
              </View>
            } />
          )} />
          {analyzing ? null : (
            <ScanOptions title={_t("m_225ec377")} text={_t("m_65efddd3")}>
              <ScanOption icon={RotateCcw} title={_t("m_e8ef5e69")} hint={paysWithPoint(membership) ? _t("m_1da77d95") : _t("m_d5c37f40")} onPress={() => void askAi()} />
              <MissingVehicle look="tile" images={images} packaging="Loose" />
            </ScanOptions>
          )}
        </>
      ) : null}
      {result || read.length ? <AdSlot placement="scan" /> : null}
      {step === "ai" ? <Panel><ScanMethod method="ai" title={_t("m_6ad50d2b")} detail={_t("m_2082e8fb")} working /><T kind="small">{_t("m_7d5fdd75")}</T></Panel> : null}
      {result ? (
        <>
          {!matches.length && !mock ? (
            <ScanOutcome title={model ? IDENTIFIED : _t("m_a876cb11")} text={model ? _t("m_cae38f20", {p0: model}) : _t("m_1083203a")}>
              {model ? <Button kind="primary" title={_t("feedback.allVariants")} onPress={()=>router.push(catalogRoute("q="+encodeURIComponent(model)) as Href)}/> : null}
              <MissingVehicle look="now" images={images} packaging="Loose" ai={result.result.ai.features} />
            </ScanOutcome>
          ) : null}
          <Panel>
            <ScanMethod method="ai" title={mock ? _t("m_70f75ba0") : result.cached ? _t("m_8f523008") : _t("m_70ec27e8")}
              detail={mock ? (result.cached ? _t("m_9f287058") : _t("m_58bc88e4")) : result.cached ? _t("m_da2bd4ff") : _t("m_cda54421")} />
          </Panel>
          <T kind="h2">{_t("m_9bdb78cd")}</T>
          <Badge text={_t("m_f1cdfe9e")} tone="accent" />
          <T kind="muted">{mock ? _t("m_70302896") : _t("m_170716d5")}</T>
          <Disclosure title={_t("m_5912f004")}><AiFeatures features={result.result.ai.features} /></Disclosure>
          {model && matches.length ? <Button title={_t("feedback.allVariants")} onPress={()=>router.push(catalogRoute("q="+encodeURIComponent(model)) as Href)}/> : null}
          {matches.length ? (
            <Grid items={matches.map((m) => ({ ...m, variant_id: m.variantId, photo_id: m.photoId }) as Data)} id={(m) => m.variant_id} render={(m) => (
              <VehicleCard item={m} extra={
                <View style={{ gap: 6 }}>
                  <T kind="small">{details(_t("scan.score", {p0: m.score}), ...m.reasons)}</T>
                  <Button compact kind="primary" title={_t("m_e3300f5d")} onPress={() => setAdd(m)} />
                  <Button compact title={_t("m_b530f451")} onPress={() => chooseList(m)} />
                </View>
              } />
            )} />
          ) : <T kind="muted">{_t("m_ebd50953")}</T>}
          <Disclosure key={result.id} title={_t("m_d065a783")} open={!matches.length}>
            <T>{_t("m_181030cb")}</T>
            <Field label={_t("m_cf5c375e")} multiline maxLength={4000} placeholder={_t("m_bead84ab")} value={description} onChangeText={setDescription} />
            <Button title={requested ? _t("m_f2bd8472") : _t("m_7da57fcb")} loading={busy} disabled={requested} onPress={async () =>
              (await act(() => request("/verifications", { analysisId: result.id, description }), _t("m_79b166dd"))) && setRequested(true)} />
          </Disclosure>
          {matches.length || mock ? <MissingVehicle images={images} packaging="Loose" ai={mock ? null : result.result.ai.features} /> : null}
          {angles.length ? (
            <Panel>
              <T kind="h3">{_t("m_df78a195")}</T>
              <T kind="muted">{_t("m_280be1ba")}</T>
              <Row wrap>{angles.map((a) => <Button key={a} compact title={angleLabels[a] || a} disabled={images.length >= MAX_PHOTOS} onPress={() => askAngle(a)} />)}</Row>
            </Panel>
          ) : null}
        </>
      ) : null}
      {add ? <AddScanned item={add} close={() => setAdd(null)} saved={() => (setAdd(null), later(leave))} /> : null}
    </>
  );
}
