import { listDisplayName, t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { useLocalSearchParams, useRouter } from "expo-router";
import { ImagePlus, Plus } from "lucide-react-native";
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
  useHCTranslation(["common"]);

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
            <Heading title={listDisplayName(list) || _t("m_6703cd33")} subtitle={list?.description || undefined} />
            <Button kind="primary" icon={Plus} title={_t("m_5ef129ed")} onPress={() => setSheet({ kind: "pick" })} />
            <Row>
              <Button title={_t("m_e16266fa")} onPress={() => router.navigate("/catalog")} style={{ flex: 1 }} />
              <Button title={_t("m_54a3c9c4")} onPress={() => setSheet({ kind: "share" })} style={{ flex: 1 }} />
            </Row>
          </>
        }
        empty={<Empty title={_t("m_3e156acb")} text={_t("m_f51aed59")} action={_t("m_5ef129ed")} onAction={() => setSheet({ kind: "pick" })} />}
        render={(i) => (
          <VehicleCard item={i} pickList remove={{
            label: _t("m_5f5779cb", {p0: i.catalog.title}), disabled: busy,
            onPress: () => confirm(_t("m_cced0354"), _t("m_d319c962", {p0: i.catalog.title}), _t("m_53ae6695"),
              () => void act(() => request(`/lists/${id}/items/${i.variant_id}`, undefined, "DELETE"), _t("m_46bf648e"))),
          }} extra={
            <View style={{ gap: 6 }}>
              {list?.kind === "wishlist" ? <Button compact kind="primary" title={_t("m_9e939ab5")} disabled={busy} onPress={() => setSheet({ kind: "buy", item: i })} /> : null}
              <Row gap={4}>
                <Button compact title={_t("m_4b25cc9e")} label={_t("m_25fa9551", {p0: i.catalog.title})} disabled={busy || lists.length < 2} onPress={() => setSheet({ kind: "move", item: i })} style={{ flex: 1 }} />
                <IconButton icon={ImagePlus} size={18} label={_t("m_3c045223", {p0: i.catalog.title})} disabled={busy} onPress={() => void addPhoto({ variantId: i.variant_id, listId: id }, _t("m_47cad15f"))} />
              </Row>
            </View>
          } />
        )} />
      {sheet?.kind === "share" ? <PostComposer list={id} close={close} /> : null}
      {sheet?.kind === "pick" ? <CollectionPicker title={_t("m_b1db105e")} hint={_t("m_580b9ee8")} close={close} done={(variantIds) => act(() => request(`/lists/${id}/items/bulk`, { variantIds }), _t("m_13d27b25"))} /> : null}
      {sheet?.kind === "move" && item ? (
        <Sheet title={_t("m_2e988413")} close={close}>
          <T><T kind="strong">{item.catalog.title}</T>{" "}{_t("m_940b6217")}</T>
          <ListButtons except={id} choose={async (l) => (await act(() => request(`/lists/${id}/items/${item.variant_id}/move`, { targetListId: l.id }), _t("m_2ad2e81f", {p0: listDisplayName(l)}))) && close()} />
        </Sheet>
      ) : null}
      {sheet?.kind === "buy" && item ? (
        <Sheet title={item.owned ? _t("m_216682c6") : _t("m_9e939ab5")} close={close}>
          {item.owned ? <T>{_t("m_6c5e4efb")}</T> : null}
          <InstanceForm busy={busy} submit={async (instance) => (await act(() => request(_t("m_faa79352", {p0: id}), { variantId: item.variant_id, instance, addCopy: !!item.owned }), _t("m_7b7172f3"))) && close()} />
        </Sheet>
      ) : null}
    </>
  );
}
