import { type Href, useRouter } from "expo-router";
import { ArrowUpRight, ChevronLeft, ChevronRight, Heart, MessageCircle, Pause, Play, Sparkles, Users } from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, PanResponder, View } from "react-native";
import { query, type Row as Data } from "@/lib/api";
import { catalogRoute } from "@/lib/links";
import { useApp, useColors, useResource } from "@/lib/state";
import { accountKey, usePreference } from "@/lib/storage";
import { details } from "@/lib/tools";
import { Badge, Button, Empty, IconButton, Panel, Resource, Row, Section, T, Tap } from "@/ui/kit";
import { fonts, radius, useReducedMotion } from "@/ui/theme";
import { Avatar, RemoteImage, VehicleImage } from "@/ui/vehicle";

export function GettingStarted({ count, force = false }: { count?: number; force?: boolean }) {
  const { session } = useApp();
  const router = useRouter();
  const [dismissed, setDismissed, ready] = usePreference(accountKey(session?.publicId, "welcome"), false);
  if (!force && (!ready || count !== 0 || dismissed)) return null;
  const Step = ({ n, title, text, links }: { n: number; title: string; text: string; links: [string, string][] }) => (
    <View style={{ gap: 6 }}>
      <T kind="h3">{n}. {title}</T>
      <T>{text}</T>
      {session?.authenticated ? <Row wrap>{links.map(([label, to]) => <Button key={to} compact title={label} onPress={() => router.navigate(to as Href)} />)}</Row> : null}
    </View>
  );
  return (
    <Panel>
      <T kind="h2">Koleksiyonuna üç adımda başla</T>
      <T><T kind="strong">Çeşit</T>, katalogdaki belirli yıl, renk ve jant sürümüdür. <T kind="strong">Fiziksel kopya</T>, elindeki araçtır. Aynı çeşitten iki aracın varsa bir çeşit, iki fiziksel kopyan olur.</T>
      <Step n={1} title="Doğru çeşidi bul" text="Katalogda ara veya kartonetli/kartonetsiz aracının fotoğrafıyla başla. Benzer araçları karşılaştır." links={[["Kataloğu aç", "/catalog"], ["Fotoğrafla ara", "/scan"]]} />
      <Step n={2} title="Fiziksel kopyanı kaydet" text="Araç detayında “Koleksiyonuma Ekle”yi seç. Ambalaj, kondisyon ve alış bilgilerini doldur; bilmediklerini boş bırak." links={[["Koleksiyonum", "/collection"]]} />
      <Step n={3} title="İstek listeni oluştur" text="Almayı düşündüğün araçları listene ekle. Edindiğinde “Satın Aldım” ile fiziksel kopyanı kaydet." links={[["Listelerim", "/lists"]]} />
      {force ? null : <Button title="Rehberi kapat" onPress={() => setDismissed(true)} />}
      <T kind="small">Bu rehbere Diğer → Yardım ve Gizlilik üzerinden tekrar ulaşabilirsin.</T>
    </Panel>
  );
}

const YEAR = 2027;
const selections = [
  { label: "Super Treasure Hunt", short: "STH", tag: "Özel detayların peşinde", gold: true },
  { label: "Treasure Hunt", short: "TH", tag: "Küçük detay, büyük keşif", gold: false },
  { label: "Chase", short: "CHASE", tag: "Seçkinin farklı yüzü", gold: false },
];
export function HomeSpotlight() {
  const { revision, wish, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const reduced = useReducedMotion();
  const path = (rarity: string) => "/catalog?" + query({ year: YEAR, rarity, pageSize: 8 });
  const states = [useResource<Data>(path(selections[0].label), revision), useResource<Data>(path(selections[1].label), revision), useResource<Data>(path(selections[2].label), revision)];
  const slides = useMemo(() => states.flatMap((s, i) => (s.data?.items ?? []).map((item: Data) => ({ item, selection: selections[i] }))), [states[0].data, states[1].data, states[2].data]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = useRef(0);
  count.current = slides.length;
  useEffect(() => {
    if (slides.length < 2 || reduced || paused) return;
    const timer = setInterval(() => AppState.currentState === "active" && setIndex((i) => (i + 1) % slides.length), 5000);
    return () => clearInterval(timer);
  }, [slides.length, reduced, paused]);
  const move = (n: number) => setIndex((i) => (i + n + count.current) % Math.max(1, count.current));
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => Math.abs(g.dx) > 60 && move(g.dx < 0 ? 1 : -1),
  })).current;
  const at = slides.length ? index % slides.length : 0;
  const current = slides[at];
  if (!current)
    return (
      <Panel>
        <T kind="eyebrow">{YEAR} SEÇKİSİ</T>
        <T kind="h2">Keşfetmeye değer detaylar.</T>
        <T kind="muted">{states.some((s) => s.loading) ? "Vitrin hazırlanıyor…" : states.some((s) => s.error) ? "Vitrin şu anda yüklenemedi." : "Bu seçkide henüz katalog kaydı yok."}</T>
        <Button icon={ArrowUpRight} title={`${YEAR} kataloğuna göz at`} onPress={() => router.navigate(catalogRoute(`year=${YEAR}`) as Href)} />
      </Panel>
    );
  const { item, selection } = current;
  const v = item.catalog || {};
  const open = () => router.push(`/vehicle/${item.variant_id}`);
  return (
    <View {...pan.panHandlers} accessibilityLabel={`${YEAR} nadir araç vitrini`}>
      <Panel style={{ borderColor: selection.gold ? c.gold : c.line }}>
        <Row>
          <Sparkles size={15} color={c.accentText} />
          <T kind="eyebrow" style={{ flex: 1 }}>{YEAR} KATALOG SEÇKİSİ</T>
          <Button kind="link" title="Garaj istatistikleri" onPress={() => router.push("/stats")} />
        </Row>
        <Tap label={`${v.title || "Araç"} detayları`} onPress={open} style={{ aspectRatio: 16 / 10, backgroundColor: c.photo, borderRadius: radius.m, overflow: "hidden" }}><VehicleImage key={item.variant_id} item={item} /></Tap>
        <Row wrap gap={6}>
          <Badge tone={selection.gold ? "gold" : "accent"} text={selection.label} />
          {item.owned ? <Badge tone="owned" text="✓ Koleksiyonumda" /> : null}
        </Row>
        <View style={{ gap: 3, minHeight: 92 }}>
          <T kind="small">{selection.tag}</T>
          <T kind="h2">{v.title || "Katalog aracı"}</T>
          <T kind="muted">{details(v.series_name, v.body_color, v.wheel_types)}</T>
          {v.sku ? <T kind="small">{details(v.sku, v.series_index)}</T> : null}
        </View>
        <Row wrap>
          <Button kind="primary" icon={ArrowUpRight} title="Aracı keşfet" onPress={open} style={{ flexGrow: 1 }} />
          <Button icon={Heart} title="İstek listeme" disabled={busy} onPress={() => void wish(item)} style={{ flexGrow: 1 }} />
        </Row>
        <Row wrap style={{ justifyContent: "space-between" }}>
          <Row gap={6}>
            {selections.map((s, i) => {
              const first = slides.findIndex((x) => x.selection === s);
              return <Button key={s.short} compact title={`${s.short} ${states[i].data?.total ?? 0}`} label={`${s.label}, ${states[i].data?.total ?? 0} araç`} selected={selection === s} disabled={first < 0} onPress={() => setIndex(first)} />;
            })}
          </Row>
          <Row gap={2}>
            {reduced ? null : <IconButton plain icon={paused ? Play : Pause} label={paused ? "Otomatik geçişi başlat" : "Otomatik geçişi durdur"} onPress={() => setPaused(!paused)} />}
            <IconButton plain icon={ChevronLeft} label="Önceki vitrin aracı" disabled={slides.length < 2} onPress={() => move(-1)} />
            <T kind="small">{at + 1}/{slides.length}</T>
            <IconButton plain icon={ChevronRight} label="Sonraki vitrin aracı" disabled={slides.length < 2} onPress={() => move(1)} />
          </Row>
        </Row>
        <T kind="small">{YEAR} kataloğu kısmi; kayıtlar güncellendikçe vitrin değişir.</T>
      </Panel>
    </View>
  );
}

export function HomeCommunity() {
  const { revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const state = useResource<Data>("/community/content?latest=true&pageSize=3&page=1", revision);
  return (
    <Section title="Topluluktan" action="Tümünü gör" onAction={() => router.navigate("/community?tab=feed")}>
      <Resource state={state}>
        {(d) => d.items?.length ? d.items.map((p: Data) => (
          <Panel key={p.id}>
            <Tap disabled={!p.author_username} label={`${p.author_name || "Koleksiyoncu"} profili`} onPress={() => router.push(`/u/${encodeURIComponent(p.author_username)}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
              <Avatar name={p.author_name} picture={p.author_picture} size={36} />
              <T style={{ flex: 1, fontFamily: fonts.bold }}>{p.author_name || "Koleksiyoncu"}</T>
              <T kind="small">{new Date(p.created_at).toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}</T>
            </Tap>
            {p.has_image ? <RemoteImage path={`/community/content/${p.id}/image`} label={`${p.title} paylaşım fotoğrafı`} /> : null}
            <Tap label={`${p.title}. Sohbete katıl`} onPress={() => router.push(`/topic/${p.id}`)} style={{ gap: 6 }}>
              <T kind="h3">{p.title}</T>
              <T numberOfLines={4}>{p.body}</T>
              <Row><MessageCircle size={16} color={c.accentText} /><T kind="muted" color={c.accentText}>Sohbete katıl</T></Row>
            </Tap>
          </Panel>
        )) : <Empty icon={Users} title="Koleksiyon hikâyeleri burada buluşacak." text="Garajları keşfet veya kendi hikâyeni paylaş." action="Topluluğu keşfet" onAction={() => router.navigate("/community?tab=explore")} />}
      </Resource>
    </Section>
  );
}
