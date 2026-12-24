import { Camera, CircleHelp, Crop, Image as ImageIcon, ScanSearch, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import { Image, View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { brightness } from "@/lib/card-scan";
import { payload, type Photo, photoUri, pickPhoto, qualityText } from "@/lib/photo";
import { useApp, useColors } from "@/lib/state";
import { readJson, writeJson } from "@/lib/storage";
import { details } from "@/lib/tools";
import { CameraModal } from "@/screens/camera";
import { AddScanned, CardedScan, later, ScanMethod } from "@/screens/carded-scan";
import { Disclosure } from "@/screens/saved-filters";
import { angleLabels, Guide, PhotoEditor, ScanArtwork, type ScanType } from "@/screens/scan-guide";
import { AiFeatures } from "@/screens/verification";
import { Badge, Button, Check2, Empty, Field, Grid, IconButton, Panel, Row, Screen, T } from "@/ui/kit";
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
  const { notify } = useApp();
  const c = useColors();
  const [type, setType] = useState<ScanType | null>(null);
  const [images, setImages] = useState<Shot[]>([]);
  const [guide, setGuide] = useState<Source | null>(null);
  const [camera, setCamera] = useState(false);
  const [angle, setAngle] = useState("Front");
  const [quality, setQuality] = useState("");
  // Kept here, so a withdrawn consent is not switched on again by a new photo.
  const [consent, setConsent] = useState(true);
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
  const reset = () => (setType(null), setImages([]), setQuality(""), setAngle("Front"));
  return (
    <Screen>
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
              <Row gap={8} style={{ alignItems: "flex-start" }}>
                {images.map((image, i) => (
                  <View key={image.key} style={{ flex: 1, gap: 4, opacity: working ? 0.7 : 1 }}>
                    <Image accessibilityLabel={`Yüklediğin araç fotoğrafı ${i + 1}`} source={{ uri: photoUri(image) }} resizeMode="contain" style={{ width: "100%", height: images.length === 1 ? 300 : 170, borderRadius: radius.m, backgroundColor: c.photo }} />
                    <Row gap={2}>
                      <T kind="small" style={{ flex: 1 }}>Fotoğraf {i + 1}</T>
                      <IconButton plain icon={Crop} size={18} disabled={working} label={`Fotoğraf ${i + 1} düzenle`} onPress={() => setEditing(i)} />
                      <IconButton plain icon={Trash2} size={18} disabled={working} label={`Fotoğraf ${i + 1} kaldır`} onPress={() => setImages((old) => old.filter((_, n) => n !== i))} />
                    </Row>
                  </View>
                ))}
              </Row>
              {quality ? <T kind="muted" accessibilityLiveRegion="polite">{quality} Bu kontrol yaklaşık bir uyarıdır.</T> : null}
              {carded ? <CardedScan key={images[0].key} image={images[0]} consent={consent} setConsent={setConsent} onBusy={setWorking} replace={() => void gallery()} /> : (
                <>
                  <Row>
                    <Button icon={Camera} title="Fotoğraf Çek" disabled={working || images.length >= MAX_PHOTOS} onPress={() => setCamera(true)} style={{ flex: 1 }} />
                    <Button icon={ImageIcon} title="Galeriden Ekle" disabled={working || images.length >= MAX_PHOTOS} onPress={() => void gallery()} style={{ flex: 1 }} />
                  </Row>
                  <LooseScan key={images.map((i) => i.key).join()} images={images} consent={consent} setConsent={setConsent} onBusy={setWorking} askAngle={(a) => (setAngle(a), setGuide("extra"))} />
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
function LooseScan({ images, consent, setConsent, onBusy, askAngle }: { images: Shot[]; consent: boolean; setConsent: (v: boolean) => void; onBusy: (v: boolean) => void; askAngle: (angle: string) => void }) {
  const { act, busy, notify, chooseList, session } = useApp();
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<Data | null>(null);
  const [description, setDescription] = useState("");
  const [requested, setRequested] = useState(false);
  const [add, setAdd] = useState<Data | null>(null);
  const analyze = async () => {
    if (analyzing || !consent) return;
    setAnalyzing(true);
    onBusy(true);
    try {
      const r = await request<Data>("/recognitions", { scanType: "Loose", images: images.map(payload), aiConsent: true });
      setRequested(false);
      setResult(r);
      notify(r.result.ai.isMock ? "Demo sonucu: Fotoğraflar Gemini tarafından analiz edilmedi." : "Analiz tamamlandı. Doğru çeşidi sen onaylamalısın.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setAnalyzing(false);
      onBusy(false);
    }
  };
  const mock = result?.result.ai.isMock;
  const matches: Data[] = result?.result.matches ?? [];
  const angles: string[] = result?.result.ai.features?.suggestedAngles ?? [];
  return (
    <>
      <Check2 label="Fotoğraflarımın araç tanıma amacıyla Google Gemini'ye gönderilmesini onaylıyorum. Kişisel bilgi içermeyen görseller kullanacağım. Genel katalogda yayımlama izni vermiyorum. Fotoğraflarım 30 gün saklanır ve kötüye kullanımı önlemek için yetkili yöneticiler inceleyebilir." value={consent} disabled={analyzing} onChange={setConsent} />
      {session?.mock ? <T kind="small">Demo modu: API anahtarı yok. Gerçek görsel tanıma yapılmayacak ve eşleşme üretilmeyecek.</T> : null}
      <Button kind="primary" icon={ScanSearch} title={analyzing ? "Fotoğraf ve katalog analizi sürüyor…" : "Fotoğrafları Analiz Et"} loading={analyzing} disabled={!consent} onPress={() => void analyze()} />
      {analyzing ? <Panel><ScanMethod method="ai" title="AI taraması · Gemini" detail="İzin verdiğin fotoğrafların analiz yanıtı bekleniyor." working /><T kind="small">Görseller doğrulanıyor, özellikler çıkarılıyor ve katalog adayları aranıyor. Bu tek istektir; ölçülmeyen ilerleme yüzdesi gösterilmez.</T></Panel> : null}
      {result ? (
        <>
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
          ) : <Empty title="Güvenilir bir katalog adayı bulunamadı." text="Tahminden yeni araç kaydı oluşturulmadı." />}
          <Disclosure key={result.id} title="Bu Araç Değil / Hiçbiri" open={!matches.length}>
            <T>Hiçbir aday doğru değilse yönetici doğrulaması isteyebilirsin.</T>
            <Field label="Açıklaman" multiline maxLength={4000} placeholder="Ayırt edici bir detay biliyorsan ekle…" value={description} onChangeText={setDescription} />
            <Button title={requested ? "Doğrulama talebin gönderildi" : "Hiçbiri · Doğrulama Talebi Oluştur"} loading={busy} disabled={requested} onPress={async () =>
              (await act(() => request("/verifications", { analysisId: result.id, description }), "Doğrulama talebin oluşturuldu. Doğrulama Taleplerim ekranından takip edebilirsin.")) && setRequested(true)} />
          </Disclosure>
          {angles.length ? (
            <Panel>
              <T kind="h3">Ek açı eşleşmeyi iyileştirebilir</T>
              <T kind="muted">Yalnızca aracı ayırt etmeye yardımcı olabilecek önerilen açıları kullan.</T>
              <Row wrap>{angles.map((a) => <Button key={a} compact title={angleLabels[a] || a} disabled={images.length >= MAX_PHOTOS} onPress={() => askAngle(a)} />)}</Row>
            </Panel>
          ) : null}
        </>
      ) : null}
      {add ? <AddScanned item={add} close={() => setAdd(null)} saved={() => setAdd(null)} /> : null}
    </>
  );
}
