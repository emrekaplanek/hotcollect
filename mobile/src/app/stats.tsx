import { type Href, useRouter } from "expo-router";
import { Info } from "lucide-react-native";
import React from "react";
import { Alert, useWindowDimensions, View } from "react-native";
import type { Row as Data } from "@/lib/api";
import { chartValue, collectionStat, encodeFilters, type Filters, packagingLabels } from "@/lib/filters";
import { KPI_INFO } from "@/lib/kpi";
import { catalogRoute, collectionRoute } from "@/lib/links";
import { useApp, useColors, useResource } from "@/lib/state";
import { details, money, number } from "@/lib/tools";
import { Disclosure } from "@/screens/saved-filters";
import { Progress } from "@/screens/series";
import { Button, Grid, IconButton, Panel, Resource, Row, Screen, T, Tap } from "@/ui/kit";
import { fonts } from "@/ui/theme";

const KPIS: [string, string, Filters][] = [
  ["physical_count", "Fiziksel araç", {}], ["variant_count", "Çeşit sayısı", {}], ["model_count", "Farklı model etiketi", {}],
  ["treasure_hunt", "Treasure Hunt", { rarity: "Treasure Hunt" }], ["super_treasure_hunt", "Super Treasure Hunt", { rarity: "Super Treasure Hunt" }],
  ["completed_series", "Tamamlanan seri", { stat: "completedSeries" }], ["carded", "Kartonetli", { packaging: "Carded" }], ["loose", "Kartonetsiz", { packaging: "Loose" }],
];
const CHARTS: [string, string][] = [["brand", "Marka dağılımı"], ["year", "Çıkış yılı dağılımı"], ["series", "Seri dağılımı"], ["packaging", "Ambalaj dağılımı"], ["monthly", "Aylık edinimler"], ["yearly", "Yıllık edinimler"]];

export default function Stats() {
  const { revision } = useApp();
  const c = useColors();
  const router = useRouter();
  // Closed on phones so the page stays short; open where there is room, as on the web.
  const roomy = useWindowDimensions().width >= 760;
  const state = useResource<Data>("/statistics", revision);
  const open = (filters: Filters) => router.navigate(collectionRoute(encodeFilters(filters)) as Href);
  return (
    <Screen title="Koleksiyon istatistikleri" subtitle="Gerçek kopyalarından hesaplanan koleksiyon istatistiklerin.">
      <Resource state={state} rows={4}>
        {(d) => (
          <>
            <Grid items={KPIS} id={(k) => k[0]} min={156} render={([key, label, filters]) => (
              <Panel style={{ flex: 1, gap: 2 }}>
                <Tap label={`${label}: ${d.totals[key] ?? "bilinmiyor"}. Araçları gör`} onPress={() => open(filters)} style={{ flex: 1 }}>
                  <T kind="muted" style={{ paddingRight: 30 }}>{label}</T>
                  <T kind="h1">{d.totals[key] === undefined ? "—" : number(d.totals[key])}</T>
                  <T kind="small" color={c.accentText}>Araçları gör</T>
                </Tap>
                <IconButton plain icon={Info} size={18} label={`${label} hakkında bilgi`} onPress={() => Alert.alert(label, KPI_INFO[key])} style={{ position: "absolute", right: 0, top: 0 }} />
              </Panel>
            )} />
            <Panel>
              <T kind="h2">Kayıtlı harcama</T>
              {d.spending.length ? d.spending.map((s: Data) => (
                <Tap key={s.currency} label={`${money(s.amount, s.currency)}, ${s.priced_count} fiziksel kopya`} onPress={() => open(collectionStat("spending", s.currency))}>
                  <T kind="h2" color={c.accentText}>{money(s.amount, s.currency)}</T>
                  <T kind="muted">{s.priced_count} fiziksel kopyanın alış fiyatı</T>
                </Tap>
              )) : <T>Henüz alış fiyatı girilmedi.</T>}
              <Button kind="link" title={`${d.totals.unpriced} kopyanın fiyatı bilinmiyor`} onPress={() => open(collectionStat("unpriced"))} style={{ alignSelf: "flex-start" }} />
              <T kind="small">Bilinmeyen fiyat sıfır kabul edilmedi. Para birimleri birleştirilmez. Piyasa değeri hesaplanmaz.</T>
            </Panel>
            {CHARTS.map(([key, title]) => (
              <Disclosure key={key} title={title} open={roomy}>
                <Bars kind={key} data={d.charts[key]} open={(label) => open(collectionStat(key, label))} />
                {["monthly", "yearly"].includes(key) ? (
                  <>
                    <T kind="small">Satın alma tarihi; bilinmiyorsa eklenme tarihi.</T>
                    <Button kind="link" title={`${d.totals.acquisition_date_fallback ?? 0} kopyada eklenme tarihi kullanıldı.`} onPress={() => open(collectionStat("dateFallback"))} />
                  </>
                ) : null}
              </Disclosure>
            ))}
            <Disclosure title={`Seri tamamlama (${d.series.length})`}>
              {!d.series.length ? <T kind="muted">Koleksiyonuna araç ekledikçe seri takibi burada görünür.</T> : null}
              {d.series.map((s: Data, i: number) => {
                const owned = () => open(collectionStat("seriesScope", s.name, { scopeYear: s.year, scopeSegment: s.segment }));
                return (
                  <View key={i} style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line }}>
                    <T kind="h3">{s.name}</T>
                    <T kind="small">{details(s.year, s.segment) || "Kategori bilinmiyor"}</T>
                    <T kind="strong">{s.owned} çeşit koleksiyonunda</T>
                    {s.completeness_verified && s.total ? (
                      <>
                        <Progress label={`${s.name} tamamlanma`} value={(100 * s.owned) / s.total} />
                        <T kind="muted">%{Math.round((s.owned / s.total) * 100)} · {s.owned}/{s.total}</T>
                      </>
                    ) : <T kind="small">Kapsam doğrulanmadı. Kesin tamamlanma yüzdesi gösterilmez.</T>}
                    <Row>
                      <Button compact title="Sahip Olduklarım" onPress={owned} style={{ flex: 1 }} />
                      <Button compact title="Eksik Araçlar" style={{ flex: 1 }} onPress={() => router.navigate(catalogRoute(encodeFilters({ series: s.name, ...(s.year != null ? { year: String(s.year) } : {}), ...(s.segment ? { type: s.segment } : {}), owned: "no" })) as Href)} />
                    </Row>
                  </View>
                );
              })}
            </Disclosure>
          </>
        )}
      </Resource>
    </Screen>
  );
}
function Bars({ data, kind, open }: { data: Data[]; kind: string; open: (label: unknown) => void }) {
  const c = useColors();
  const max = Math.max(1, ...data.map((x) => Number(x.count)));
  if (!data.length) return <T kind="muted">Henüz veri yok.</T>;
  return (
    <>
      {data.map((x, i) => {
        const label = kind === "packaging" ? (packagingLabels[x.label] ?? chartValue(x.label)) : chartValue(x.label);
        return (
          <Tap key={i} label={`${label}: ${x.count} araç`} onPress={() => open(x.label)} style={{ gap: 5, minHeight: 44, justifyContent: "center" }}>
            <Row style={{ justifyContent: "space-between" }}><T kind="muted" color={c.text} style={{ flex: 1 }}>{label}</T><T kind="muted" color={c.text} style={{ fontFamily: fonts.bold }}>{x.count}</T></Row>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.hover }}><View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: `${(100 * Number(x.count)) / max}%` }} /></View>
          </Tap>
        );
      })}
    </>
  );
}
