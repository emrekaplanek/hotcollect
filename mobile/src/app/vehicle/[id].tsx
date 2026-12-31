import { t as _t, ui as _ui, metadata } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { ArrowLeftRight, Camera, Car, Check, ChevronLeft, ChevronRight, PencilLine, Plus, Share2 } from "lucide-react-native";
import { Image } from "expo-image";
import React, { useEffect, useRef, useState } from "react";
import { AppState, FlatList, Share, View } from "react-native";
import { AdSlot } from "@/lib/ads";
import { apiImage, request, type Row as Data } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { collectionRoute } from "@/lib/links";
import { useApp, useColors, useResource } from "@/lib/state";
import { SPEC_GROUPS, has } from "@/lib/tools";
import { CatalogChangeRequest, PhotoContribution, PhotoReport } from "@/ui/forms";
import { Badge, Button, IconButton, Panel, Resource, Row, Screen, T, Tap } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";
import { BodyColor, galleryPaths, PhotoStage, placeholder } from "@/ui/vehicle";

function Gallery({ item, onReport }: { item: Data; onReport: (photoId: string) => void }) {
  useHCTranslation(["common"]);

  const c = useColors();
  // The approved cover comes first, then the other approved photos of this vehicle.
  const approved = [item.photo_id, ...(item.gallery ?? [])].filter(Boolean).map((p: string) => `/photos/${p}`);
  const [local, setLocal] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [width, setWidth] = useState(0);
  const list = useRef<FlatList<string>>(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        if (AppState.currentState === "active") setLocal(galleryPaths(item.variant_id, await request(`/local-images/gallery/${item.variant_id}`, undefined, undefined, controller.signal)));
      } catch {
        // Keep the current images when the optional archive is unavailable.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 30_000);
      }
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [item.variant_id]);
  const photos = [...approved, ...local].filter((p) => !failed.includes(p));
  const at = Math.min(index, Math.max(0, photos.length - 1));
  const move = (delta: number) => {
    const next = (at + delta + photos.length) % photos.length;
    setIndex(next);
    list.current?.scrollToOffset({ offset: next * width, animated: true });
  };
  return (
    <View style={{ gap: 8 }}>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ aspectRatio: 4 / 3, backgroundColor: c.photo, borderRadius: radius.l, overflow: "hidden" }}>
        {photos.length && width ? (
          <FlatList ref={list} horizontal pagingEnabled data={photos} keyExtractor={(p) => p} showsHorizontalScrollIndicator={false} initialNumToRender={1} windowSize={3}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
            renderItem={({ item: path, index: i }) => (
              <PhotoStage style={{ width }}><Image source={apiImage(path)} style={{ width, height: "100%" }} contentFit="contain" transition={150} cachePolicy={approved.includes(path) ? "memory" : "memory-disk"}
                accessibilityLabel={_t("m_150b1d87", {p0: item.catalog.title, p1: i + 1})} onError={() => setFailed((f) => [...f, path])} /></PhotoStage>
            )} />
        ) : (
          <View accessible accessibilityLabel={_t("m_ef270407")} style={{ flex: 1 }}>
            <Image source={_ui(placeholder)} style={{ flex: 1, opacity: 0.55 }} contentFit="contain" />
            <T kind="small" color={c.photoInk} style={{ position: "absolute", bottom: 8, alignSelf: "center" }}>{_t("m_2bd02a45")}</T>
          </View>
        )}
        {item.catalog.rarity ? <View style={{ position: "absolute", top: 10, left: 10 }}><Badge tone="gold" text={String(item.catalog.rarity)} /></View> : null}
      </View>
      {photos.length > 1 ? (
        <Row style={{ justifyContent: "center" }} gap={16}>
          <IconButton icon={ChevronLeft} label={_t("m_46c9d647")} onPress={() => move(-1)} />
          <T kind="muted" accessibilityLiveRegion="polite">{at + 1} / {photos.length}</T>
          <IconButton icon={ChevronRight} label={_t("m_09974ec2")} onPress={() => move(1)} />
        </Row>
      ) : null}
      {approved.includes(photos[at]) ? <Button kind="link" title={_t("m_272af07b")} onPress={() => onReport(photos[at].slice("/photos/".length))} /> : null}
    </View>
  );
}
export default function Detail() {
  useHCTranslation(["common"]);

  const { id } = useLocalSearchParams<{ id: string }>();
  const { revision, collect, chooseList, comparisonIds, toggleComparison } = useApp();
  const c = useColors();
  const router = useRouter();
  const state = useResource<Data>(`/catalog/${encodeURIComponent(id)}`, revision);
  const [reported, setReported] = useState("");
  const [sheet, setSheet] = useState<"" | "contribute" | "suggest" | "report">("");
  return (
    <Screen>
      <Resource state={state} rows={4}>
        {(item) => {
          const v = item.catalog as Data;
          const copies = Number(item.owned_copies) || 0;
          return (
            <>
              <Gallery key={item.variant_id} item={item} onReport={(photo) => (setReported(photo), setSheet("report"))} />
              <View style={{ gap: 8 }}>
                <T kind="strong" color={c.accentText}>{v.oem || _t("m_8de9895d")}, {v.release_year ?? _t("m_f53941b7")}</T>
                <T kind="h1">{v.title}</T>
                {item.owned ? (
                  <Tap label={copies ? _t("m_6317999d", {p0: copies}) : _t("m_ea85f7eb")} onPress={() => router.navigate(collectionRoute("q=" + encodeURIComponent(v.title || "")) as Href)}
                    style={{ flexDirection: "row", alignSelf: "flex-start", alignItems: "center", gap: 6, backgroundColor: c.owned, borderRadius: 18, paddingHorizontal: 12, minHeight: 36 }}>
                    <Check size={16} color="#ffffff" strokeWidth={3} />
                    <T kind="muted" color="#ffffff" style={{ fontFamily: fonts.bold }}>{_t("m_49d48704")}{copies > 1 ? ` · ${copies}` : ""}</T>
                  </Tap>
                ) : null}
                <Row wrap gap={6}>
                  {v.body_color ? <View style={{ backgroundColor: c.hover, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}><BodyColor name={v.body_color} /></View> : null}
                  {[v.series_name, v.scale].filter(Boolean).map((x) => <Badge key={String(x)} text={String(x)} />)}
                  {v.rarity ? <Badge tone="gold" text={String(v.rarity)} /> : null}
                </Row>
              </View>
              <View style={{ gap: 10 }}>
                <Button kind="primary" icon={Car} title={item.owned ? _t("m_096a9934") : _t("m_e3300f5d")} onPress={() => collect(item)} />
                <Row>
                  <Button icon={Plus} title={_t("m_b530f451")} onPress={() => chooseList(item)} style={{ flex: 1 }} />
                  <IconButton icon={ArrowLeftRight} selected={comparisonIds.includes(item.variant_id)} label={comparisonIds.includes(item.variant_id) ? _t("m_f8658355") : _t("m_fdff6b0d")} onPress={() => toggleComparison(item.variant_id)} />
                  <IconButton icon={Share2} label={_t("m_5f78425d")} onPress={() => void Share.share({ message: `${v.title || _t("m_70f2b848")}\n${API_URL}/#vehicle/${item.variant_id}` })} />
                </Row>
              </View>
              {SPEC_GROUPS.map(([title, fields]) => {
                const present = fields.filter(([, key]) => has(v, key));
                if (!present.length) return null;
                return (
                  <Panel key={title} style={{ gap: 0 }}>
                    <T kind="h3" style={{ marginBottom: 6 }}>{_ui(title)}</T>
                    {present.map(([label, key]) => (
                      <Row key={key} gap={16} style={{ justifyContent: "space-between", alignItems: "flex-start", paddingVertical: 9, borderTopWidth: 1, borderTopColor: c.line }}>
                        <T kind="muted" style={{ flex: 1 }}>{_ui(label)}</T>
                        <T kind="muted" color={v[key] == null || v[key] === "" ? c.muted : c.text} style={{ flex: 1.3, textAlign: "right", fontFamily: fonts.medium }}>{v[key] === null ? _ui("Bilinmiyor") : v[key] === "" ? _t("m_b0c9b193") : String(metadata(key.includes("color")?"color":key==="segment"?"vehicle-type":"",v[key]))}</T>
                      </Row>
                    ))}
                  </Panel>
                );
              })}
              <AdSlot placement="detail" />
              <Panel>
                <Row><Camera size={20} color={c.accentText} /><T kind="h3" style={{ flex: 1 }}>{_t("m_5f362d78")}</T></Row>
                <T kind="muted">{item.contribution_reserved ? _t("m_71c405de") : _t("m_cc891d28")}</T>
                {item.contribution_reserved ? null : <Button title={_t("m_63bb99c8")} onPress={() => setSheet("contribute")} />}
              </Panel>
              <Panel>
                <Row><PencilLine size={20} color={c.accentText} /><T kind="h3" style={{ flex: 1 }}>{_t("m_8a56ff18")}</T></Row>
                <T kind="muted">{item.change_pending ? _t("m_6cae179e") : _t("m_188ea19e")}</T>
                {item.change_pending ? null : <Button title={_t("m_481c2ba6")} onPress={() => setSheet("suggest")} />}
              </Panel>
              {sheet === "contribute" ? <PhotoContribution variantId={item.variant_id} catalog={v} close={() => setSheet("")} /> : null}
              {sheet === "suggest" ? <CatalogChangeRequest variantId={item.variant_id} catalog={v} close={() => setSheet("")} /> : null}
              {sheet === "report" ? <PhotoReport photoId={reported} close={() => setSheet("")} /> : null}
            </>
          );
        }}
      </Resource>
    </Screen>
  );
}
