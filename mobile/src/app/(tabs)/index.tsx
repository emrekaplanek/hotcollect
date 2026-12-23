import { type Href, useRouter } from "expo-router";
import { Camera } from "lucide-react-native";
import React, { useState } from "react";
import { Image } from "react-native";
import type { Row as Data } from "@/lib/api";
import { newSeed } from "@/lib/filters";
import { useApp, useResource } from "@/lib/state";
import { GettingStarted, HomeCommunity, HomeSpotlight } from "@/screens/home";
import { CollectionSeries } from "@/screens/series";
import { Button, Empty, Grid, Panel, Resource, Row, Screen, Section, T } from "@/ui/kit";
import { radius } from "@/ui/theme";
import { VehicleCard } from "@/ui/vehicle";

export default function Home() {
  const { revision, lists } = useApp();
  const router = useRouter();
  const [seed] = useState(newSeed);
  const stats = useResource<Data>("/statistics", revision);
  const recent = useResource<Data>("/collection?page=1", revision);
  const discover = useResource<Data>(`/catalog?sort=random&pageSize=4&seed=${seed}`, revision);
  const wishlist = lists.find((l) => l.kind === "wishlist");
  const wishes = useResource<Data>(wishlist ? `/lists/${wishlist.id}/items` : null, revision);
  return (
    <Screen>
      <T kind="h1">Ana Sayfa</T>
      <GettingStarted count={stats.data?.totals?.physical_count} />
      <HomeSpotlight />
      <Panel>
        <T kind="h2">Fotoğrafla araç ara</T>
        <T>Kartonetli veya kartonetsiz. Bir fotoğrafla başla.</T>
        <Row gap={12}>
          <Image accessibilityIgnoresInvertColors source={require("@assets/scan-carded.jpg")} style={{ flex: 1, height: 150, borderRadius: radius.m, backgroundColor: "#000" }} resizeMode="contain" />
          <Image accessibilityIgnoresInvertColors source={require("@assets/scan-loose.jpg")} style={{ flex: 1, height: 150, borderRadius: radius.m, backgroundColor: "#000" }} resizeMode="contain" />
        </Row>
        <Button kind="primary" icon={Camera} title="Aracını Tara" onPress={() => router.navigate("/scan")} />
      </Panel>
      <Section title="Garajına son eklenenler" action="Garajını gör" onAction={() => router.navigate("/collection")}>
        <Resource state={recent}>
          {(d) => d.items.length
            ? <Grid items={d.items.slice(0, 4) as Data[]} id={(i) => i.id} render={(i) => <VehicleCard item={i} pickList />} />
            : <Empty title="Henüz araç yok." text="İlk aracını tara veya katalogdan bir çeşit seç." action="İlk Aracını Ekle" onAction={() => router.navigate("/catalog")} />}
        </Resource>
      </Section>
      <CollectionSeries title="Seri vitrinin" />
      <Section title="İstek listen" action="Almak İstediklerim" onAction={() => router.push((wishlist ? `/lists/${wishlist.id}` : "/lists") as Href)}>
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
