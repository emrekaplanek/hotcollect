import { type Href, useRouter } from "expo-router";
import { Camera } from "lucide-react-native";
import React, { useState } from "react";
import { Image, View } from "react-native";
import type { Row as Data } from "@/lib/api";
import { encodeFilters, newSeed } from "@/lib/filters";
import { catalogRoute } from "@/lib/links";
import { useApp, useColors, useResource } from "@/lib/state";
import { number } from "@/lib/tools";
import { GettingStarted, HomeCommunity, HomeSpotlight } from "@/screens/home";
import { CollectionSeries } from "@/screens/series";
import { Button, Empty, Grid, Panel, Resource, Row, Screen, SearchBox, Section, T, Tap } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";
import { VehicleCard } from "@/ui/vehicle";

export default function Home() {
  const { revision, lists } = useApp();
  const c = useColors();
  const router = useRouter();
  const [seed] = useState(newSeed);
  const stats = useResource<Data>("/statistics", revision);
  const recent = useResource<Data>("/collection?page=1", revision);
  const discover = useResource<Data>(`/catalog?sort=random&pageSize=4&seed=${seed}`, revision);
  const totals = stats.data?.totals;
  const [q, setQ] = useState("");
  const search = (text: string) => {
    if (!text.trim()) return;
    router.navigate(catalogRoute(encodeFilters({ q: text.trim() })) as Href);
    setQ("");
  };
  const wishlist = lists.find((l) => l.kind === "wishlist");
  const wishes = useResource<Data>(wishlist ? `/lists/${wishlist.id}/items` : null, revision);
  return (
    <Screen>
      <View style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <T kind="h1">Ana Sayfa</T>
          {totals?.physical_count ? (
            <Tap label={`Koleksiyonunda ${number(totals.physical_count)} araç, ${number(totals.variant_count)} farklı çeşit var. İstatistiklerini gör`} onPress={() => router.push("/stats")} style={{ minHeight: 44, justifyContent: "center" }}>
              <T kind="muted">Koleksiyonunda {number(totals.physical_count)} araç, {number(totals.variant_count)} farklı çeşit var. <T kind="muted" color={c.accentText} style={{ fontFamily: fonts.medium, textDecorationLine: "underline" }}>İstatistiklerini gör</T></T>
            </Tap>
          ) : null}
        </View>
        <SearchBox label="Araç arama" placeholder="Model, marka veya ürün kodu" value={q} onChange={setQ} onSubmit={search} />
      </View>
      <GettingStarted count={stats.data?.totals?.physical_count} />
      <HomeSpotlight />
      <Section title="Garajına son eklenenler" action="Tüm koleksiyonun" onAction={() => router.navigate("/collection")}>
        <Resource state={recent}>
          {(d) => d.items.length
            ? <Grid items={d.items.slice(0, 4) as Data[]} id={(i) => i.id} render={(i) => <VehicleCard item={i} pickList />} />
            : <Empty title="Henüz araç yok." text="İlk aracını tara veya katalogdan bir çeşit seç." action="İlk Aracını Ekle" onAction={() => router.navigate("/catalog")} />}
        </Resource>
      </Section>
      <Panel>
        <Row gap={14}>
          <View style={{ flex: 1, gap: 6 }}>
            <T kind="h2">Fotoğrafla araç ara</T>
            <T kind="muted">Kartonetli veya kartonetsiz. Bir fotoğrafla başla.</T>
          </View>
          <Image accessibilityIgnoresInvertColors source={require("@assets/scan-loose.jpg")} style={{ width: 104, height: 104, borderRadius: radius.m, backgroundColor: "#000" }} resizeMode="cover" />
        </Row>
        <Button kind="primary" icon={Camera} title="Aracını Tara" onPress={() => router.navigate("/scan")} />
      </Panel>
      <CollectionSeries title="Seri vitrinin" />
      <Section title="İstek listen" action="Tüm istek listen" onAction={() => router.push((wishlist ? `/lists/${wishlist.id}` : "/lists") as Href)}>
        {wishes.data?.items?.length
          ? <Grid items={wishes.data.items.slice(0, 4) as Data[]} id={(i) => i.variant_id} render={(i) => <VehicleCard item={i} collect pickList />} />
          : <T kind="muted">Katalogdaki + simgesiyle araçları listelerine ekle.</T>}
      </Section>
      <Section title="Katalogdan araç ekle" action="Tüm katalog" onAction={() => router.navigate("/catalog")}>
        <T kind="muted">Tüm katalogdan rastgele seçilir; uygulamayı her açtığında değişir.</T>
        <Resource state={discover}>{(d) => <Grid items={d.items as Data[]} id={(i) => i.variant_id} render={(i) => <VehicleCard item={i} collect pickList />} />}</Resource>
      </Section>
      <HomeCommunity />
    </Screen>
  );
}
