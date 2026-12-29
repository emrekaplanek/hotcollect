import { Camera, CircleHelp, Crop, Image as ImageIcon, RotateCcw, Trash2 } from "lucide-react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { Image, ScrollView, View } from "react-native";
import { AdSlot, useScanAd } from "@/lib/ads";
import { ApiError, request, type Row as Data } from "@/lib/api";
import { brightness, scanLoose } from "@/lib/card-scan";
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
type Shot = Photo & { key: number };
type Source = "camera" | "gallery" | "help" | "extra";
const kinds: [ScanType, string, string][] = [
  ["Carded", "Kartonetli Araç Tara", "Kartonet üzerindeki isim, kod ve seri bilgilerini birlikte oku."],
  ["Loose", "Kartonetsiz Araç Tara", "Gövde, renk ve jant detaylarından yola çık."],
];
export default function Scan() {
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
  // Ticked in advance on Sema's decision (2026-12-29); a member who unticks it stays unticked.
  const [consent, setConsent] = usePreference("hotcollect-ai-trial-consent", true);
  const [working, setWorking] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const carded = type === "Carded";
  const receive = (photo: Photo, t = type) => {
    const shot = { ...photo, key: Date.now() };
    setImages((old) => (t === "Carded" ? [shot] : [...old, shot].slice(0, MAX_PHOTOS)));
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
    setAngle("Front");
    if ((await readJson("hotcollect-guide-" + t, "")) !== "done") setGuide(source);
    else if (source === "camera") setCamera(true);
    else void gallery(t);
  };
  // The home-screen widget opens the camera at once. It is a Pro feature, so others see what Pro offers.
  const link = useLocalSearchParams<{ type?: string; k?: string; from?: string }>();
  const opened = useRef("");
  useEffect(() => {
    if (!session || !link.k || opened.current === link.k || (link.type !== "Carded" && link.type !== "Loose")) return;
    opened.current = link.k;
    if (link.from === "widget" && !pro) return router.push("/pro?from=widget");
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
  return (
    <Screen scrollRef={scroll}>
      <Row><T kind="h1" style={{ flex: 1 }}>Araç Tara</T>{type ? <Button compact title="Tür Seçimi" disabled={working} onPress={reset} /> : null}</Row>
      {!type ? kinds.map(([t, title, text]) => (
        <Panel key={t}>
          <ScanArtwork type={t} />
          <T kind="h2">{title}</T>
          <T kind="muted">{text}</T>
          <Row>
            <Button kind="primary" icon={Camera} title="Fotoğraf Çek" label={`${title}, fotoğraf çek`} onPress={() => void select(t, "camera")} style={{ flex: 1 }} />
            <Button icon={ImageIcon} title="Galeriden Yükle" label={`${title}, galeriden yükle`} onPress={() => void select(t, "gallery")} style={{ flex: 1 }} />
          </Row>
        </Panel>
      )) : (
        <>
          <Row><T kind="h2" style={{ flex: 1 }}>{carded ? "Kartonetli araç" : "Kartonetsiz araç"}</T><Button compact icon={CircleHelp} title="Çekim Rehberi" onPress={() => setGuide("help")} /></Row>
          {images.length ? (
            <>
              {/* The photo goes to the top, so that "Analizi Başlat" below it is on the screen at once. */}
              <View onLayout={(e) => { const y = e.nativeEvent.layout.y; if (!shown.current) { shown.current = true; show(Math.max(0, y - 8)); } }}>
              <Row gap={8} style={{ alignItems: "flex-start" }}>
                {images.map((image, i) => (
                  <View key={image.key} style={{ flex: 1, gap: 4, opacity: working ? 0.7 : 1 }}>
                    <Image accessibilityLabel={`Yüklediğin araç fotoğrafı ${i + 1}`} source={{ uri: photoUri(image) }} resizeMode="contain" style={{ width: "100%", height: 180, borderRadius: radius.m, backgroundColor: c.photo }} />
                    <Row gap={2}>
                      <T kind="small" style={{ flex: 1 }}>Fotoğraf {i + 1}</T>
                      <IconButton plain icon={Crop} size={18} disabled={working} label={`Fotoğraf ${i + 1} düzenle`} onPress={() => setEditing(i)} />
                      <IconButton plain icon={Trash2} size={18} disabled={working} label={`Fotoğraf ${i + 1} kaldır`} onPress={() => setImages((old) => old.filter((_, n) => n !== i))} />
                    </Row>
                  </View>
                ))}
              </Row>
              </View>
              {quality ? <T kind="muted" accessibilityLiveRegion="polite">{quality} Bu kontrol yaklaşık bir uyarıdır.</T> : null}
              {carded ? <CardedScan key={images[0].key} image={images[0]} consent={consent} setConsent={setConsent} onBusy={setWorking} finished={() => void ad.finished()} leave={ad.leave} show={show} replace={() => void gallery()} /> : (
                <>
                  <Row>
                    <Button icon={Camera} title="Fotoğraf Çek" disabled={working || images.length >= MAX_PHOTOS} onPress={() => setCamera(true)} style={{ flex: 1 }} />
                    <Button icon={ImageIcon} title="Galeriden Ekle" disabled={working || images.length >= MAX_PHOTOS} onPress={() => void gallery()} style={{ flex: 1 }} />
                  </Row>
                  <LooseScan key={images.map((i) => i.key).join()} images={images} consent={consent} setConsent={setConsent} onBusy={setWorking} finished={() => void ad.finished()} leave={ad.leave} show={show} askAngle={(a) => (setAngle(a), setGuide("extra"))} />
                </>
              )}
            </>
          ) : (
            <Panel>
              <ScanArtwork type={type} />
              <T kind="h2">Aracını kadraja al.</T>
              <T>{carded ? "Kartonetin tamamını yukarıdan, paralel ve yansımasız çek." : "İlk fotoğrafı sağ ön çaprazdan, hafif yukarıdan yaklaşık 45° açıyla çek."}</T>
              <Button kind="primary" icon={Camera} title="Kamerayı Aç" onPress={() => setCamera(true)} />
              <Button icon={ImageIcon} title="Galeriden Yükle" onPress={() => void gallery()} />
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
      {editing !== null && images[editing] ? <PhotoEditor image={images[editing]} close={() => setEditing(null)} save={(p) => (setImages((old) => old.map((x, i) => (i === editing ? { ...p, key: Date.now() } : x))), setEditing(null))} /> : null}
    </Screen>
  );
}
/** A changed photo set gets a new key, so an old result never stays next to new photos. */
function LooseScan({ images, consent, setConsent, onBusy, finished, leave, show, askAngle }: { finished: () => void; leave: () => void; show: (y: number) => void; images: Shot[]; consent: boolean; setConsent: (v: boolean) => void; onBusy: (v: boolean) => void; askAngle: (angle: string) => void }) {
  const { act, busy, notify, chooseList, session, membership, refresh } = useApp();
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
    if (!canUseAi(membership) || !consent) {
      setRead([]);
      return setStep(canUseAi(membership) ? "consent" : "locked");
    }
    setAnalyzing(true);
    onBusy(true);
    setStep("ai");
    try {
      const r = await request<Data>("/recognitions", { scanType: "Loose", images: images.map(payload), aiConsent: true, useHotPoint: paysWithPoint(membership) });
      setRequested(false);
      setResult(r);
      setRead([]);
      setStep("");
      notify(r.result.ai.isMock ? "Demo sonucu: Fotoğraflar Gemini tarafından analiz edilmedi." : "Analiz tamamlandı. Doğru çeşidi sen onaylamalısın.");
    } catch (e) {
      const locked = e instanceof ApiError && e.code === "pro_required";
      if (locked) setRead([]);
      setStep(locked ? "locked" : read.length ? "found" : "failed");
      notify((e as Error).message);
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
      <AiConsent text="Taban yazısı okunamazsa fotoğraflarımın araç tanıma amacıyla Google Gemini'ye gönderilmesini onaylıyorum. Kişisel bilgi içermeyen görseller kullanacağım. Genel katalogda yayımlama izni vermiyorum." value={consent} disabled={analyzing} onChange={setConsent} />
      {session?.mock ? <T kind="small">Demo modu: API anahtarı yok. Gerçek görsel tanıma yapılmayacak ve eşleşme üretilmeyecek.</T> : null}
      <View onLayout={(e) => void (button.current = e.nativeEvent.layout.y)}>
        <StartButton working={analyzing} onPress={() => void analyze()} />
      </View>
      <AiRights />
      {step === "ocr" ? <Panel><ScanMethod method="ocr" title="Görsel tarama" detail="Araçtaki yazılar cihazında okunuyor…" working /></Panel> : null}
      {step === "consent" ? <ScanOutcome title="Eşleşme bulunamadı" text="Araçtaki yazılardan sonuç çıkmadı. Yapay zekâ ile aramak için yukarıdaki izni işaretleyip yeniden dene." /> : null}
      {step === "locked" ? <NotRead /> : null}
      {step === "failed" ? <ScanOutcome problem title="AI taraması tamamlanamadı" text="Sorun geçici olabilir. Bu tarama hakkından düşmedi; biraz sonra yeniden deneyebilirsin." /> : null}
      {step === "consent" || step === "locked" || step === "failed" ? <ScanOptions title="Nasıl devam edelim?"><MissingVehicle look="tile" images={images} packaging="Loose" /></ScanOptions> : null}
      {read.length ? (
        <>
          <Panel><ScanMethod method="ocr" title="Görsel tarama · Eşleşme bulundu" detail="Araçtaki yazı cihazında okundu. Yapay zekâ hakkın kullanılmadı." /></Panel>
          <T kind="h2">Aracını seç</T>
          <Grid items={read} id={(i) => i.variant_id} render={(i) => (
            <VehicleCard item={i} extra={
              <View style={{ gap: 6 }}>
                <Button compact kind="primary" title="Koleksiyonuma Ekle" onPress={() => setAdd(i)} />
                <Button compact title="Listeme Ekle" onPress={() => chooseList(i)} />
              </View>
            } />
          )} />
          {analyzing ? null : (
            <ScanOptions title="Aradığın araç bunlar değil mi?" text="Sonuç istediğin gibi değilse biriyle devam et.">
              <ScanOption icon={RotateCcw} title="Yeniden tara" hint={paysWithPoint(membership) ? "Bu kez yapay zekâ incelesin (1 Hot Point)" : "Bu kez yapay zekâ incelesin"} onPress={() => void askAi()} />
              <MissingVehicle look="tile" images={images} packaging="Loose" />
            </ScanOptions>
          )}
        </>
      ) : null}
      {result || read.length ? <AdSlot placement="scan" /> : null}
      {step === "ai" ? <Panel><ScanMethod method="ai" title="AI taraması · Gemini" detail="İzin verdiğin fotoğrafların analiz yanıtı bekleniyor." working /><T kind="small">Görseller doğrulanıyor, özellikler çıkarılıyor ve katalog adayları aranıyor. Bu tek istektir; ölçülmeyen ilerleme yüzdesi gösterilmez.</T></Panel> : null}
      {result ? (
        <>
          {!matches.length && !mock ? (
            <ScanOutcome title={model ? IDENTIFIED : "Eşleşme bulunamadı"} text={model ? `Yapay zekâya göre bu araç: ${model}. Bildir, inceleyip ekleyelim.` : "Yazı okuma ve yapay zekâ ile aradık, katalogda bulamadık."}>
              <MissingVehicle look="now" images={images} packaging="Loose" ai={result.result.ai.features} />
            </ScanOutcome>
          ) : null}
          <Panel>
            <ScanMethod method="ai" title={mock ? "AI taraması yapılmadı · Demo sonucu" : result.cached ? "AI taraması · Önceki sonuç" : "AI taraması · Tamamlandı"}
              detail={mock ? (result.cached ? "Önceki demo sonucu kullanıldı; fotoğraftan araç özellikleri çıkarılmadı." : "Örnek yanıt alındı; fotoğraf gerçek Gemini ile analiz edilmedi.") : result.cached ? "Daha önce alınmış AI sonucu kullanıldı; yeni analiz istenmedi." : "Fotoğraflar Gemini ile incelendi. Doğru katalog çeşidini sen onaylamalısın."} />
          </Panel>
          <T kind="h2">Katalog adayları</T>
          <Badge text="Kullanıcı onayı gerekiyor" tone="accent" />
          <T kind="muted">{mock ? "Demo sonucu; fotoğraftan özellik çıkarılmadı." : "Bu puanlar eşleştirme kurallarının sonucudur; doğruluk olasılığı değildir."}</T>
          <Disclosure title="Yapay zekânın gözlemlerini incele"><AiFeatures features={result.result.ai.features} /></Disclosure>
          {matches.length ? (
            <Grid items={matches.map((m) => ({ ...m, variant_id: m.variantId, photo_id: m.photoId }) as Data)} id={(m) => m.variant_id} render={(m) => (
              <VehicleCard item={m} extra={
                <View style={{ gap: 6 }}>
                  <T kind="small">{details(m.score + " puan", ...m.reasons)}</T>
                  <Button compact kind="primary" title="Koleksiyonuma Ekle" onPress={() => setAdd(m)} />
                  <Button compact title="Listeme Ekle" onPress={() => chooseList(m)} />
                </View>
              } />
            )} />
          ) : <T kind="muted">Güvenilir bir katalog adayı bulunamadı. Tahminden yeni araç kaydı oluşturulmadı.</T>}
          <Disclosure key={result.id} title="Bu Araç Değil / Hiçbiri" open={!matches.length}>
            <T>Hiçbir aday doğru değilse yönetici doğrulaması isteyebilirsin.</T>
            <Field label="Açıklaman" multiline maxLength={4000} placeholder="Ayırt edici bir detay biliyorsan ekle…" value={description} onChangeText={setDescription} />
            <Button title={requested ? "Doğrulama talebin gönderildi" : "Hiçbiri · Doğrulama Talebi Oluştur"} loading={busy} disabled={requested} onPress={async () =>
              (await act(() => request("/verifications", { analysisId: result.id, description }), "Doğrulama talebin oluşturuldu. Doğrulama Taleplerim ekranından takip edebilirsin.")) && setRequested(true)} />
          </Disclosure>
          {matches.length || mock ? <MissingVehicle images={images} packaging="Loose" ai={mock ? null : result.result.ai.features} /> : null}
          {angles.length ? (
            <Panel>
              <T kind="h3">Ek açı eşleşmeyi iyileştirebilir</T>
              <T kind="muted">Yalnızca aracı ayırt etmeye yardımcı olabilecek önerilen açıları kullan.</T>
              <Row wrap>{angles.map((a) => <Button key={a} compact title={angleLabels[a] || a} disabled={images.length >= MAX_PHOTOS} onPress={() => askAngle(a)} />)}</Row>
            </Panel>
          ) : null}
        </>
      ) : null}
      {add ? <AddScanned item={add} close={() => setAdd(null)} saved={() => (setAdd(null), later(leave))} /> : null}
    </>
  );
}
