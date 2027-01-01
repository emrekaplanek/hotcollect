import { ui as _ui, t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { isAbort, request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { day, defaultInstance, details, money } from "@/lib/tools";
import { CONDITIONS, InstanceForm, PACKAGINGS, usePersonalPhoto } from "@/ui/forms";
import { Button, confirm, ErrorBox, Panel, Resource, Row, Select, Sheet, T } from "@/ui/kit";
import { radius } from "@/ui/theme";
import { VehicleImage } from "@/ui/vehicle";
import { Disclosure } from "./saved-filters";

const packing: Record<string, string> = { Carded: "Kartonetli", Loose: "Kartonetsiz", Unknown: "Ambalaj bilinmiyor" };
const condition: Record<string, string> = { Mint: "Kusursuz", Good: "İyi", Worn: "Yıpranmış", Unknown: "Kondisyon bilinmiyor" };

export function Copies({ item, close }: { item: Data; close: () => void }) {
  useHCTranslation(["common","copies"]);

  const { revision, act, busy } = useApp();
  const c = useColors();
  const addPhoto = usePersonalPhoto();
  const state = useResource<Data[]>(`/collection/${item.id}/instances`, revision);
  const [edit, setEdit] = useState<Data | null>(null);
  return (
    <Sheet title={_t("m_f6f985d6", {p0: item.catalog.title})} close={close}>
      <Resource state={state}>
        {(copies) => (
          <>
            {copies.map((i, n) => (
              <Panel key={i.id}>
                <View style={{ aspectRatio: 16 / 9, backgroundColor: c.photo, borderRadius: radius.m }}><VehicleImage item={{ ...item, photo_id: i.photo_id }} /></View>
                <T kind="strong">{n + 1}{_t("m_51f435b4")}{" "}{_ui(packing[i.packaging] ?? i.packaging)}</T>
                <T>{details(_ui(condition[i.condition] ?? i.condition), i.purchase_price !== null ? money(i.purchase_price, i.currency) : _t("m_91e2a792"), i.purchase_date && day(i.purchase_date))}</T>
                {i.notes ? <T kind="muted">{i.notes}</T> : null}
                <Row wrap>
                  <Button compact title={_t("m_4d81c255")} disabled={busy} onPress={() => setEdit(i)} />
                  <Button compact title={_t("m_fa36cac9")} disabled={busy} onPress={() => void addPhoto({ variantId: item.variant_id, instanceId: i.id }, _t("m_bdd95916"))} />
                  <Button compact kind="danger" title={_t("m_e4b81da7")} disabled={busy} onPress={() => confirm(_t("m_96193daa"), _t("m_949f4293"), _t("m_e4b81da7"),
                    async () => (await act(() => request(`/instances/${i.id}?version=${i.version}`, undefined, "DELETE"), _t("m_e64dbe2f"))) && copies.length === 1 && close())} />
                </Row>
              </Panel>
            ))}
            <Button kind="primary" title={_t("m_8cb3f7b8")} loading={busy} onPress={() => void act(() => request("/collection", { variantId: item.variant_id, instance: defaultInstance, addCopy: true }), _t("m_a417ace1"))} />
          </>
        )}
      </Resource>
      {edit ? (
        <Sheet title={_t("m_2cf46566")} close={() => setEdit(null)}>
          <InstanceForm busy={busy}
            initial={{ condition: edit.condition, packaging: edit.packaging, currency: edit.currency, notes: edit.notes ?? "", version: edit.version, purchasePrice: edit.purchase_price === null ? null : Number(edit.purchase_price), purchaseDate: edit.purchase_date?.slice(0, 10) ?? null }}
            submit={async (i) => (await act(() => request(_t("m_72b6f0eb", {p0: edit.id}), i, _t("m_ee29ae0e")), _t("m_de52a272"))) && setEdit(null)} />
        </Sheet>
      ) : null}
    </Sheet>
  );
}

const keep = { value: "", label: "Değiştirme", localize: true };
export function BulkCollection({ items, mode, close, done }: { items: Data[]; mode: "list" | "edit"; close: () => void; done: () => void }) {
  useHCTranslation(["common","copies"]);

  const { lists, act, busy } = useApp();
  const [target, setTarget] = useState("");
  const [state, setState] = useState("");
  const [pack, setPack] = useState("");
  const [copies, setCopies] = useState<Data[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (mode !== "edit") return;
    const controller = new AbortController();
    // At most five requests at a time, even for a page of 200 variants.
    (async () => {
      const result: Data[] = [];
      for (let at = 0; at < items.length; at += 5) {
        const groups = await Promise.all(items.slice(at, at + 5).map(async (item) =>
          (await request<Data[]>(`/collection/${item.id}/instances`, undefined, undefined, controller.signal)).map((row) => ({ ...row, title: item.catalog.title }))));
        result.push(...groups.flat());
        if (result.length > 200) throw new Error(_t("m_1df924dd"));
      }
      if (!controller.signal.aborted) setCopies(result);
    })().catch((e) => !isAbort(e) && setError(e.message));
    return () => controller.abort();
  }, [mode]);
  const list = mode === "list";
  return (
    <Sheet title={list ? _t("m_a8e62d52") : _t("m_9ba12532")} close={close}>
      <T><T kind="strong">{_t("m_97433874", {p0: items.length})}</T> {list ? _t("m_bbd94f64") : _t("m_a37899f6")}</T>
      {error ? <ErrorBox text={error} /> : null}
      {list ? <Select label={_t("m_c69d2f1e")} placeholder={_t("m_ab6bc315")} options={lists.map((l) => ({ value: l.id, label: l.name }))} value={target} onChange={setTarget} /> : (
        <>
          {copies ? (
            <>
              <T><T kind="strong">{_t("m_9add2e76", {p0: copies.length})}</T>{" "}{_t("m_d8d15b4a")}</T>
              <Disclosure title={_t("m_c79a72a6", {p0: copies.length})}>{copies.map((x) => <T key={x.id} kind="muted">{details(x.title, _ui(packing[x.packaging]), _ui(condition[x.condition]))}</T>)}</Disclosure>
            </>
          ) : error ? null : <T kind="muted">{_t("m_1d31bbc9")}</T>}
          <Select label={_t("m_ef704f6d")} options={[keep, ...CONDITIONS]} value={state} onChange={setState} />
          <Select label={_t("m_4a20ff45")} options={[keep, ...PACKAGINGS]} value={pack} onChange={setPack} />
        </>
      )}
      <Button kind="primary" loading={busy} title={busy ? _t("m_6e20f3cf") : list ? _t("m_6a60916d") : _t("m_5fde5170")} disabled={!!error || (list ? !target : !copies?.length || (!state && !pack))} onPress={async () => {
        const ok = await act(() => list
          ? request(`/lists/${target}/items/bulk`, { variantIds: items.map((i) => i.variant_id) })
          : request("/instances/bulk", { instances: copies!.map((x) => ({ id: x.id, version: x.version })), condition: state || null, packaging: pack || null }, "PUT"),
          list ? _t("m_54fbd4bb") : _t("m_da840fe9"));
        if (ok) done();
      }} />
    </Sheet>
  );
}
