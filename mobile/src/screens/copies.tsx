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
  const { revision, act, busy } = useApp();
  const c = useColors();
  const addPhoto = usePersonalPhoto();
  const state = useResource<Data[]>(`/collection/${item.id}/instances`, revision);
  const [edit, setEdit] = useState<Data | null>(null);
  return (
    <Sheet title={`${item.catalog.title} · Fiziksel Kopyalar`} close={close}>
      <Resource state={state}>
        {(copies) => (
          <>
            {copies.map((i, n) => (
              <Panel key={i.id}>
                <View style={{ aspectRatio: 16 / 9, backgroundColor: c.photo, borderRadius: radius.m }}><VehicleImage item={{ ...item, photo_id: i.photo_id }} /></View>
                <T kind="strong">{n + 1}. kopya · {packing[i.packaging] ?? i.packaging}</T>
                <T>{details(condition[i.condition] ?? i.condition, i.purchase_price !== null ? money(i.purchase_price, i.currency) : "Alış fiyatı girilmedi", i.purchase_date && day(i.purchase_date))}</T>
                {i.notes ? <T kind="muted">{i.notes}</T> : null}
                <Row wrap>
                  <Button compact title="Düzenle" disabled={busy} onPress={() => setEdit(i)} />
                  <Button compact title="Kişisel Fotoğraf" disabled={busy} onPress={() => void addPhoto({ variantId: item.variant_id, instanceId: i.id }, "Kişisel fotoğrafın kaydedildi.")} />
                  <Button compact kind="danger" title="Kopyayı Çıkar" disabled={busy} onPress={() => confirm("Fiziksel kopya çıkarılsın mı?", "Yalnızca bu kopya ve ona ait kişisel fotoğraflar kaldırılır. Son kopyaysa bu çeşit de koleksiyonundan çıkar.", "Kopyayı Çıkar",
                    async () => (await act(() => request(`/instances/${i.id}?version=${i.version}`, undefined, "DELETE"), "Kopya çıkarıldı.")) && copies.length === 1 && close())} />
                </Row>
              </Panel>
            ))}
            <Button kind="primary" title="+ Bir Kopya Daha Ekle" loading={busy} onPress={() => void act(() => request("/collection", { variantId: item.variant_id, instance: defaultInstance, addCopy: true }), "Yeni fiziksel kopya eklendi.")} />
          </>
        )}
      </Resource>
      {edit ? (
        <Sheet title="Fiziksel Kopyayı Düzenle" close={() => setEdit(null)}>
          <InstanceForm busy={busy}
            initial={{ condition: edit.condition, packaging: edit.packaging, currency: edit.currency, notes: edit.notes ?? "", version: edit.version, purchasePrice: edit.purchase_price === null ? null : Number(edit.purchase_price), purchaseDate: edit.purchase_date?.slice(0, 10) ?? null }}
            submit={async (i) => (await act(() => request(`/instances/${edit.id}`, i, "PUT"), "Kopya güncellendi.")) && setEdit(null)} />
        </Sheet>
      ) : null}
    </Sheet>
  );
}

const keep = { value: "", label: "Değiştirme" };
export function BulkCollection({ items, mode, close, done }: { items: Data[]; mode: "list" | "edit"; close: () => void; done: () => void }) {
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
        if (result.length > 200) throw new Error("En fazla 200 fiziksel kopyayı birlikte düzenleyebilirsin. Daha az çeşit seç.");
      }
      if (!controller.signal.aborted) setCopies(result);
    })().catch((e) => !isAbort(e) && setError(e.message));
    return () => controller.abort();
  }, [mode]);
  const list = mode === "list";
  return (
    <Sheet title={list ? "Seçilenleri listeye ekle" : "Fiziksel kopyaları birlikte düzenle"} close={close}>
      <T><T kind="strong">{items.length} çeşit seçildi.</T> {list ? "Araçlar koleksiyonunda kalır. Listede zaten bulunanlar tekrar eklenmez." : "Bu çeşitlerin tüm fiziksel kopyaları aşağıdadır. Mevcut filtre yalnız çeşitleri seçer; düzenleme tüm kopyalara uygulanır."}</T>
      {error ? <ErrorBox text={error} /> : null}
      {list ? <Select label="Hedef liste" placeholder="Liste seç" options={lists.map((l) => ({ value: l.id, label: l.name }))} value={target} onChange={setTarget} /> : (
        <>
          {copies ? (
            <>
              <T><T kind="strong">{copies.length} fiziksel kopya güncellenecek.</T> Değiştirme seçeneği mevcut değeri korur.</T>
              <Disclosure title={`Kopyaları incele (${copies.length})`}>{copies.map((x) => <T key={x.id} kind="muted">{details(x.title, packing[x.packaging], condition[x.condition])}</T>)}</Disclosure>
            </>
          ) : error ? null : <T kind="muted">Fiziksel kopyalar okunuyor…</T>}
          <Select label="Kondisyon" options={[keep, ...CONDITIONS]} value={state} onChange={setState} />
          <Select label="Ambalaj" options={[keep, ...PACKAGINGS]} value={pack} onChange={setPack} />
        </>
      )}
      <Button kind="primary" loading={busy} title={busy ? "Kaydediliyor…" : list ? "Listeye ekle" : "Değişiklikleri uygula"} disabled={!!error || (list ? !target : !copies?.length || (!state && !pack))} onPress={async () => {
        const ok = await act(() => list
          ? request(`/lists/${target}/items/bulk`, { variantIds: items.map((i) => i.variant_id) })
          : request("/instances/bulk", { instances: copies!.map((x) => ({ id: x.id, version: x.version })), condition: state || null, packaging: pack || null }, "PUT"),
          list ? "Seçilen araçlar listeye eklendi." : "Seçilen fiziksel kopyalar güncellendi.");
        if (ok) done();
      }} />
    </Sheet>
  );
}
