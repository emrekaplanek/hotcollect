import { useLocalSearchParams, useRouter } from "expo-router";
import { ImagePlus, Plus, Share2, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import { View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useResource } from "@/lib/state";
import { PostComposer } from "@/screens/composer";
import { CollectionPicker, InstanceForm, ListButtons, usePersonalPhoto } from "@/ui/forms";
import { Button, confirm, Empty, Heading, IconButton, Row, Sheet, T } from "@/ui/kit";
import { usePageSize, VehicleList } from "@/ui/list";
import { VehicleCard } from "@/ui/vehicle";

export default function ListDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { revision, lists, act, busy } = useApp();
  const router = useRouter();
  const addPhoto = usePersonalPhoto();
  const [page, setPage] = useState(1);
  const [size, setSize, ready] = usePageSize();
  const [sheet, setSheet] = useState<{ kind: "pick" | "share" | "move" | "buy"; item?: Data } | null>(null);
  const state = useResource<Data>(ready ? `/lists/${id}/items?page=${page}&pageSize=${size}` : null, revision);
  const list = state.data?.list;
  const item = sheet?.item;
  const close = () => setSheet(null);
  return (
    <>
      <VehicleList state={state} page={page} setPage={setPage} size={size} setSize={setSize}
        header={
          <>
            <Heading title={list?.name || "Listem"} subtitle={list?.description || undefined} />
            <Button kind="primary" icon={Plus} title="Koleksiyonumdan Ekle" onPress={() => setSheet({ kind: "pick" })} />
            <Row>
              <Button title="Katalogdan Ekle" onPress={() => router.navigate("/catalog")} style={{ flex: 1 }} />
              <Button icon={Share2} title="Toplulukta paylaş" onPress={() => setSheet({ kind: "share" })} style={{ flex: 1 }} />
            </Row>
          </>
        }
        empty={<Empty title="Bu seçki seni bekliyor." text="Koleksiyonundan veya katalogdan araç ekleyerek başla." action="Koleksiyonumdan Ekle" onAction={() => setSheet({ kind: "pick" })} />}
        render={(i) => (
          <VehicleCard item={i} pickList extra={
            <View style={{ gap: 6 }}>
              {list?.kind === "wishlist" ? <Button compact kind="primary" title="Satın Aldım" disabled={busy} onPress={() => setSheet({ kind: "buy", item: i })} /> : null}
              <Button compact title="Taşı" label={`${i.catalog.title} başka listeye taşı`} disabled={busy || lists.length < 2} onPress={() => setSheet({ kind: "move", item: i })} />
              <Row gap={6}>
                <IconButton icon={ImagePlus} size={18} label={`${i.catalog.title} için liste fotoğrafı ekle`} disabled={busy} onPress={() => void addPhoto({ variantId: i.variant_id, listId: id }, "Kişisel liste fotoğrafı eklendi.")} style={{ flex: 1 }} />
                <IconButton icon={Trash2} size={18} label={`${i.catalog.title} listeden çıkar`} disabled={busy} onPress={() => confirm("Araç listeden çıkarılsın mı?", `${i.catalog.title} bu listeden çıkarılacak. Koleksiyonun ve katalog etkilenmez.`, "Listeden Çıkar",
                  () => void act(() => request(`/lists/${id}/items/${i.variant_id}`, undefined, "DELETE"), "Araç listeden çıkarıldı."))} style={{ flex: 1 }} />
              </Row>
            </View>
          } />
        )} />
      {sheet?.kind === "share" ? <PostComposer list={id} close={close} /> : null}
      {sheet?.kind === "pick" ? <CollectionPicker title="Koleksiyonumdan listeye ekle" hint="Araçlar koleksiyonunda kalır. Listede bulunanlar tekrar eklenmez." close={close} done={(variantIds) => act(() => request(`/lists/${id}/items/bulk`, { variantIds }), "Seçtiğin araçlar listene eklendi.")} /> : null}
      {sheet?.kind === "move" && item ? (
        <Sheet title="Başka Listeye Taşı" close={close}>
          <T><T kind="strong">{item.catalog.title}</T> bu listeden çıkarılıp seçtiğin listeye taşınır. Kişisel liste fotoğrafları da taşınır.</T>
          <ListButtons except={id} choose={async (l) => (await act(() => request(`/lists/${id}/items/${item.variant_id}/move`, { targetListId: l.id }), `${l.name} listesine taşındı.`)) && close()} />
        </Sheet>
      ) : null}
      {sheet?.kind === "buy" && item ? (
        <Sheet title={item.owned ? "Yeni Kopyayla Koleksiyona Aktar" : "Satın Aldım"} close={close}>
          {item.owned ? <T>Bu çeşit zaten koleksiyonunda. Yeni bir fiziksel kopya eklenir.</T> : null}
          <InstanceForm busy={busy} submit={async (instance) => (await act(() => request(`/lists/${id}/purchase`, { variantId: item.variant_id, instance, addCopy: !!item.owned }), "Koleksiyona eklendi ve istek listesinden çıkarıldı.")) && close()} />
        </Sheet>
      ) : null}
    </>
  );
}
