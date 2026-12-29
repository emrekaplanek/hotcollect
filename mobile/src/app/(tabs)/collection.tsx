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
  const views = <Segments label="Görünüm" value={view} onChange={(v) => (set((s) => ({ ...s, view: v })), v === "series" && setSelecting(false))} items={[["cards", "Kart"], ["table", "Liste"], ["series", "Serilerim"]]} />;
  const title = (
    <Row>
      <T kind="h1" style={{ flex: 1 }}>Koleksiyonum</T>
      <IconButton icon={Settings} label="Garaj ayarları" onPress={() => router.push("/garage-settings")} />
      <IconButton icon={Plus} label="Araç ekle" onPress={() => router.navigate("/catalog")} />
    </Row>
  );
  if (view === "series") return <Screen>{title}{views}<CollectionSeries showEmpty /></Screen>;
  const header = (
    <>
      {title}
      {views}
      <SearchBox label="Koleksiyonumda ara" placeholder="Garajında ara…" value={q} onChange={setQ} />
      <Row>
        <Button icon={SlidersHorizontal} title={active ? `Filtreler (${active})` : "Filtreler"} onPress={() => setDrawer(true)} style={{ flex: 1 }} />
        <Button title={selecting ? "Seçimi kapat" : "Toplu seçim"} selected={selecting} onPress={() => setSelecting(!selecting)} style={{ flex: 1 }} />
      </Row>
      <Chips items={chips} clear={clear} />
      <SavedFilters page="collection" query={encodeFilters({ ...filters, ...(term ? { q: term } : {}) })} active={!!chips.length} apply={apply} />
      {selecting && items.length ? (
        <View style={{ gap: 8 }}>
          <Check2 label={`Bu sayfadaki çeşitleri seç · ${selection.length} seçildi`} value={selection.length === items.length} onChange={(on) => setSelection(on ? items : [])} />
          <Row>
            <Button title="Listeye ekle" disabled={!selection.length || busy} onPress={() => setSheet({ kind: "list" })} style={{ flex: 1 }} />
            <Button title="Kopyaları düzenle" disabled={!selection.length || busy} onPress={() => setSheet({ kind: "edit" })} style={{ flex: 1 }} />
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
          ? <Empty title="Bu filtrede araç bulunamadı." text="Filtreyi kaldırarak tüm koleksiyonunu görebilirsin." action="Tüm filtreleri temizle" onAction={clear} />
          : <Empty title="Henüz araç yok." text="İlk aracını tara veya katalogdan bir çeşit seç." action="İlk Aracını Tara" onAction={() => router.navigate("/scan")} />}
        render={(i) => (
          <VehicleCard item={i} pickList wide={view === "table"} remove={{ label: `${i.catalog.title} koleksiyondan çıkar`, disabled: busy, onPress: () => setSheet({ kind: "drop", item: i }) }} extra={
            <View style={{ gap: 6 }}>
              {selecting ? <Check2 label="Seç" value={selection.some((s) => s.id === i.id)} onChange={(on) => setSelection((old) => (on ? [...old, i] : old.filter((s) => s.id !== i.id)))} /> : null}
              {i.matching_quantity != null && i.matching_quantity !== i.quantity ? <T kind="small">Bu filtrede {i.matching_quantity}/{i.quantity} kopya</T> : null}
              <Row gap={4}>
                <Button compact title={`Kopyalar · ${i.quantity}`} label={`${i.catalog.title} fiziksel kopyaları, ${i.quantity} adet`} onPress={() => setSheet({ kind: "copies", item: i })} style={{ flex: 1, paddingHorizontal: 4 }} />
                <IconButton plain icon={Share2} size={18} label={`${i.catalog.title} toplulukta paylaş`} onPress={() => setSheet({ kind: "share", item: i })} />
              </Row>
            </View>
          } />
        )} />
      {drawer ? (
        <Sheet title="Koleksiyonu Filtrele" close={() => setDrawer(false)}>
          <Select label="Ambalaj" options={PACK} value={filters.packaging || ""} onChange={(v) => change("packaging", v)} />
          <FacetFields single facets={{ ...facets.data, rarity: [{ value: "rare" }, ...(facets.data?.rarity ?? [])] }} filters={filters} change={change} />
          <Field label="Model" placeholder="Model adı" value={filters.model || ""} onChangeText={(v) => change("model", v)} />
          <Button title="Filtreleri Temizle" onPress={() => setFilters(Object.fromEntries(Object.entries(filters).filter(([key]) => ["stat", "value", "missing", "scopeYear", "scopeSegment"].includes(key))))} />
          <Button kind="primary" title="Sonuçları Göster" onPress={() => setDrawer(false)} />
        </Sheet>
      ) : null}
      {sheet?.kind === "copies" && item ? <Copies item={item} close={close} /> : null}
      {sheet?.kind === "share" && item ? <PostComposer variant={item.variant_id} close={close} /> : null}
      {sheet?.kind === "list" || sheet?.kind === "edit" ? <BulkCollection items={selection} mode={sheet.kind} close={close} done={() => (close(), setSelection([]))} /> : null}
      {sheet?.kind === "drop" && item ? (
        <Sheet title="Koleksiyondan çıkarılsın mı?" close={close}>
          <T><T kind="strong">{item.catalog.title}</T> koleksiyonundan çıkarılacak. {item.quantity > 1 ? `${item.quantity} fiziksel kopyanın` : "Fiziksel kopyanın"} bilgileri ve kişisel kopya fotoğrafları silinir. Katalog ve onaylanmış katalog fotoğrafları etkilenmez.</T>
          <Button kind="danger" title="Koleksiyondan Çıkar" loading={busy} onPress={async () => (await act(() => request(`/collection/${item.id}`, undefined, "DELETE"), "Koleksiyondan çıkarıldı.")) && close()} />
          <Button title="Bunun yerine bir listeye taşı" disabled={busy} onPress={() => setSheet({ kind: "move", item })} />
        </Sheet>
      ) : null}
      {sheet?.kind === "move" && item ? (
        <Sheet title="Listeye Taşı" close={close}>
          <T><T kind="strong">{item.catalog.title}</T> seçtiğin listeye taşınır ve koleksiyonundan çıkar. Kopya bilgileri silinir; kişisel kopya fotoğrafları listeye taşınır.</T>
          <ListButtons choose={async (l) => (await act(() => request(`/collection/${item.id}/move`, { targetListId: l.id }), `${l.name} listesine taşındı.`)) && close()} />
          <Button kind="link" title="+ Yeni Liste Oluştur" onPress={() => (close(), router.push("/lists" as Href))} />
        </Sheet>
      ) : null}
    </>
  );
}
