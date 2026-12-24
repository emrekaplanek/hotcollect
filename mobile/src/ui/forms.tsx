import { ImagePlus } from "lucide-react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { type Row as Data, query, request } from "@/lib/api";
import { addCollectionWithGarages, addToGarages } from "@/lib/collect";
import { payload, type Photo, photoUri, pickPhoto } from "@/lib/photo";
import { useApp, useColors, useResource } from "@/lib/state";
import { defaultInstance, details, differs, comparisonFields, EDITABLE_FIELDS, fieldValue, has, type Instance, known, parsePrice, reportReasons, shownValue, variantDetails } from "@/lib/tools";
import { Badge, Button, Check2, DateField, Empty, ErrorBox, Field, opts, Resource, Row, SearchBox, Select, Sheet, Skeleton, Steps, T, Tap } from "./kit";
import { fonts, radius } from "./theme";
import { VehicleImage } from "./vehicle";
import { ScrollView } from "react-native";

export const CONDITIONS = opts([["Unknown", "Bilinmiyor"], ["Mint", "Kusursuz"], ["Good", "İyi"], ["Worn", "Yıpranmış"]]);
export const PACKAGINGS = opts([["Unknown", "Bilinmiyor"], ["Carded", "Kartonetli"], ["Loose", "Kartonetsiz"]]);
const CURRENCIES = ["TRY", "USD", "EUR", "GBP", "JPY"].map((v) => ({ value: v, label: v }));

export function InstanceForm({ initial = defaultInstance, submit, busy, children }: { initial?: Partial<Instance>; submit: (i: Instance) => void; busy: boolean; children?: React.ReactNode }) {
  const [i, set] = useState<Instance>({ ...defaultInstance, ...initial });
  const [price, setPrice] = useState(initial.purchasePrice == null ? "" : String(initial.purchasePrice).replace(".", ","));
  const [error, setError] = useState("");
  const change = (patch: Partial<Instance>) => set((old) => ({ ...old, ...patch }));
  return (
    <View style={{ gap: 14 }}>
      <Select label="Kondisyon" options={CONDITIONS} value={i.condition} onChange={(condition) => change({ condition })} />
      <Select label="Ambalaj" options={PACKAGINGS} value={i.packaging} onChange={(packaging) => change({ packaging })} />
      <Row style={{ alignItems: "flex-start" }} gap={12}>
        <View style={{ flex: 3 }}><Field label="Alış fiyatı" value={price} onChangeText={(v) => (setPrice(v), setError(""))} keyboardType="decimal-pad" placeholder="Bilinmiyorsa boş bırak" /></View>
        <View style={{ flex: 2 }}><Select label="Para birimi" options={CURRENCIES} value={i.currency} onChange={(currency) => change({ currency })} /></View>
      </Row>
      <DateField label="Satın alma tarihi" value={i.purchaseDate} onChange={(purchaseDate) => change({ purchaseDate })} />
      <Field label="Kişisel not" multiline maxLength={4000} value={i.notes} onChangeText={(notes) => change({ notes })} />
      {children}
      {error ? <ErrorBox text={error} /> : null}
      <Button kind="primary" title={busy ? "Kaydediliyor…" : "Kaydet"} loading={busy} onPress={() => {
        // An empty price means unknown; it is never saved as zero.
        const purchasePrice = price.trim() ? parsePrice(price) : null;
        if (price.trim() && purchasePrice === null) return setError("Alış fiyatını 1250,50 biçiminde yaz.");
        submit({ ...i, purchasePrice });
      }} />
    </View>
  );
}

/** Adds a copy. If only the garage step fails, that step alone can be repeated here. */
export function CollectSheet() {
  const { collecting: item, collect, act, busy, notify, revision } = useApp();
  const spaces = useResource<Data>(item ? "/community/spaces?page=1" : null, revision);
  const [chosen, setChosen] = useState<string[]>([]);
  const [failed, setFailed] = useState<string[] | null>(null);
  useEffect(() => (setChosen([]), setFailed(null)), [item]);
  if (!item) return null;
  const owned = Boolean(item.owned || item.quantity);
  const close = () => collect(null);
  if (failed)
    return (
      <Sheet title="Garajlara ekle" close={close}>
        <T>Aracın koleksiyonuna kaydedildi. Bazı garajlara eklenemedi. Tekrar denediğinde yeni bir kopya oluşturulmaz.</T>
        <Button kind="primary" title="Garajlara tekrar ekle" loading={busy} onPress={() => act(async () => {
          const left = await addToGarages(item.variant_id, failed);
          if (left.length) {
            setFailed(left);
            notify("Bazı garajlara yine eklenemedi.");
          } else {
            notify("Araç seçtiğin garajlara eklendi.");
            close();
          }
        })} />
        <Button title="Kapat" onPress={close} />
      </Sheet>
    );
  return (
    <Sheet title={owned ? "Yeni Fiziksel Kopya" : "Koleksiyonuma Ekle"} close={close}>
      <T kind="muted">{item.catalog?.title || "Araç"}</T>
      <InstanceForm busy={busy} submit={async (instance) => {
        const result = await act(() => addCollectionWithGarages({ variantId: item.variant_id, instance, addCopy: owned }, chosen));
        if (!result || result === true) return;
        notify(result.message);
        if (result.failed.length) setFailed(result.failed);
        else close();
      }}>
        {spaces.data?.items?.length ? (
          <View style={{ gap: 6 }}>
            <T kind="h3">Garajlarıma da ekle</T>
            <T kind="small">Araç önce koleksiyonuna eklenir; seçtiğin garajlarda da görünür.</T>
            {spaces.data.items.map((s: Data) => (
              <Check2 key={s.id} label={`${s.name} · ${s.public ? "Herkese açık" : "Özel"} · ${s.vehicles || 0} araç`} value={chosen.includes(s.id)}
                onChange={(on) => setChosen(on ? [...chosen, s.id] : chosen.filter((id) => id !== s.id))} />
            ))}
          </View>
        ) : null}
      </InstanceForm>
    </Sheet>
  );
}
export function ListButtons({ except, choose, unit = "araç" }: { except?: string; choose: (list: Data) => void; unit?: string }) {
  const { lists, busy } = useApp();
  return <>{lists.filter((l) => l.id !== except).map((l) => <Button key={l.id} title={`${l.name} · ${l.count} ${unit}`} disabled={busy} onPress={() => choose(l)} />)}</>;
}
export function ListPickerSheet() {
  const { picking, chooseList, act } = useApp();
  const router = useRouter();
  if (!picking) return null;
  return (
    <Sheet title="Listeme Ekle" close={() => chooseList(null)}>
      {picking.catalog?.title ? <T kind="muted">{picking.catalog.title}</T> : null}
      <ListButtons choose={async (l) => (await act(() => request(`/lists/${l.id}/items`, { variantId: picking.variant_id }), "Listeye eklendi.")) && chooseList(null)} />
      <Button kind="link" title="+ Yeni Liste Oluştur" onPress={() => (chooseList(null), router.push("/lists"))} />
    </Sheet>
  );
}

export function PhotoField({ image, onChange, label = "Fotoğraf seç", disabled }: { image: Photo | null; onChange: (p: Photo | null) => void; label?: string; disabled?: boolean }) {
  const { notify } = useApp();
  const c = useColors();
  const [loading, setLoading] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      {image ? <Image accessibilityLabel="Seçtiğin fotoğraf" source={{ uri: photoUri(image) }} contentFit="contain" style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.m, backgroundColor: c.photo }} /> : null}
      <Button icon={ImagePlus} title={image ? "Fotoğrafı değiştir" : label} loading={loading} disabled={disabled} onPress={async () => {
        setLoading(true);
        try {
          const photo = await pickPhoto();
          if (photo) onChange(photo);
        } catch (e) {
          notify((e as Error).message);
        } finally {
          setLoading(false);
        }
      }} />
    </View>
  );
}
/** Adds a personal photo to a copy or a list item. */
export function usePersonalPhoto() {
  const { act, notify, busy } = useApp();
  return async (target: { variantId: string; instanceId?: string; listId?: string }, message: string) => {
    if (busy) return;
    try {
      const photo = await pickPhoto();
      if (photo) await act(() => request("/photos", { ...target, image: payload(photo) }), message);
    } catch (e) {
      notify((e as Error).message);
    }
  };
}

export function PhotoContribution({ variantId, catalog, initialImage = null, close }: { variantId: string; catalog: Data; initialImage?: Photo | null; close: () => void }) {
  const { act, busy } = useApp();
  const [image, setImage] = useState(initialImage);
  const [confirmed, setConfirmed] = useState(false);
  const [consent, setConsent] = useState(false);
  return (
    <Sheet title="Katalog Fotoğrafı Katkısı" close={close}>
      <View>
        <T kind="strong">{catalog?.title}</T>
        <T kind="muted">{details(catalog?.sku, variantDetails(catalog))}</T>
      </View>
      <PhotoField image={image} onChange={(p) => (setImage(p), setConfirmed(false))} />
      <Check2 label="Fotoğraftaki aracın seçtiğim araç olduğunu doğruluyorum." value={confirmed} onChange={setConfirmed} />
      <Check2 label="Fotoğraf bana ait; HotCollect kataloğunda herkes tarafından kullanılmasına izin veriyorum. İznimi Profil’den geri çekebilirim." value={consent} onChange={setConsent} />
      <T kind="muted">Bu araç için ilk onaylanan katkın 1 Hot Point kazandırır.</T>
      <Button kind="primary" title={busy ? "Gönderiliyor…" : "Admin onayına gönder"} loading={busy} disabled={!image || !confirmed || !consent} onPress={async () => {
        if (image && (await act(() => request("/photo-contributions", { variantId, image: payload(image), consent, variantConfirmed: confirmed }), "Fotoğraf admin onayına gönderildi."))) close();
      }} />
    </Sheet>
  );
}

export function CatalogChangeRequest({ variantId, catalog, close }: { variantId: string; catalog: Data; close: () => void }) {
  const { act, busy } = useApp();
  const c = useColors();
  const fields = EDITABLE_FIELDS.filter(([, key]) => key === "title" || has(catalog, key));
  const original = (key: string) => (known(catalog[key]) ? String(catalog[key]) : "");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(([, key]) => [key, original(key)])));
  const [note, setNote] = useState("");
  const changed = Object.fromEntries(fields.map(([, key]) => [key, values[key].trim()]).filter(([key, value]) => value && value !== original(key)));
  const count = Object.keys(changed).length;
  return (
    <Sheet title="Bilgi Düzeltme Öner" close={close}>
      <T><T kind="strong">{catalog.title}</T> için değiştirmek istediğin alanları düzelt. Yalnız değiştirdiğin alanlar admin onayına gider.</T>
      {fields.map(([label, key]) => (
        <Field key={key} label={label + (known(catalog[key]) ? "" : " · Bilinmiyor")} value={values[key]} keyboardType={key === "release_year" ? "number-pad" : "default"} maxLength={key === "title" ? 160 : 120}
          placeholder={known(catalog[key]) ? "" : "Biliyorsan yaz"} hint={has(changed, key) ? `Şu an: ${shownValue(catalog[key])}` : undefined}
          style={has(changed, key) ? { borderColor: c.accent } : undefined} onChangeText={(v) => setValues((old) => ({ ...old, [key]: v }))} />
      ))}
      <Field label="Açıklama (isteğe bağlı)" multiline maxLength={1000} value={note} onChangeText={setNote} placeholder="Örneğin: Kartonetin arkasında 2015 yazıyor." />
      <Button kind="primary" title={count ? `${count} değişikliği gönder` : "Değişiklik yok"} disabled={!count} loading={busy} onPress={async () => {
        if (await act(() => request(`/catalog/${variantId}/change-requests`, { changes: changed, note: note.trim() || null }), "Düzeltme önerin admin onayına gönderildi.")) close();
      }} />
      <Button title="Vazgeç" onPress={close} />
    </Sheet>
  );
}
export function PhotoReport({ photoId, close }: { photoId: string; close: () => void }) {
  const { act, busy } = useApp();
  const [reason, setReason] = useState(reportReasons[0][0]);
  const [notes, setNotes] = useState("");
  return (
    <Sheet title="Fotoğrafı Şikâyet Et" close={close}>
      <Select label="Neden" options={opts(reportReasons)} value={reason} onChange={setReason} />
      <Field label="Açıklama" multiline maxLength={1000} value={notes} onChangeText={setNotes} />
      <Button kind="primary" title="Şikâyeti Gönder" loading={busy} onPress={async () => (await act(() => request(`/photos/${photoId}/reports`, { reason, notes }), "Şikâyetin kaydedildi.")) && close()} />
    </Sheet>
  );
}

/** Chooses vehicles from the person's own collection: for a list, a garage or the showcase. */
export function CollectionPicker({ title, hint, initial = [], max = 200, action = "Seçilenleri Ekle", allowEmpty, done, close }: {
  title: string; hint: string; initial?: string[]; max?: number; action?: string; allowEmpty?: boolean; done: (ids: string[]) => Promise<unknown> | unknown; close: () => void;
}) {
  const { revision, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>(initial);
  useEffect(() => {
    if (q === term) return;
    const timer = setTimeout(() => (setTerm(q), setPage(1)), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const state = useResource<Data>("/collection?" + query({ q: term, page, pageSize: 24 }), revision);
  return (
    <Sheet title={title} close={close}>
      <T kind="muted">{hint}</T>
      <SearchBox label="Koleksiyonumda ara" placeholder="Model adı veya ürün kodu" value={q} onChange={setQ} />
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.map((item: Data) => {
              const on = selected.includes(item.variant_id);
              return (
                <Tap key={item.variant_id} disabled={busy || (!on && selected.length >= max)} label={`${item.catalog.title || "Katalog aracı"}, ${on ? "seçildi" : "seçilmedi"}`} onPress={() => setSelected(on ? selected.filter((x) => x !== item.variant_id) : [...selected, item.variant_id])}
                  style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 10, borderRadius: radius.m, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : c.surface }}>
                  <View style={{ width: 84, height: 63 }}><VehicleImage item={item} /></View>
                  <View style={{ flex: 1 }}>
                    <T kind="h3">{item.catalog.title || "Katalog aracı"}</T>
                    <T kind="small">{details(item.catalog.release_year, item.catalog.series_name, item.catalog.body_color, item.catalog.wheel_types)}</T>
                  </View>
                  {on ? <Badge tone="accent" text="Seçildi" /> : null}
                </Tap>
              );
            })}
            {!d.items.length ? <Empty title={term ? "Aracın bulunamadı" : "Koleksiyonun henüz boş"} text={term ? "Farklı bir isim veya ürün koduyla ara." : "Önce koleksiyonuna araç ekleyebilirsin."} action={term ? undefined : "Kataloğu keşfet"} onAction={() => (close(), router.navigate("/catalog"))} /> : null}
            <Steps page={page} setPage={setPage} more={page * 24 < d.total} />
          </>
        )}
      </Resource>
      <T accessibilityLiveRegion="polite" kind="muted">{selected.length} araç seçildi{max < 200 ? ` · en fazla ${max}` : ""}</T>
      <Row>
        <Button title="Seçimi temizle" disabled={!selected.length || busy} onPress={() => setSelected([])} style={{ flex: 1 }} />
        <Button kind="primary" title={action} loading={busy} disabled={!selected.length && !allowEmpty} style={{ flex: 1 }} onPress={async () => {
          if ((await done(selected)) !== false) close();
        }} />
      </Row>
    </Sheet>
  );
}

export function CompareSheet({ close }: { close: () => void }) {
  const { comparisonIds, toggleComparison, collect, revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const [items, setItems] = useState<Data[]>([]);
  const [state, setState] = useState<{ loading: boolean; error: string }>({ loading: true, error: "" });
  const [only, setOnly] = useState(false);
  const ids = comparisonIds.join(",");
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, error: "" });
    Promise.all(ids.split(",").filter(Boolean).map((id) => request<Data>(`/catalog/${id}`, undefined, undefined, controller.signal)))
      .then((v) => (setItems(v), setState({ loading: false, error: "" })))
      .catch((e: Error) => !controller.signal.aborted && setState({ loading: false, error: e.message }));
    return () => controller.abort();
  }, [ids, revision]);
  const fields = useMemo(() => comparisonFields.filter(([, key]) => !only || differs(items, key)), [items, only]);
  const cell = { width: 168, padding: 10 };
  // A sheet must be gone before the next one opens.
  const leave = (next: () => void) => (close(), setTimeout(next, 450));
  return (
    <Sheet title="Varyant karşılaştırma" close={close}>
      <T kind="muted">Fotoğraf, yıl, ürün kodu, renk ve jantı birlikte kontrol et. Seçimler araçları birleştirmez.</T>
      {comparisonIds.length < 2 ? <T>Karşılaştırmak için katalogdan en az bir araç daha seç.</T> : null}
      {state.error ? <ErrorBox text={state.error} /> : state.loading ? <Skeleton rows={2} /> : (
        <>
          <Check2 label="Yalnız farklı alanlar" value={only} onChange={setOnly} />
          <T kind="small">Tabloyu yana kaydırarak diğer araçları görebilirsin.</T>
          <ScrollView horizontal accessibilityLabel="Araç karşılaştırma tablosu">
            <View>
              <Row gap={0} style={{ alignItems: "flex-start" }}>
                {items.map((item) => (
                  <View key={item.variant_id} style={[cell, { gap: 8 }]}>
                    <View style={{ height: 105, backgroundColor: c.photo, borderRadius: radius.s }}><VehicleImage item={item} /></View>
                    <Tap label={`${item.catalog.title} detayları`} onPress={() => leave(() => router.push(`/vehicle/${item.variant_id}`))}><T kind="h3" color={c.accentText}>{item.catalog.title}</T></Tap>
                    <Button compact title="Çıkar" label={`${item.catalog.title} karşılaştırmadan çıkar`} onPress={() => (comparisonIds.length === 1 && close(), toggleComparison(item.variant_id))} />
                    <T kind="small">{item.owned ? `${item.owned_copies} fiziksel kopya` : "Koleksiyonunda değil"}</T>
                    <Button compact title={item.owned ? "Kopya ekle" : "Koleksiyona ekle"} onPress={() => leave(() => collect(item))} />
                  </View>
                ))}
              </Row>
              {fields.map(([label, key]) => {
                const other = differs(items, key);
                return (
                  <View key={key} style={{ borderTopWidth: 1, borderColor: c.line, backgroundColor: other ? c.accentSoft : undefined }}>
                    <T kind="small" style={{ paddingHorizontal: 10, paddingTop: 8, fontFamily: fonts.bold }}>{label}{other ? " · farklı" : ""}</T>
                    <Row gap={0} style={{ alignItems: "flex-start" }}>
                      {items.map((item) => <View key={item.variant_id} style={cell}><T kind="muted" color={c.text}>{fieldValue(item.catalog, key)}</T></View>)}
                    </Row>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </>
      )}
    </Sheet>
  );
}
