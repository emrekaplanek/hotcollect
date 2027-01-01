import { listDisplayName, t as _t, ui as _ui, getCulture } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { ImagePlus } from "lucide-react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import React, { useEffect, useMemo, useRef, useState } from "react";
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
  useHCTranslation(["common"]);

  const [i, set] = useState<Instance>({ ...defaultInstance, ...initial });
  const priceCulture=useRef(getCulture());
  const [price, setPrice] = useState(initial.purchasePrice == null ? "" : new Intl.NumberFormat(getCulture(),{useGrouping:false,maximumFractionDigits:20}).format(initial.purchasePrice));
  const [error, setError] = useState("");
  const change = (patch: Partial<Instance>) => set((old) => ({ ...old, ...patch }));
  return (
    <View style={{ gap: 14 }}>
      <Select label={_t("m_ef704f6d")} options={CONDITIONS} value={i.condition} onChange={(condition) => change({ condition })} />
      <Select label={_t("m_4a20ff45")} options={PACKAGINGS} value={i.packaging} onChange={(packaging) => change({ packaging })} />
      <Row style={{ alignItems: "flex-start" }} gap={12}>
        <View style={{ flex: 3 }}><Field label={_t("m_c7709490")} value={price} onChangeText={(v) => {priceCulture.current=getCulture();setPrice(v);setError("");}} keyboardType="decimal-pad" placeholder={_t("m_d2b3dea0")} /></View>
        <View style={{ flex: 2 }}><Select label={_t("m_d099302b")} options={CURRENCIES} value={i.currency} onChange={(currency) => change({ currency })} /></View>
      </Row>
      <DateField label={_t("m_8b913b0c")} value={i.purchaseDate} onChange={(purchaseDate) => change({ purchaseDate })} />
      <Field label={_t("m_f3327c22")} multiline maxLength={4000} value={i.notes} onChangeText={(notes) => change({ notes })} />
      {children}
      {error ? <ErrorBox text={error} /> : null}
      <Button kind="primary" title={busy ? _t("m_6e20f3cf") : _t("m_80a231d5")} loading={busy} onPress={() => {
        // An empty price means unknown; it is never saved as zero.
        const purchasePrice = price.trim() ? parsePrice(price,priceCulture.current) : null;
        if (price.trim() && purchasePrice === null) return setError(_t("m_be9e094c"));
        submit({ ...i, purchasePrice });
      }} />
    </View>
  );
}

/** Adds a copy. If only the garage step fails, that step alone can be repeated here. */
export function CollectSheet() {
  useHCTranslation(["common"]);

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
      <Sheet title={_t("m_538bffe7")} close={close}>
        <T>{_t("m_7dcadb07")}</T>
        <Button kind="primary" title={_t("m_3bf1d94c")} loading={busy} onPress={() => act(async () => {
          const left = await addToGarages(item.variant_id, failed);
          if (left.length) {
            setFailed(left);
            notify(_t("m_5a533672"));
          } else {
            notify(_t("m_39b252b9"));
            close();
          }
        })} />
        <Button title={_t("m_66e09026")} onPress={close} />
      </Sheet>
    );
  return (
    <Sheet title={owned ? _t("m_2b7a92f5") : _t("m_e3300f5d")} close={close}>
      <T kind="muted">{item.catalog?.title || _t("m_8babf632")}</T>
      <InstanceForm busy={busy} submit={async (instance) => {
        const result = await act(() => addCollectionWithGarages({ variantId: item.variant_id, instance, addCopy: owned }, chosen));
        if (!result || result === true) return;
        notify(result.message);
        if (result.failed.length) setFailed(result.failed);
        else close();
      }}>
        {spaces.data?.items?.length ? (
          <View style={{ gap: 6 }}>
            <T kind="h3">{_t("m_3876cd0c")}</T>
            <T kind="small">{_t("m_5ee3e5b6")}</T>
            {spaces.data.items.map((s: Data) => (
              <Check2 key={s.id} label={_t("m_a2d0203b", {p0: s.name, p1: _ui(s.public ? "Herkese açık" : "Özel"), p2: s.vehicles || 0})} value={chosen.includes(s.id)}
                onChange={(on) => setChosen(on ? [...chosen, s.id] : chosen.filter((id) => id !== s.id))} />
            ))}
          </View>
        ) : null}
      </InstanceForm>
    </Sheet>
  );
}
export function ListButtons({ except, choose, unit = _t("m_0906d412") }: { except?: string; choose: (list: Data) => void; unit?: string }) {
  useHCTranslation(["common"]);

  const { lists, busy } = useApp();
  return <>{lists.filter((l) => l.id !== except).map((l) => <Button key={l.id} title={_t("m_932e11b7", {p0: listDisplayName(l), p1: l.count, p2: unit})} disabled={busy} onPress={() => choose(l)} />)}</>;
}
export function ListPickerSheet() {
  useHCTranslation(["common"]);

  const { picking, chooseList, act } = useApp();
  const router = useRouter();
  if (!picking) return null;
  return (
    <Sheet title={_t("m_b530f451")} close={() => chooseList(null)}>
      {picking.catalog?.title ? <T kind="muted">{picking.catalog.title}</T> : null}
      <ListButtons choose={async (l) => (await act(() => request(`/lists/${l.id}/items`, { variantId: picking.variant_id }), _t("m_6c322f2c"))) && chooseList(null)} />
      <Button kind="link" title={_t("m_67bb59e8")} onPress={() => (chooseList(null), router.push("/lists"))} />
    </Sheet>
  );
}

export function PhotoField({ image, onChange, label = _t("m_86eab998"), disabled }: { image: Photo | null; onChange: (p: Photo | null) => void; label?: string; disabled?: boolean }) {
  useHCTranslation(["common"]);

  const { notify } = useApp();
  const c = useColors();
  const [loading, setLoading] = useState(false);
  return (
    <View style={{ gap: 10 }}>
      {image ? <Image accessibilityLabel={_t("m_64de85b7")} source={{ uri: photoUri(image) }} contentFit="contain" style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.m, backgroundColor: c.photo }} /> : null}
      <Button icon={ImagePlus} title={image ? _t("m_a14703f7") : label} loading={loading} disabled={disabled} onPress={async () => {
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
  useHCTranslation(["common"]);

  const { act, busy } = useApp();
  const [image, setImage] = useState(initialImage);
  const [confirmed, setConfirmed] = useState(false);
  const [consent, setConsent] = useState(false);
  return (
    <Sheet title={_t("m_bdf0e38f")} close={close}>
      <View>
        <T kind="strong">{catalog?.title}</T>
        <T kind="muted">{details(catalog?.sku, variantDetails(catalog))}</T>
      </View>
      <PhotoField image={image} onChange={(p) => (setImage(p), setConfirmed(false))} />
      <Check2 label={_t("m_a0867c05")} value={confirmed} onChange={setConfirmed} />
      <Check2 label={_t("m_4c142c33")} value={consent} onChange={setConsent} />
      <T kind="muted">{_t("m_b8024758")}</T>
      <Button kind="primary" title={busy ? _t("m_c4320737") : _t("m_0e67156d")} loading={busy} disabled={!image || !confirmed || !consent} onPress={async () => {
        if (image && (await act(() => request("/photo-contributions", { variantId, image: payload(image), consent, variantConfirmed: confirmed }), _t("m_f86c9989")))) close();
      }} />
    </Sheet>
  );
}

export function CatalogChangeRequest({ variantId, catalog, close }: { variantId: string; catalog: Data; close: () => void }) {
  useHCTranslation(["common"]);

  const { act, busy } = useApp();
  const c = useColors();
  const fields = EDITABLE_FIELDS.filter(([, key]) => key === "title" || has(catalog, key));
  const original = (key: string) => (known(catalog[key]) ? String(catalog[key]) : "");
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(([, key]) => [key, original(key)])));
  const [note, setNote] = useState("");
  const changed = Object.fromEntries(fields.map(([, key]) => [key, values[key].trim()]).filter(([key, value]) => value && value !== original(key)));
  const count = Object.keys(changed).length;
  return (
    <Sheet title={_t("m_481c2ba6")} close={close}>
      <T><T kind="strong">{catalog.title}</T>{" "}{_t("m_2187648c")}</T>
      {fields.map(([label, key]) => (
        <Field key={key} label={_ui(label) + (known(catalog[key]) ? "" : " " + _t("m_0b417d2a"))} value={values[key]} keyboardType={key === "release_year" ? "number-pad" : "default"} maxLength={key === "title" ? 160 : 120}
          placeholder={known(catalog[key]) ? "" : _t("m_eee0208f")} hint={has(changed, key) ? _t("m_257a9759", {p0: shownValue(catalog[key])}) : undefined}
          style={has(changed, key) ? { borderColor: c.accent } : undefined} onChangeText={(v) => setValues((old) => ({ ...old, [key]: v }))} />
      ))}
      <Field label={_t("m_73b88ea1")} multiline maxLength={1000} value={note} onChangeText={setNote} placeholder={_t("m_2593e1aa")} />
      <Button kind="primary" title={count ? _t("m_162ce312", {p0: count}) : _t("m_56f6ebbc")} disabled={!count} loading={busy} onPress={async () => {
        if (await act(() => request(`/catalog/${variantId}/change-requests`, { changes: changed, note: note.trim() || null }), _t("m_6baaaad6"))) close();
      }} />
      <Button title={_t("m_5ad62e9f")} onPress={close} />
    </Sheet>
  );
}
export function PhotoReport({ photoId, close }: { photoId: string; close: () => void }) {
  useHCTranslation(["common"]);

  const { act, busy } = useApp();
  const [reason, setReason] = useState(reportReasons[0][0]);
  const [notes, setNotes] = useState("");
  return (
    <Sheet title={_t("m_272af07b")} close={close}>
      <Select label={_t("m_c312191b")} options={opts(reportReasons)} value={reason} onChange={setReason} />
      <Field label={_t("m_3ed27d84")} multiline maxLength={1000} value={notes} onChangeText={setNotes} />
      <Button kind="primary" title={_t("m_206f7b30")} loading={busy} onPress={async () => (await act(() => request(`/photos/${photoId}/reports`, { reason, notes }), _t("m_95067f4e"))) && close()} />
    </Sheet>
  );
}

/** Chooses vehicles from the person's own collection: for a list, a garage or the showcase. */
export function CollectionPicker({ title, hint, initial = [], max = 200, action = _t("m_1b281491"), allowEmpty, done, close }: {
  title: string; hint: string; initial?: string[]; max?: number; action?: string; allowEmpty?: boolean; done: (ids: string[]) => Promise<unknown> | unknown; close: () => void;
}) {
  useHCTranslation(["common"]);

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
      <T kind="muted">{_ui(hint)}</T>
      <SearchBox label={_t("m_3d6f395a")} placeholder={_t("m_71026688")} value={q} onChange={setQ} />
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.map((item: Data) => {
              const on = selected.includes(item.variant_id);
              return (
                <Tap key={item.variant_id} disabled={busy || (!on && selected.length >= max)} label={_t("m_37859f2a", {p0: item.catalog.title || _t("m_34fe914a"), p1: on ? _t("m_932a2884") : _t("m_8f4fc576")})} onPress={() => setSelected(on ? selected.filter((x) => x !== item.variant_id) : [...selected, item.variant_id])}
                  style={{ flexDirection: "row", gap: 12, alignItems: "center", padding: 10, borderRadius: radius.m, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : c.surface }}>
                  <View style={{ width: 84, height: 63 }}><VehicleImage item={item} /></View>
                  <View style={{ flex: 1 }}>
                    <T kind="h3">{item.catalog.title || _t("m_34fe914a")}</T>
                    <T kind="small">{details(item.catalog.release_year, item.catalog.series_name, item.catalog.body_color, item.catalog.wheel_types)}</T>
                  </View>
                  {on ? <Badge tone="accent" text={_t("m_f28c7e24")} /> : null}
                </Tap>
              );
            })}
            {!d.items.length ? <Empty title={term ? _t("m_2cf6d7b1") : _t("m_be9ec98f")} text={term ? _t("m_c4571729") : _t("m_972c21dd")} action={term ? undefined : _t("m_739da4a1")} onAction={() => (close(), router.navigate("/catalog"))} /> : null}
            <Steps page={page} setPage={setPage} more={page * 24 < d.total} />
          </>
        )}
      </Resource>
      <T accessibilityLiveRegion="polite" kind="muted">{selected.length}{" "}{_t("m_b3ea5fe5")}{max < 200 ? ` · ${_t("count.atMost", {p0: max})}` : ""}</T>
      <Row>
        <Button title={_t("m_fba63539")} disabled={!selected.length || busy} onPress={() => setSelected([])} style={{ flex: 1 }} />
        <Button kind="primary" title={action} loading={busy} disabled={!selected.length && !allowEmpty} style={{ flex: 1 }} onPress={async () => {
          if ((await done(selected)) !== false) close();
        }} />
      </Row>
    </Sheet>
  );
}

export function CompareSheet({ close }: { close: () => void }) {
  useHCTranslation(["common"]);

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
    <Sheet title={_t("m_af60ba25")} close={close}>
      <T kind="muted">{_t("m_7abdd3ba")}</T>
      {comparisonIds.length < 2 ? <T>{_t("m_8e9d26dd")}</T> : null}
      {state.error ? <ErrorBox text={state.error} /> : state.loading ? <Skeleton rows={2} /> : (
        <>
          <Check2 label={_t("m_d1b01a46")} value={only} onChange={setOnly} />
          <T kind="small">{_t("m_58cc8e79")}</T>
          <ScrollView horizontal accessibilityLabel={_t("m_28c2ae43")}>
            <View>
              <Row gap={0} style={{ alignItems: "flex-start" }}>
                {items.map((item) => (
                  <View key={item.variant_id} style={[cell, { gap: 8 }]}>
                    <View style={{ height: 105, backgroundColor: c.photo, borderRadius: radius.s }}><VehicleImage item={item} /></View>
                    <Tap label={_t("m_e13827ac", {p0: item.catalog.title})} onPress={() => leave(() => router.push(`/vehicle/${item.variant_id}`))}><T kind="h3" color={c.accentText}>{item.catalog.title}</T></Tap>
                    <Button compact title={_t("m_24548309")} label={_t("m_c9713f23", {p0: item.catalog.title})} onPress={() => (comparisonIds.length === 1 && close(), toggleComparison(item.variant_id))} />
                    <T kind="small">{item.owned ? _t("count.copies", {p0: item.owned_copies}) : _t("m_c10bcb1c")}</T>
                    <Button compact title={item.owned ? _t("m_125aea36") : _t("m_ccc726f7")} onPress={() => leave(() => collect(item))} />
                  </View>
                ))}
              </Row>
              {fields.map(([label, key]) => {
                const other = differs(items, key);
                return (
                  <View key={key} style={{ borderTopWidth: 1, borderColor: c.line, backgroundColor: other ? c.accentSoft : undefined }}>
                    <T kind="small" style={{ paddingHorizontal: 10, paddingTop: 8, fontFamily: fonts.bold }}>{_ui(label)}{other ? " " + _t("m_de4c7953") : ""}</T>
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
