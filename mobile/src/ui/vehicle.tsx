import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { ArrowLeftRight, Check, Plus, Trash2 } from "lucide-react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { AppState, type ImageStyle, type StyleProp, useWindowDimensions, View, type ViewStyle } from "react-native";
import { apiImage, request, type Row as Data } from "@/lib/api";
import { swatch } from "@/lib/body-color";
import { useApp, useColors } from "@/lib/state";
import { initials } from "@/lib/tools";
import { Badge, Button, IconButton, Row, T, Tap } from "./kit";
import { fonts, radius } from "./theme";

const HASH = /^[a-f0-9]{64}$/;
export const placeholder = require("@assets/vehicle.png");

/* One lookup per batch of mounted cards; only missing images are asked again. */
const pending = new Map<string, Set<(hash: string) => void>>();
let timer: ReturnType<typeof setTimeout> | undefined;
function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(lookup, delay);
}
async function lookup() {
  if (!pending.size) return;
  schedule(30_000);
  if (AppState.currentState === "background") return;
  const ids = [...pending.keys()];
  for (let start = 0; start < ids.length; start += 100) {
    try {
      const data = await request<Record<string, string | null>>("/local-images/lookup", ids.slice(start, start + 100));
      for (const [id, hash] of Object.entries(data)) if (hash && HASH.test(hash)) pending.get(id)?.forEach((set) => set(hash));
    } catch {
      // The optional image archive may be offline.
    }
  }
}
export const galleryPaths = (id: string, hashes: unknown): string[] =>
  Array.isArray(hashes) ? [...new Set(hashes)].filter((h): h is string => typeof h === "string" && HASH.test(h)).map((h) => `/local-images/${id}/${h}`) : [];

/** Product photos have a white backdrop; multiplying blends it into the display colour. */
export function PhotoStage({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <View style={[{ width: "100%", height: "100%", backgroundColor: c.photo, isolation: "isolate" }, style]}>
      <View style={{ flex: 1, mixBlendMode: "multiply" }}>{children}</View>
    </View>
  );
}
/** Body colour as a dot. The colour name always stands next to it. */
export function ColorDot({ name, size = 13 }: { name: unknown; size?: number }) {
  useHCTranslation(["common"]);

  const { dark } = useApp();
  const [first, second = first] = swatch(name);
  if (!first) return null;
  return (
    <View importantForAccessibility="no" style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", flexDirection: "row", transform: [{ rotate: "45deg" }], borderWidth: 1, borderColor: dark ? "#7d828b" : "rgba(128,132,138,0.6)" }}>
      <View style={{ flex: 1, backgroundColor: first }} />
      <View style={{ flex: 1, backgroundColor: second }} />
    </View>
  );
}
export const BodyColor = ({ name, kind = "muted" }: { name: unknown; kind?: "muted" | "body" }) => {
  useHCTranslation(["common"]);

  const c = useColors();
  return <Row gap={7}><ColorDot name={name} /><T kind={kind} color={c.text} style={{ flexShrink: 1 }}>{String(name || _t("m_448613cd"))}</T></Row>;
};

/** Approved photo, then the local catalog image, then a drawing that is labelled as one. */
export function VehicleImage({ item, style, publicView = false }: { item: Data; style?: StyleProp<ImageStyle>; publicView?: boolean }) {
  useHCTranslation(["common"]);

  const { session } = useApp();
  const c = useColors();
  const guest = publicView || !session?.authenticated;
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [found, setFound] = useState<{ id: string; hash: string } | null>(null);
  const [retry, setRetry] = useState(false);
  const id = guest ? undefined : (item.variant_id as string | undefined)?.toLowerCase();
  const usePhoto = item.photo_id && failedPhoto !== item.photo_id;
  const hash = found && found.id === id ? found.hash : null;
  useEffect(() => {
    if (usePhoto || hash || !id) return;
    const set = (value: string) => setFound({ id, hash: value });
    const listeners = pending.get(id) ?? new Set();
    pending.set(id, listeners.add(set));
    if (!retry) schedule(20);
    else if (pending.size === 1) schedule(30_000);
    return () => {
      listeners.delete(set);
      if (!listeners.size) pending.delete(id);
      if (!pending.size) clearTimeout(timer);
    };
  }, [id, hash, usePhoto, retry]);
  const title = item.catalog?.title || item.title || _t("m_8babf632");
  const fill: StyleProp<ImageStyle> = [{ width: "100%", height: "100%" }, style];
  if (usePhoto)
    return <PhotoStage><Image accessibilityLabel={_t("m_8479e1f6", {p0: title})} style={fill} contentFit="contain" transition={150} recyclingKey={item.photo_id} cachePolicy="memory"
      source={apiImage(`${guest ? "/community" : ""}/photos/${item.photo_id}`)} onError={() => setFailedPhoto(item.photo_id)} /></PhotoStage>;
  if (hash)
    return <PhotoStage><Image accessibilityLabel={_t("m_ff5a1823", {p0: title})} style={fill} contentFit="contain" transition={150} recyclingKey={hash} cachePolicy="memory-disk"
      source={apiImage(`/local-images/${id}/${hash}`)} onError={() => (setRetry(true), setFound(null))} /></PhotoStage>;
  return (
    <View accessible accessibilityLabel={_t("m_ef270407")} style={{ width: "100%", height: "100%", backgroundColor: c.photo }}>
      <Image source={_ui(placeholder)} style={[fill, { opacity: 0.55 }]} contentFit="contain" />
      <T kind="small" color={c.photoInk} style={{ position: "absolute", bottom: 4, alignSelf: "center" }}>{_t("m_2bd02a45")}</T>
    </View>
  );
}
/** Photo, name, body colour, year and series. Main actions first, tools below them, removal last. */
export function VehicleCard({ item, collect, pickList, extra, remove, wide, onOpen }: {
  item: Data; collect?: boolean; pickList?: boolean; extra?: React.ReactNode; remove?: { label: string; onPress: () => void; disabled?: boolean }; wide?: boolean; onOpen?: () => void;
}) {
  useHCTranslation(["common"]);

  const c = useColors();
  const router = useRouter();
  const app = useApp();
  const { fontScale } = useWindowDimensions();
  const v = item.catalog || {};
  const owned = item.owned || item.quantity;
  const compared = app.comparisonIds.includes(item.variant_id);
  // A full-width card has room for every action on one line, unless the text is very large.
  const line = !!wide && fontScale <= 1.3;
  const summary = [v.title || _t("m_b2e05a90"), v.oem, v.release_year, v.series_name, v.body_color, v.rarity, owned ? _t("m_da08cfed") + (item.quantity ? ", " + _t("count.pieces", {p0: item.quantity}) : "") : ""].filter(Boolean).join(", ");
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, borderRadius: radius.m, borderWidth: 1, borderColor: c.line, overflow: "hidden" }}>
      <Tap label={_t("m_5b803c54", {p0: summary})} onPress={onOpen ?? (() => router.push(`/vehicle/${item.variant_id}`))} style={wide ? { flexDirection: "row" } : { flex: 1 }}>
        <View style={[{ backgroundColor: c.photo, padding: 6 }, wide ? { width: 132, minHeight: 108 } : { aspectRatio: 1.4 }]}>
          {/* Absolute, so the photo follows the row height instead of stretching it. */}
          <View style={wide ? { position: "absolute", top: 6, bottom: 6, left: 6, right: 6 } : { flex: 1 }}><VehicleImage item={item} /></View>
          {owned ? <View style={{ position: "absolute", top: 8, right: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: c.owned, borderWidth: 2, borderColor: "#ffffff", alignItems: "center", justifyContent: "center" }}><Check size={14} strokeWidth={3.5} color="#ffffff" /></View> : null}
          {v.rarity && !wide ? <View style={{ position: "absolute", top: 8, left: 8, right: owned ? 40 : 8 }}><Badge text={String(v.rarity)} tone={v.rarity === "Super Treasure Hunt" ? "gold" : "accent"} /></View> : null}
        </View>
        <View style={{ padding: 12, paddingBottom: 10, gap: 4, flexShrink: 1, flexGrow: 1 }}>
          <T kind="h3">{v.title || _t("m_b2e05a90")}</T>
          <BodyColor name={v.body_color} />
          <T kind="small">{[v.release_year ?? _t("m_f621e557"), v.series_name || _t("m_cc834a5e")].join(", ")}</T>
          {v.rarity && wide ? <Badge text={String(v.rarity)} tone={v.rarity === "Super Treasure Hunt" ? "gold" : "accent"} /> : null}
        </View>
      </Tap>
      <View style={[{ padding: 8, paddingTop: wide ? 8 : 0, gap: 6 }, line && { flexDirection: "row", alignItems: "flex-end", gap: 4 }]}>
        {line && extra ? <View style={{ flex: 1 }}>{extra}</View> : extra}
        <Row gap={4} wrap={!line}>
          {collect ? <Button kind="primary" compact title={_t("m_9c45e5e6")} label={_t("m_9b637590", {p0: v.title || _t("m_8babf632"), p1: owned ? _t("m_bff78b7d") : _t("m_270b391d")})} onPress={() => app.collect(item)} style={{ flexGrow: 1, flexBasis: 44 * Math.max(1, fontScale), paddingHorizontal: 4 }} /> : null}
          <IconButton plain icon={ArrowLeftRight} size={18} selected={compared} label={_t("m_9b637590", {p0: v.title || _t("m_8babf632"), p1: compared ? _t("m_ce1369b5") : _t("m_a67cc36d")})} onPress={() => app.toggleComparison(item.variant_id)} style={compared ? { backgroundColor: c.accentSoft } : undefined} />
          {pickList ? <IconButton icon={Plus} size={19} label={_t("m_19f391fd", {p0: v.title || _t("m_8babf632")})} onPress={() => app.chooseList(item)} /> : null}
          {remove ? <IconButton plain icon={Trash2} size={18} color={c.muted} label={_ui(remove.label)} disabled={remove.disabled} onPress={remove.onPress} style={{ marginLeft: "auto" }} /> : null}
        </Row>
      </View>
    </View>
  );
}
export function Avatar({ name, picture, size = 44 }: { name?: string | null; picture?: string | null; size?: number }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.accentSoft, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {picture && failed !== picture
        ? <Image source={{ uri: picture }} style={{ width: size, height: size }} onError={() => setFailed(picture)} />
        : <T allowFontScaling={false} color={c.accentText} style={{ fontFamily: fonts.bold, fontSize: size * 0.36, lineHeight: size * 0.5 }}>{initials(name) || "K"}</T>}
    </View>
  );
}
export function RemoteImage({ path, label, ratio = 4 / 3, fit = "contain" }: { path: string; label: string; ratio?: number; fit?: "contain" | "cover" }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const [failed, setFailed] = useState(false);
  if (failed) return <T kind="muted">{_t("m_257365d6")}</T>;
  return <Image accessibilityLabel={_ui(label)} source={apiImage(path)} contentFit={fit} cachePolicy="memory" transition={150} onError={() => setFailed(true)} style={{ width: "100%", aspectRatio: ratio, borderRadius: radius.m, backgroundColor: c.photo }} />;
}
