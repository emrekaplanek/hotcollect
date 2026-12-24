import { Minus, Plus, RotateCw } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { editPhoto, type Photo, photoUri } from "@/lib/photo";
import { useApp, useColors } from "@/lib/state";
import { Button, IconButton, Panel, Row, Sheet, T } from "@/ui/kit";
import { radius } from "@/ui/theme";

export type ScanType = "Carded" | "Loose";
export const angleLabels: Record<string, string> = { Front: "Sağ ön çapraz · 45°", Base: "Alt yüz", Left: "Sol yan", Right: "Sağ yan", Rear: "Arka görünüm", Top: "Üst görünüm", Wheels: "Jant yakın çekimi", BaseText: "Taban yazıları" };
const art = { Carded: require("@assets/scan-carded.jpg"), Loose: require("@assets/scan-loose.jpg"), Side: require("@assets/scan-side.jpg") };
export function ScanArtwork({ type, height = 190, dim }: { type: keyof typeof art; height?: number; dim?: boolean }) {
  return <Image accessible={false} source={art[type]} resizeMode="contain" style={{ width: "100%", height, borderRadius: radius.m, opacity: dim ? 0.45 : 1 }} />;
}
export function Guide({ type, angle, close, complete }: { type: ScanType; angle: string; close: () => void; complete: () => void }) {
  const c = useColors();
  const carded = type === "Carded";
  const kind = !carded && ["Left", "Right"].includes(angle) ? "Side" : type;
  const tips = [
    "Sade, mat zemin ve yumuşak dolaylı ışık kullan.",
    carded ? "Kartonetin tamamını ve ürün kodunu net göster; flash kullanmaktan kaçın." : "Kamerayı hafif yukarıda tut; modelin şeklini ve tekerleklerini göster.",
    "Yüz, insan yansıması ve kişisel bilgileri kadraja alma.",
    "Başlangıçta tek fotoğraf yeterli. Gerekirse ek açı istenir.",
  ];
  return (
    <Sheet title={carded ? "Kartonetli Çekim Rehberi" : "Kartonetsiz Çekim Rehberi"} close={close}>
      <ScanArtwork type={kind} height={230} />
      <T kind="h3">{carded ? "Tam üstten. Tam kadraj. Yansımasız." : angleLabels[angle] || angleLabels.Front}</T>
      <Row gap={12} style={{ alignItems: "flex-start" }}>
        <Panel style={{ flex: 1 }}><T kind="strong" color={c.success}>✓ DOĞRU</T><ScanArtwork type={kind} height={110} /><T kind="small">{carded ? "Telefon kartonete paralel; tüm kenarlar ve yazılar kadrajda." : "Araç mat zeminde; ön yüz, sağ yan ve jantlar birlikte görünüyor."}</T></Panel>
        <Panel style={{ flex: 1 }}><T kind="strong" color={c.error}>× KAÇIN</T><ScanArtwork type={kind} height={110} dim /><T kind="small">{carded ? "Parlama, kesik kartonet ve eğik açı yazıları gizler." : "Bulanıklık, karanlık ve kesik kadraj ayırt edici detayları gizler."}</T></Panel>
      </Row>
      {!carded && angle === "Front" ? <><ScanArtwork type="Side" height={130} /><T kind="small">Yan detay örneği · İlk çekimde ön çapraz açıyı kullan.</T></> : null}
      {tips.map((tip) => <T key={tip}>• {tip}</T>)}
      <Button kind="primary" title="Anladım, Devam Et" onPress={complete} />
    </Sheet>
  );
}
export function PhotoEditor({ image, save, close }: { image: Photo; save: (p: Photo) => void; close: () => void }) {
  const { notify } = useApp();
  const c = useColors();
  const [rotation, setRotation] = useState(0);
  const [crop, setCrop] = useState(100);
  const [preview, setPreview] = useState<Photo | null>(image);
  useEffect(() => {
    let current = true;
    if (!rotation && crop === 100) return setPreview(image);
    setPreview(null);
    editPhoto(image, rotation, crop).then((p) => current && setPreview(p)).catch((e: Error) => current && (notify(e.message), setPreview(image), setRotation(0), setCrop(100)));
    return () => void (current = false);
  }, [image, rotation, crop]);
  const step = (by: number) => setCrop((v) => Math.min(100, Math.max(60, v + by)));
  return (
    <Sheet title="Fotoğrafı Düzenle" close={close}>
      <View style={{ width: "100%", aspectRatio: 1, borderRadius: radius.m, backgroundColor: c.photo }}>{preview ? <Image accessibilityLabel="Düzenlenen fotoğraf" source={{ uri: photoUri(preview) }} resizeMode="contain" style={{ width: "100%", height: "100%" }} /> : null}</View>
      <T kind="muted">Kırpma ürün kodunu, kartonet yazılarını veya ayırt edici araç detaylarını çıkarmamalı.</T>
      <Row><IconButton icon={Minus} label="Daha çok kırp" disabled={crop <= 60} onPress={() => step(-5)} /><T style={{ flex: 1, textAlign: "center" }} accessibilityLiveRegion="polite">Merkezden kırpma · %{crop}</T><IconButton icon={Plus} label="Daha az kırp" disabled={crop >= 100} onPress={() => step(5)} /></Row>
      <Row><Button icon={RotateCw} title="90° Döndür" onPress={() => setRotation((r) => (r + 90) % 360)} style={{ flex: 1 }} /><Button title="Sıfırla" onPress={() => (setRotation(0), setCrop(100))} style={{ flex: 1 }} /></Row>
      <Button kind="primary" title="Düzenlemeyi Uygula" disabled={!preview} onPress={() => preview && save(preview)} />
    </Sheet>
  );
}
