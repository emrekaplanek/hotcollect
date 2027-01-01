import { ui as _ui, t as _t } from "../lib/locale-core";
import { LanguagePicker, useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import { CheckCheck, Heart, Layers, Library, LockKeyhole, type LucideIcon, Moon, ShieldCheck, Sun, TrendingUp } from "lucide-react-native";
import React from "react";
import { Image, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp, useColors } from "@/lib/state";
import { LegalLinks } from "@/screens/legal";
import { Disclosure } from "@/screens/saved-filters";
import { ScanArtwork } from "@/screens/scan-guide";
import { Logo } from "@/screens/topbar";
import { AppleButton } from "@/screens/apple-button";
import { Button, IconButton, MAX_WIDTH, Panel, Row, T } from "@/ui/kit";
import { radius } from "@/ui/theme";

const features: [LucideIcon, string, string][] = [
  [Library, "Katalog araması", "Model, yıl, seri, renk ve ürün koduyla kataloğu keşfet. Aynı modelin farklı çeşitlerini karşılaştır."],
  [Layers, "Fiziksel kopyalar", "Aynı çeşidin kartonetli ve kartonetsiz kopyalarını ayrı sakla. Kondisyon, alış tarihi, fiyat ve kişisel notlarını ekle."],
  [Heart, "İstek listeleri", "Favorilerini seç, almak istediklerini biriktir. Takaslıkların ya da özel seçkilerin için kendi listelerini oluştur."],
  [TrendingUp, "İstatistikler", "Marka ve yıl dağılımlarını, araç adetlerini ve alış kayıtlarını incele. Serilerindeki sahip olduğun ve eksik araçları keşfet."],
];
const steps: [LucideIcon, string, string][] = [
  [Library, "Aracını keşfet", "Katalogda ara veya fotoğrafla tanıma akışından başla."],
  [CheckCheck, "Doğru çeşidi seç", "Yıl, renk, jant ve seri detaylarını karşılaştır. Aracını sen onayla."],
  [Heart, "Koleksiyonuna ekle", "Koleksiyonuna ekle, fiziksel kopyalarını kaydet ya da özel bir listeye al."],
];
const faq: [string, string][] = [
  ["Aynı araçtan birden fazla varsa?", "Her çeşit koleksiyonunda yalnızca bir kez listelenir. Her fiziksel kopyanın kondisyonunu, ambalajını ve alış bilgilerini ayrı kaydedebilirsin."],
  ["Sadece kartonetli araçlar için mi?", "Kartonetli ve kartonetsiz araçlarını yönetebilirsin. Fotoğraf akışında da iki tür için ayrı seçim ve görsel çekim rehberleri bulunur."],
  ["Bilgisayardan da kullanabilir miyim?", "Evet. HotCollect web uygulamasına aynı Google hesabınla girdiğinde aynı koleksiyonu görürsün. Apple ile açılan hesap ayrıdır ve şimdilik yalnız iOS uygulamasında kullanılır."],
];
export default function Welcome() {
  useHCTranslation(["common"]);

  const { session, signIn, signingIn, dark, setTheme } = useApp();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const Info = ({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) => <Row gap={14} style={{ alignItems: "flex-start" }}><Icon size={24} color={c.accentText} /><View style={{ flex: 1, gap: 4 }}><T kind="h3">{_ui(title)}</T><T kind="muted">{_ui(text)}</T></View></Row>;
  const Login = () => session?.google || session?.apple
    ? <View style={{ gap: 10 }}>
        {session.google ? <Button kind="primary" title={_t("m_f3c89726")} loading={signingIn} onPress={() => void signIn()} /> : null}
        <AppleButton />
      </View>
    : <Panel><T kind="strong">{_t("m_890edac3")}</T><T kind="muted">{_t("m_9e667e00")}</T></Panel>;
  return (
    // The top inset is outside the scrolling part: text must not run behind the clock.
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
    <ScrollView contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 32, paddingLeft: 18 + insets.left, paddingRight: 18 + insets.right, gap: 18, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" }}>
      <Row><Logo height={42} /><View style={{ flex: 1 }} /><LanguagePicker color={c.text} borderColor={c.line} backgroundColor={c.surface}/><IconButton plain icon={dark ? Sun : Moon} label={_t("m_88dddd11")} onPress={() => setTheme(dark ? "light" : "dark")} /></Row>
      <View accessibilityRole="header" accessible accessibilityLabel={_t("m_847c8b20")}>
        <T kind="h1" style={{ fontSize: 34, lineHeight: 42 }}>{_t("m_64b316ae")}</T>
        <T kind="h1" style={{ fontSize: 34, lineHeight: 42 }}>{_t("m_154fc9df")}</T>
      </View>
      <T>{_t("m_89d1210f")}</T>
      <Login />
      <Row gap={6}><LockKeyhole size={15} color={c.muted} /><T kind="small">{_t("m_755e1f47")}</T></Row>
      <Image accessibilityLabel={_t("app.coupeArt")} source={require("@assets/skyline.jpg")} resizeMode="contain" style={{ width: "100%", height: undefined, aspectRatio: 1, maxHeight: 460, borderRadius: radius.l, alignSelf: "center" }} />
      <Button title={_t("m_c15fabd0")} onPress={() => router.push("/explore")} />
      <T kind="h2">{_t("m_332510a8")}</T>
      {features.map(([icon, title, text]) => <Info key={title} icon={icon} title={title} text={text} />)}
      <T kind="h2">{_t("m_756266a2")}</T>
      <Row gap={12}>
        <View style={{ flex: 1 }}><ScanArtwork type="Carded" label={_t("m_ba7e207f")} height={300} /></View>
        <View style={{ flex: 1 }}><ScanArtwork type="Loose" label={_t("m_b6d7d92e")} height={300} /></View>
      </Row>
      <T>{_t("m_6d5db916")}</T>
      {session?.mock ? <T kind="small">{_t("m_6cf568bb")}</T> : null}
      <T kind="h2">{_t("m_5941876c")}</T>
      {steps.map(([icon, title, text], i) => <Info key={title} icon={icon} title={_t("m_a5973844", {p0: i + 1, p1: _ui(title)})} text={text} />)}
      <Info icon={ShieldCheck} title={_t("m_e71ffe3a")} text={_t("m_cdb01830")} />
      <T kind="h2">{_t("m_85f8e99e")}</T>
      {faq.map(([q, a]) => <Disclosure key={q} title={_ui(q)}><T>{_ui(a)}</T></Disclosure>)}
      <Login />
      <Button kind="link" title={_t("m_570d662f")} onPress={() => router.push("/help")} />
      <LegalLinks />
      <T kind="small" style={{ textAlign: "center" }}>{_t("app.independence")}</T>
    </ScrollView>
    </View>
  );
}
