import { CameraView, useCameraPermissions } from "expo-camera";
import { ArrowLeft, CircleHelp, Eye, EyeOff, Image as ImageIcon, RefreshCw, Zap } from "lucide-react-native";
import React, { useEffect, useRef, useState } from "react";
import { AppState, Linking, Modal, StyleSheet, View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { type Photo, preparePhoto, remove } from "@/lib/photo";
import { Button, IconButton, Row, T, Tap } from "@/ui/kit";
import { angleLabels, Guide, type ScanType } from "./scan-guide";

type Props = { type: ScanType; angle: string; capture: (p: Photo) => void; close: () => void; gallery: () => void };
/** The guide frame is a view above the preview, so it can never become part of the photo. */
export function CameraModal(props: Props) {
  return <Modal visible animationType="slide" onRequestClose={props.close} statusBarTranslucent navigationBarTranslucent supportedOrientations={["portrait", "landscape"]}><SafeAreaProvider><Camera {...props} /></SafeAreaProvider></Modal>;
}
const ink = "#ffffff";
function Camera({ type, angle, capture, close, gallery }: Props) {
  const insets = useSafeAreaInsets();
  const [permission, ask] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [active, setActive] = useState(AppState.currentState !== "background");
  const [ready, setReady] = useState(false);
  const [overlay, setOverlay] = useState(true);
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [torch, setTorch] = useState(false);
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);
  const [taking, setTaking] = useState(false);
  const carded = type === "Carded";
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void ask();
  }, [permission?.granted, permission?.canAskAgain]);
  useEffect(() => {
    // The camera is released in the background and opened again on return.
    const sub = AppState.addEventListener("change", (state) => (setActive(state !== "background"), state === "background" && setReady(false)));
    return () => sub.remove();
  }, []);
  const snap = async () => {
    if (!ready || taking) return;
    setTaking(true);
    let uri: string | undefined;
    try {
      const shot = await camera.current?.takePictureAsync({ quality: 1, exif: false });
      if (!shot) throw new Error("Fotoğraf çekilemedi.");
      uri = shot.uri;
      capture(await preparePhoto(shot.uri, shot.width, shot.height));
    } catch {
      setError("Fotoğraf çekilemedi. Tekrar deneyebilir veya galeriden devam edebilirsin.");
      setTaking(false);
    } finally {
      remove(uri);
    }
  };
  const denied = permission && !permission.granted && !permission.canAskAgain;
  const message = denied ? "Kamera izni verilmedi. Cihaz ayarlarından izin verebilir veya galeriden yükleyebilirsin." : error;
  return (
    <View style={{ flex: 1, backgroundColor: "#0d0e11", paddingTop: insets.top, paddingBottom: insets.bottom + 8, paddingLeft: insets.left, paddingRight: insets.right }}>
      <Row style={{ paddingHorizontal: 8 }}>
        <IconButton plain icon={ArrowLeft} color={ink} label="Kameradan Çık" onPress={close} />
        <T kind="strong" color={ink} style={{ flex: 1, textAlign: "center" }}>{carded ? "Kartonetli · Tam üstten" : `Kartonetsiz · ${angleLabels[angle] ?? angle}`}</T>
        <IconButton plain icon={CircleHelp} color={ink} label="Çekim Rehberi" onPress={() => setHelp(true)} />
      </Row>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {permission?.granted && active ? (
          <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} mode="picture" enableTorch={torch} animateShutter={false} accessibilityLabel="Canlı kamera önizlemesi" onCameraReady={() => setReady(true)}
            onMountError={() => setError("Kamera açılamadı. Başka bir uygulama kullanıyor olabilir; galeriden de devam edebilirsin.")} />
        ) : null}
        {overlay && !message ? <View pointerEvents="none" accessible={false} style={{ borderWidth: 2, borderStyle: "dashed", borderColor: ink, borderRadius: 16, width: carded ? "65%" : "90%", aspectRatio: carded ? 3 / 4 : 3 / 2, maxHeight: "90%" }} /> : null}
        {message ? (
          <View accessibilityRole="alert" style={{ margin: 24, padding: 18, gap: 12, borderRadius: 16, backgroundColor: "#23262d" }}>
            <T color={ink}>{message}</T>
            <Button kind="primary" title="Galeriden Yükle" onPress={gallery} />
            {denied ? <Button title="Ayarları Aç" onPress={() => void Linking.openSettings()} /> : null}
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 16, paddingTop: 10, gap: 10 }}>
        <T kind="muted" color={ink} style={{ textAlign: "center" }}>{carded ? "Tüm kartoneti hizala. Yansımaları azalt." : "Sağ ön çaprazdan, hafif yukarıdan çek. Kılavuz yaklaşık hizalama içindir."}</T>
        <Row style={{ justifyContent: "space-evenly" }}>
          <IconButton plain icon={ImageIcon} color={ink} label="Galeriden Yükle" onPress={gallery} />
          <IconButton plain icon={overlay ? Eye : EyeOff} color={ink} label={overlay ? "Kılavuzu Gizle" : "Kılavuzu Göster"} onPress={() => setOverlay(!overlay)} />
          <Tap label="Fotoğraf Çek" disabled={!ready || taking} onPress={() => void snap()} style={{ width: 74, height: 74, borderRadius: 37, borderWidth: 4, borderColor: ink, padding: 5, opacity: !ready || taking ? 0.45 : 1 }}><View style={{ flex: 1, borderRadius: 30, backgroundColor: ink }} /></Tap>
          <IconButton plain icon={RefreshCw} color={ink} label="Kamerayı Değiştir" onPress={() => (setTorch(false), setReady(false), setFacing(facing === "back" ? "front" : "back"))} />
          <IconButton plain icon={Zap} color={torch ? "#ffb020" : ink} selected={torch} disabled={facing === "front"} label="Flash Kontrolü" onPress={() => setTorch(!torch)} />
        </Row>
        <T kind="small" color="#c9ccd3" style={{ textAlign: "center" }}>Hizalama çizgileri fotoğrafa ve Gemini'ye gönderilmez.</T>
      </View>
      {help ? <Guide type={type} angle={angle} close={() => setHelp(false)} complete={() => setHelp(false)} /> : null}
    </View>
  );
}
