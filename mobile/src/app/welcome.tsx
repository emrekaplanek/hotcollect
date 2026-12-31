import { useRouter } from "expo-router";
import { CheckCheck, Heart, Layers, Library, LockKeyhole, type LucideIcon, Moon, ShieldCheck, Sun, TrendingUp } from "lucide-react-native";
import React from "react";
import { Image, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp, useColors } from "@/lib/state";
import { LegalLinks } from "@/screens/legal";
import { Disclosure } from "@/screens/saved-filters";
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
  const { session, signIn, signingIn, dark, setTheme } = useApp();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const Info = ({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) => <Row gap={14} style={{ alignItems: "flex-start" }}><Icon size={24} color={c.accentText} /><View style={{ flex: 1, gap: 4 }}><T kind="h3">{title}</T><T kind="muted">{text}</T></View></Row>;
  const Login = () => session?.google || session?.apple
    ? <View style={{ gap: 10 }}>
        {session.google ? <Button kind="primary" title="Google ile giriş yap" loading={signingIn} onPress={() => void signIn()} /> : null}
        <AppleButton />
      </View>
    : <Panel><T kind="strong">Giriş hazırlanıyor</T><T kind="muted">Google girişi için sunucu yapılandırması tamamlanmalı.</T></Panel>;
  return (
    <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32, paddingLeft: 18 + insets.left, paddingRight: 18 + insets.right, gap: 18, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" }}>
      <Row><Logo height={42} /><View style={{ flex: 1 }} /><IconButton plain icon={dark ? Sun : Moon} label="Temayı değiştir" onPress={() => setTheme(dark ? "light" : "dark")} /></Row>
      <View accessibilityRole="header" accessible accessibilityLabel="Küçük araçlar. Büyük bir tutku.">
        <T kind="h1" style={{ fontSize: 34, lineHeight: 42 }}>Küçük araçlar.</T>
        <T kind="h1" style={{ fontSize: 34, lineHeight: 42 }}>Büyük bir tutku.</T>
      </View>
      <T>Katalogda araç ara, fiziksel kopyalarını kaydet ve listelerini düzenle.</T>
      <Login />
      <Row gap={6}><LockKeyhole size={15} color={c.muted} /><T kind="small">Koleksiyonun sana özel kalır.</T></Row>
      <Image accessibilityLabel="Turuncu X-ışınlı Skyline R34 illüstrasyonu" source={require("@assets/skyline.jpg")} resizeMode="contain" style={{ width: "100%", height: undefined, aspectRatio: 1, maxHeight: 460, borderRadius: radius.l, alignSelf: "center" }} />
      <Button title="Topluluğu keşfet" onPress={() => router.push("/explore")} />
      <T kind="h2">Koleksiyon yönetimi</T>
      {features.map(([icon, title, text]) => <Info key={title} icon={icon} title={title} text={text} />)}
      <T kind="h2">Fotoğrafla tanıma</T>
      <Row gap={12}>
        <Image accessibilityLabel="Kartonetli araç" source={require("@assets/scan-carded.jpg")} resizeMode="contain" style={{ flex: 1, height: 190, borderRadius: radius.m }} />
        <Image accessibilityLabel="Kartonetsiz araç" source={require("@assets/scan-loose.jpg")} resizeMode="contain" style={{ flex: 1, height: 190, borderRadius: radius.m }} />
      </Row>
      <T>Kamera ya da galeriyle başla. Görsel çekim rehberleriyle aracını kadraja al; yapay zekâ gözlemlerini katalog adaylarıyla karşılaştır. Koleksiyonuna eklemeden önce son seçim her zaman sende.</T>
      {session?.mock ? <T kind="small">Görsel tanıma bu ortamda demo modunda; gerçek araç analizi etkin değil.</T> : null}
      <T kind="h2">Nasıl çalışır?</T>
      {steps.map(([icon, title, text], i) => <Info key={title} icon={icon} title={`${i + 1}. ${title}`} text={text} />)}
      <Info icon={ShieldCheck} title="Gizlilik" text="Kişisel fotoğrafların varsayılan olarak paylaşılmaz. Görsel analiz ve genel katalog fotoğrafı katkısı için izinleri sen yönetirsin." />
      <T kind="h2">Sık sorulan sorular</T>
      {faq.map(([q, a]) => <Disclosure key={q} title={q}><T>{a}</T></Disclosure>)}
      <Login />
      <Button kind="link" title="Yardım ve Gizlilik" onPress={() => router.push("/help")} />
      <LegalLinks />
      <T kind="small" style={{ textAlign: "center" }}>Bağımsız bir koleksiyon uygulaması.</T>
    </ScrollView>
  );
}
