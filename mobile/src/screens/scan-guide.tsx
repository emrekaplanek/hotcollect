import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { Minus, Plus, RotateCw } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { Image, View } from "react-native";
import { editPhoto, type Photo, photoUri } from "@/lib/photo";
import { useApp, useColors } from "@/lib/state";
import { Button, IconButton, Panel, Row, Sheet, T } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";

export type ScanType = "Carded" | "Loose";
export const angleLabels: Record<string, string> = { get Front(){return _t("m_71f5a4e3");}, get Base(){return _t("m_99b6ab91");}, get Left(){return _t("m_63cb7719");}, get Right(){return _t("m_842ddfee");}, get Rear(){return _t("m_3dfca39e");}, get Top(){return _t("m_cf42bb3c");}, get Wheels(){return _t("m_ff4121d8");}, get BaseText(){return _t("m_6e27fbc4");} };
const art = { Base: require("@assets/scan-underside.png"), Carded: require("@assets/scan-carded.jpg"), Loose: require("@assets/scan-loose.jpg"), Side: require("@assets/scan-side.jpg") };
/** The caption is app text, not part of the picture, so it follows the language. Small example pictures have none. */
export function ScanArtwork({ type, height = 190, dim, label }: { type: keyof typeof art; height?: number; dim?: boolean; label?: string }) {
  useHCTranslation(["common","scanguide"]);

  const c = useColors();
  const caption = type === "Carded" ? _t("scan.artCarded") : type === "Base" ? _t("scan.artBase") : _t("scan.artLoose");
  return (
    <View accessible={!!label} accessibilityRole={label ? "image" : undefined} accessibilityLabel={label} importantForAccessibility={label ? "yes" : "no-hide-descendants"} accessibilityElementsHidden={!label}
      style={{ width: "100%", maxWidth: height, aspectRatio: 1, alignSelf: "center", borderRadius: radius.m, overflow: "hidden", backgroundColor: "#000", opacity: dim ? 0.45 : 1 }}>
      <Image accessible={false} source={art[type]} resizeMode="contain" style={{ width: "100%", height: "100%" }} />
      {height < 150 ? null : <T numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1} color={c.accent} style={{ position: "absolute", left: "8%", right: "8%", bottom: "3%", fontFamily: fonts.bold, fontSize: 11, lineHeight: 14, textAlign: "center" }}>{caption}</T>}
    </View>
  );
}
export function Guide({ type, angle, close, complete }: { type: ScanType; angle: string; close: () => void; complete: () => void }) {
  useHCTranslation(["common","scanguide"]);

  const c = useColors();
  const carded = type === "Carded";
  const base = !carded && ["Base", "BaseText"].includes(angle);
  const kind = base ? "Base" : !carded && ["Left", "Right"].includes(angle) ? "Side" : type;
  const tips = [
    _t("m_e9c220ce"),
    carded ? _t("m_e09d70cb") : _t(base ? "scan.baseTip" : "m_701518d7"),
    _t("m_2298f842"),
    _t("m_8454fdb4"),
  ];
  return (
    <Sheet title={carded ? _t("m_11e26e3c") : _t("m_ef3afdef")} close={close}>
      <ScanArtwork type={kind} height={230} />
      <T kind="h3">{carded ? _t("m_02e835c4") : angleLabels[angle] || angleLabels.Front}</T>
      <Row gap={12} style={{ alignItems: "flex-start" }}>
        <Panel style={{ flex: 1 }}><T kind="strong" color={c.success}>{_t("m_d33bced6")}</T><ScanArtwork type={kind} height={110} /><T kind="small">{carded ? _t("m_43687eef") : _t(base ? "scan.baseGood" : "m_643c82c3")}</T></Panel>
        <Panel style={{ flex: 1 }}><T kind="strong" color={c.error}>{_t("m_a3540b48")}</T><ScanArtwork type={kind} height={110} dim /><T kind="small">{carded ? _t("m_a73bce4c") : _t(base ? "scan.baseBad" : "m_9ed6e698")}</T></Panel>
      </Row>
      {!carded && angle === "Front" ? <><ScanArtwork type="Base" height={130} /><T kind="small">{_t("m_4193b026")}</T></> : null}
      {tips.map((tip) => <T key={tip}>• {tip}</T>)}
      <Button kind="primary" title={_t("m_e1a3ba43")} onPress={complete} />
    </Sheet>
  );
}
export function PhotoEditor({ image, save, close }: { image: Photo; save: (p: Photo) => void; close: () => void }) {
  useHCTranslation(["common","scanguide"]);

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
    <Sheet title={_t("m_bd206c12")} close={close}>
      <View style={{ width: "100%", aspectRatio: 1, borderRadius: radius.m, backgroundColor: c.photo }}>{preview ? <Image accessibilityLabel={_t("m_f5b7b52e")} source={{ uri: photoUri(preview) }} resizeMode="contain" style={{ width: "100%", height: "100%" }} /> : null}</View>
      <T kind="muted">{_t("m_ebf147a3")}</T>
      <Row><IconButton icon={Minus} label={_t("m_ad34939c")} disabled={crop <= 60} onPress={() => step(-5)} /><T style={{ flex: 1, textAlign: "center" }} accessibilityLiveRegion="polite">{_t("m_7811e2b8", {p0: crop})}</T><IconButton icon={Plus} label={_t("m_3bb9d8ae")} disabled={crop >= 100} onPress={() => step(5)} /></Row>
      <Row><Button icon={RotateCw} title={_t("m_d7a0fbea")} onPress={() => setRotation((r) => (r + 90) % 360)} style={{ flex: 1 }} /><Button title={_t("m_4cf27c11")} onPress={() => (setRotation(0), setCrop(100))} style={{ flex: 1 }} /></Row>
      <Button kind="primary" title={_t("m_2d991eb6")} disabled={!preview} onPress={() => preview && save(preview)} />
    </Sheet>
  );
}
