import { t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { type Href, useLocalSearchParams, useRouter } from "expo-router";
import { Plus, Settings, Share2, SlidersHorizontal } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { AdSlot } from "@/lib/ads";
import { query, request, type Row as Data } from "@/lib/api";
import { collectionChips, encodeFilters, type Filters, pickCollection } from "@/lib/filters";
import { parseQuery } from "@/lib/links";
import { useApp, useResource } from "@/lib/state";
import { BulkCollection, Copies } from "@/screens/copies";
import { FacetFields } from "@/screens/facets";
import { PostComposer } from "@/screens/composer";
import { SavedFilters } from "@/screens/saved-filters";
import { CollectionSeries } from "@/screens/series";
import { ListButtons } from "@/ui/forms";
import { Button, Check2, Chips, Empty, Field, IconButton, opts, Row, Screen, SearchBox, Segments, Select, Sheet, T } from "@/ui/kit";
import { usePageSize, VehicleList } from "@/ui/list";
import { VehicleCard } from "@/ui/vehicle";

const PACK = opts([["", "Tüm ambalajlar"], ["Carded", "Kartonetli"], ["Loose", "Kartonetsiz"], ["Unknown", "Ambalaj bilinmiyor"]]);
const start = (text = "") => {
  const all = parseQuery(text);
  const { q = "", ...filters } = pickCollection(all);
  return { term: q, filters: filters as Filters, page: 1, view: all.view === "series" ? "series" : "cards" };
};
export default function Collection() {
  useHCTranslation(["common"]);

  const { f, k } = useLocalSearchParams<{ f?: string; k?: string }>();
  const { revision, act, busy } = useApp();
  const router = useRouter();
  const [state, set] = useState(() => start(f));
  const [q, setQ] = useState(state.term);
  const [size, setSize, sizeReady] = usePageSize();
  const [drawer, setDrawer] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selection, setSelection] = useState<Data[]>([]);
  const [sheet, setSheet] = useState<{ kind: "copies" | "drop" | "move" | "share" | "list" | "edit"; item?: Data } | null>(null);
  const apply = (text: string) => {
    const next = start(text);
    set(next);
    setQ(next.term);
  };
  const [link, setLink] = useState(k);
  if (k !== link) {
    setLink(k);
    apply(f ?? "");
  }
  useEffect(() => {
    if (q === state.term) return;
    const timer = setTimeout(() => set((s) => ({ ...s, term: q, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const { filters, term, page, view } = state;
  const setFilters = (next: Filters) => set((s) => ({ ...s, filters: next, page: 1 }));
  const change = (key: string, value: string) => {
    const { [key]: _, ...rest } = filters;
    setFilters(value ? { ...rest, [key]: value } : rest);
  };
  const clear = () => (setQ(""), set((s) => ({ ...s, filters: {}, term: "", page: 1 })));
  useEffect(() => setSelection([]), [term, JSON.stringify(filters), page, size, revision, selecting]);
  const data = useResource<Data>(view !== "series" && sizeReady ? "/collection?" + query({ ...filters, q: term, page, pageSize: size }) : null, revision);
  const facets = useResource<Data>("/collection/facets", revision);
  const chips = [
    ...collectionChips(filters).map((c) => ({ id: c.id, label: c.label, remove: () => setFilters(c.without) })),
    ...(term ? [{ id: "q", label: `Arama: ${term}`, remove: () => (setQ(""), set((s) => ({ ...s, term: "", page: 1 }))) }] : []),
  ];
  const active = chips.length - (term ? 1 : 0);
  const items: Data[] = data.data?.items ?? [];
  const close = () => setSheet(null);
  const views = <Segments label={_t("m_2059a0db")} value={view} onChange={(v) => (set((s) => ({ ...s, view: v })), v === "series" && setSelecting(false))} items={[["cards", _t("m_a66dde37")], ["table", _t("m_fbe2c98c")], ["series", _t("m_26ca305d")]]} />;
  const title = (
    <Row>
      <T kind="h1" style={{ flex: 1 }}>{_t("m_6ec6d0bb")}</T>
      <IconButton icon={Settings} label={_t("m_81252655")} onPress={() => router.push("/garage-settings")} />
      <IconButton icon={Plus} label={_t("m_b1bf17e1")} onPress={() => router.navigate("/catalog")} />
    </Row>
  );
  if (view === "series") return <Screen>{title}{views}<CollectionSeries showEmpty /></Screen>;
  const header = (
    <>
      {title}
      {views}
      <SearchBox label={_t("m_3d6f395a")} placeholder={_t("m_1e1cf802")} value={q} onChange={setQ} />
      <Row>
        <Button compact icon={SlidersHorizontal} title={active ? _t("m_2f41b483", {p0: active}) : _t("m_8c12fa94")} onPress={() => setDrawer(true)} style={{ flex: 1 }} />
        <Button compact title={selecting ? _t("m_6c45d292") : _t("m_aeea0c08")} selected={selecting} onPress={() => setSelecting(!selecting)} style={{ flex: 1 }} />
      </Row>
      <Chips items={chips} clear={clear} />
      <SavedFilters page="collection" query={encodeFilters({ ...filters, ...(term ? { q: term } : {}) })} active={!!chips.length} apply={apply} />
      {selecting && items.length ? (
        <View style={{ gap: 8 }}>
          <Check2 label={_t("m_eab858a6", {p0: selection.length})} value={selection.length === items.length} onChange={(on) => setSelection(on ? items : [])} />
          <Row>
            <Button title={_t("m_6a60916d")} disabled={!selection.length || busy} onPress={() => setSheet({ kind: "list" })} style={{ flex: 1 }} />
            <Button title={_t("m_dbfbd5fb")} disabled={!selection.length || busy} onPress={() => setSheet({ kind: "edit" })} style={{ flex: 1 }} />
          </Row>
        </View>
      ) : null}
    </>
  );
  const item = sheet?.item;
  return (
    <>
      <VehicleList state={data} header={header} footer={<AdSlot placement="collection" />} id={(i) => i.id} single={view === "table"} page={page} setPage={(p) => set((s) => ({ ...s, page: p }))} size={size} setSize={setSize}
        empty={chips.length
          ? <Empty title={_t("m_1c6ce95a")} text={_t("m_18978f44")} action={_t("m_590de38c")} onAction={clear} />
          : <Empty title={_t("m_e2553452")} text={_t("m_fd40603c")} action={_t("m_d188e0e9")} onAction={() => router.navigate("/scan")} />}
        render={(i) => (
          <VehicleCard item={i} pickList wide={view === "table"} remove={{ label: _t("m_1f44ccc4", {p0: i.catalog.title}), disabled: busy, onPress: () => setSheet({ kind: "drop", item: i }) }} extra={
            <View style={{ gap: 6 }}>
              {selecting ? <Check2 label={_t("m_99b0bd86")} value={selection.some((s) => s.id === i.id)} onChange={(on) => setSelection((old) => (on ? [...old, i] : old.filter((s) => s.id !== i.id)))} /> : null}
              {i.matching_quantity != null && i.matching_quantity !== i.quantity ? <T kind="small">{_t("m_7c575931", {p0: i.matching_quantity, p1: i.quantity})}</T> : null}
              <Row gap={4}>
                <Button compact title={_t("m_0c678525", {p0: i.quantity})} label={_t("m_ce4c9187", {p0: i.catalog.title, p1: i.quantity})} onPress={() => setSheet({ kind: "copies", item: i })} style={{ flex: 1, paddingHorizontal: 4 }} />
                <IconButton plain icon={Share2} size={18} label={_t("m_edf67236", {p0: i.catalog.title})} onPress={() => setSheet({ kind: "share", item: i })} />
              </Row>
            </View>
          } />
        )} />
      {drawer ? (
        <Sheet title={_t("m_243abadb")} close={() => setDrawer(false)}>
          <Select label={_t("m_4a20ff45")} options={PACK} value={filters.packaging || ""} onChange={(v) => change("packaging", v)} />
          <FacetFields single facets={{ ...facets.data, rarity: [{ value: "rare" }, ...(facets.data?.rarity ?? [])] }} filters={filters} change={change} />
          <Field label={_t("m_8285e8fa")} placeholder={_t("m_570f483e")} value={filters.model || ""} onChangeText={(v) => change("model", v)} />
          <Button title={_t("m_6f69e83d")} onPress={() => setFilters(Object.fromEntries(Object.entries(filters).filter(([key]) => ["stat", "value", "missing", "scopeYear", "scopeSegment"].includes(key))))} />
          <Button kind="primary" title={_t("m_de27179e")} onPress={() => setDrawer(false)} />
        </Sheet>
      ) : null}
      {sheet?.kind === "copies" && item ? <Copies item={item} close={close} /> : null}
      {sheet?.kind === "share" && item ? <PostComposer variant={item.variant_id} close={close} /> : null}
      {sheet?.kind === "list" || sheet?.kind === "edit" ? <BulkCollection items={selection} mode={sheet.kind} close={close} done={() => (close(), setSelection([]))} /> : null}
      {sheet?.kind === "drop" && item ? (
        <Sheet title={_t("m_5ebc9ed4")} close={close}>
          <T><T kind="strong">{item.catalog.title}</T>{" "}{_t("m_d94afee4")}{" "}{item.quantity > 1 ? _t("m_e0e5aead", {p0: item.quantity}) : _t("m_1251774f")}{" "}{_t("m_ff94e09b")}</T>
          <Button kind="danger" title={_t("m_35a53c46")} loading={busy} onPress={async () => (await act(() => request(`/collection/${item.id}`, undefined, "DELETE"), _t("m_bcd8960e"))) && close()} />
          <Button title={_t("m_8e8ca5f4")} disabled={busy} onPress={() => setSheet({ kind: "move", item })} />
        </Sheet>
      ) : null}
      {sheet?.kind === "move" && item ? (
        <Sheet title={_t("m_299369e1")} close={close}>
          <T><T kind="strong">{item.catalog.title}</T>{" "}{_t("m_f51d13e2")}</T>
          <ListButtons choose={async (l) => (await act(() => request(`/collection/${item.id}/move`, { targetListId: l.id }), _t("m_2ad2e81f", {p0: l.name}))) && close()} />
          <Button kind="link" title={_t("m_67bb59e8")} onPress={() => (close(), router.push("/lists" as Href))} />
        </Sheet>
      ) : null}
    </>
  );
}
