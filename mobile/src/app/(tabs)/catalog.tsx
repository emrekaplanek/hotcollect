import { t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { useLocalSearchParams } from "expo-router";
import { Shuffle, SlidersHorizontal } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { AdSlot } from "@/lib/ads";
import { query, type Row as Data } from "@/lib/api";
import { catalogParams, cleanCatalogFilters, encodeFilters, MULTI, newSeed, SEP, splitValues } from "@/lib/filters";
import { parseQuery } from "@/lib/links";
import { useApp, useResource } from "@/lib/state";
import { number } from "@/lib/tools";
import { FacetFields } from "@/screens/facets";
import { MissingVehicle } from "@/screens/missing";
import { SavedFilters } from "@/screens/saved-filters";
import { Button, Chips, Empty, Field, Heading, IconButton, opts, Row, SearchBox, Select, Sheet, Toggle } from "@/ui/kit";
import { usePageSize, VehicleList } from "@/ui/list";
import { VehicleCard } from "@/ui/vehicle";

const SORTS = opts([["random", "Karışık"], ["name", "Model adına göre"], ["year", "Çıkış yılına göre"], ["brand", "Markaya göre"]]);
const OWNED = opts([["", "Tümü"], ["yes", "Koleksiyonumda"], ["no", "Koleksiyonumda değil"]]);
const chipText = (v: string) => ({ true: _t("m_d342ffb5"), yes: _t("m_49d48704"), no: _t("m_6854694d") })[v] ?? v;
const start = (text = "") => {
  const v = parseQuery(text);
  return { filters: cleanCatalogFilters(v), term: v.q ?? "", sort: SORTS.some((s) => s.value === v.sort) ? v.sort : "random", seed: v.seed || newSeed(), page: Math.max(1, Number(v.page) || 1) };
};
// One element for every render, so the list does not rebuild its separators.
const feed = <AdSlot placement="feed" />;
export default function Catalog() {
  useHCTranslation(["common"]);

  const { f, k } = useLocalSearchParams<{ f?: string; k?: string }>();
  const { revision, collect } = useApp();
  const [view, setView] = useState(() => start(f));
  const [q, setQ] = useState(view.term);
  const [size, setSize, sizeReady] = usePageSize();
  const [drawer, setDrawer] = useState(false);
  const apply = (text: string) => {
    const next = start(text);
    setView(next);
    setQ(next.term);
  };
  // A new link always replaces the current filters.
  const [link, setLink] = useState(k);
  if (k !== link) {
    setLink(k);
    apply(f ?? "");
  }
  useEffect(() => {
    if (q === view.term) return;
    const timer = setTimeout(() => setView((v) => ({ ...v, term: q, page: 1 })), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const change = (key: string, value: string) => setView((v) => ({ ...v, filters: cleanCatalogFilters({ ...v.filters, [key]: value }), page: 1 }));
  const { filters } = view;
  const state = useResource<Data>(sizeReady ? "/catalog?" + query(catalogParams({ ...view, pageSize: size })) : null, revision);
  const facets = useResource<Data>("/catalog/facets");
  const chips = Object.entries(filters).flatMap(([key, v]) => (MULTI.includes(key) ? splitValues(v) : [v]).map((one) => ({
    id: key + one, label: chipText(one), remove: () => change(key, MULTI.includes(key) ? splitValues(v).filter((x) => x !== one).join(SEP) : ""),
  })));
  // Large system text does not fit both controls on one line.
  const large = useWindowDimensions().fontScale > 1.3;
  const reset = () => (setQ(""), setView((v) => ({ ...v, filters: {}, term: "", page: 1 })));
  const header = (
    <>
      <Heading title={_t("m_d5d43710")} subtitle={_t("m_956d4607", {p0: state.data ? number(state.data.total) : "—"})} />
      <SearchBox label={_t("m_8d62f6e1")} placeholder={_t("m_adefd0d4")} value={q} onChange={setQ} />
      <Row style={large ? { flexDirection: "column", alignItems: "stretch" } : undefined}>
        <Button icon={SlidersHorizontal} title={chips.length ? _t("m_2f41b483", {p0: chips.length}) : _t("m_8c12fa94")} onPress={() => setDrawer(true)} style={large ? undefined : { flex: 1 }} />
        <Row style={large ? undefined : { flex: 1 }}>
          <SortSelect value={view.sort} onChange={(sort) => setView((v) => ({ ...v, sort, page: 1 }))} />
          {view.sort === "random" ? <IconButton icon={Shuffle} label={_t("m_57cc9b72")} onPress={() => setView((v) => ({ ...v, seed: newSeed(), page: 1 }))} /> : null}
        </Row>
      </Row>
      <Chips items={chips} clear={chips.length > 1 ? () => setView((v) => ({ ...v, filters: {}, page: 1 })) : undefined} />
      <SavedFilters page="catalog" query={encodeFilters({ ...filters, q: view.term, sort: view.sort })} active={!!chips.length || !!view.term} apply={apply} />
    </>
  );
  return (
    <>
      <VehicleList state={state} header={header} footer={<AdSlot placement="catalog" />} between={feed} page={view.page} setPage={(page) => setView((v) => ({ ...v, page }))} size={size} setSize={setSize}
        render={(item) => <VehicleCard item={item} collect pickList />}
        empty={<View>
          <Empty title={_t("m_f10b8afe")} text={_t("m_6946a988")} action={_t("m_8dce712b")} onAction={reset} />
          {view.term ? <MissingVehicle key={view.term} typed={view.term} /> : null}
        </View>} />
      {drawer ? (
        <Sheet title={_t("m_81edf93e")} close={() => setDrawer(false)}>
          <FacetFields facets={facets.data} filters={filters} change={change} />
          <Field label={_t("m_8285e8fa")} placeholder={_t("m_570f483e")} value={filters.model || ""} onChangeText={(v) => change("model", v)} />
          <Select label={_t("m_00e820d3")} options={OWNED} value={filters.owned || ""} onChange={(v) => change("owned", v)} />
          <Toggle label={_t("m_6a4ea07a")} value={filters.wishlist === "true"} onChange={(on) => change("wishlist", on ? "true" : "")} />
          <Button title={_t("m_6f69e83d")} onPress={() => setView((v) => ({ ...v, filters: {}, page: 1 }))} />
          <Button kind="primary" title={_t("m_de27179e")} onPress={() => setDrawer(false)} />
        </Sheet>
      ) : null}
    </>
  );
}
const SortSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <View style={{ flex: 1 }}><Select hideLabel label={_t("m_3daaae35")} options={SORTS} value={value} onChange={onChange} /></View>
);
