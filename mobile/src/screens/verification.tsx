import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { query, request, type Row as Data } from "@/lib/api";
import { payload, type Photo, photoUri, pickPhoto } from "@/lib/photo";
import { useApp, useColors, useResource } from "@/lib/state";
import { day, details, moment, statuses, variantDetails } from "@/lib/tools";
import { Badge, Button, Check2, Empty, Field, opts, Panel, Resource, Row, SearchBox, Select, Sheet, Steps, T, Tap } from "@/ui/kit";
import { radius } from "@/ui/theme";
import { Disclosure } from "./saved-filters";

const FEATURES: Record<string, string> = {
  brand: "Marka", modelName: "Model", productCode: "Ürün kodu", releaseYear: "Yıl", series: "Seri", vehicleType: "Araç tipi", color: "Renk", wheelType: "Jant", tampos: "Baskı ve desenler",
  packagingStatus: "Ambalaj", treasureHuntIndicators: "Treasure Hunt işaretleri", superTreasureHuntIndicators: "Super Treasure Hunt işaretleri", additionalVisualAttributes: "Diğer görsel ayrıntılar", confidenceIndicators: "Güven notları",
};
/** What the photo analysis noticed, always shown as plain text; empty fields are left out. */
export function AiFeatures({ features }: { features?: Data | null }) {
  useHCTranslation(["common","verification"]);

  const rows = Object.entries(FEATURES).map(([key, label]) => [label, [features?.[key]].flat().filter(Boolean)] as const).filter(([, values]) => values.length);
  if (!rows.length) return <T>{_t("m_74c467a2")}</T>;
  return <View style={{ gap: 6 }}>{rows.map(([label, values]) => <Row key={label} style={{ alignItems: "flex-start" }}><T kind="muted" style={{ width: 130 }}>{_ui(label)}</T><T style={{ flex: 1 }}>{values.join(", ")}</T></Row>)}</View>;
}
export function PhotoStrip({ photos, label }: { photos: Pick<Photo, "mimeType" | "data">[]; label: string }) {
  useHCTranslation(["common","verification"]);

  const c = useColors();
  return (
    <Row wrap>
      {photos.map((p, i) => <Image key={i} accessibilityLabel={_t("m_9b637590", {p0: label, p1: i + 1})} source={{ uri: photoUri(p as Photo) }} contentFit="contain" style={{ width: photos.length > 1 ? "48%" : "100%", aspectRatio: 4 / 3, backgroundColor: c.photo, borderRadius: radius.m }} />)}
    </Row>
  );
}
/** Own requests, or with `admin` the review queue of moderators. */
export function VerificationList({ admin }: { admin?: boolean }) {
  useHCTranslation(["common","verification"]);

  const { revision } = useApp();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const state = useResource<Data[]>(`${admin ? "/admin" : ""}/verifications?page=${page}&status=${status}`, revision);
  return (
    <>
      <Select label={_t("m_d82b5135")} value={status} onChange={(v) => (setStatus(v), setPage(1))}
        options={[{ value: "", label: _t("m_2b1d504f") }, ...["Pending", "InReview", "AdditionalInformationRequired", "Approved", "Rejected", "Resolved"].map((s) => ({ value: s, label: statuses[s] }))]} />
      <Resource state={state}>
        {(rows) => rows.length || page > 1 ? (
          <>
            {rows.map((r) => (
              <Tap key={r.id} label={_t("m_e47677d7", {p0: r.result?.ai?.features?.modelName || _ui("Tanımlanamayan araç"), p1: statuses[r.status]})} onPress={() => setSelected(r.id)}>
                <Panel>
                  <T kind="h3">{r.result?.ai?.features?.modelName || _t("m_ee7d4d75")}</T>
                  <T>{r.description || _t("m_d904efa7")}</T>
                  <Row style={{ justifyContent: "space-between" }}><T kind="small">{moment(r.created_at)}</T><Badge text={_ui(statuses[r.status])} /></Row>
                </Panel>
              </Tap>
            ))}
            <Steps page={page} setPage={setPage} more={rows.length === 24} />
          </>
        ) : (
          <Empty title={status ? _t("m_acb0e713") : admin ? _t("m_86ed213f") : _t("m_04bce26e")}
            text={admin ? _t("m_dc743da2") : _t("m_6a8d9e7d")}
            action={admin ? undefined : _t("m_9f0fbc9c")} onAction={() => router.navigate("/scan")} />
        )}
      </Resource>
      {selected ? <Review id={selected} admin={!!admin} close={() => setSelected(null)} /> : null}
    </>
  );
}
type Choice = { id: string; label: string };
const describe = (c: Data) => `${c.title} · ${c.release_year ?? _t("m_f621e557")} · ${c.body_color ?? _t("m_448613cd")} · ${c.wheel_types ?? _t("m_4a7daa12")}`;

function Review({ id, admin, close }: { id: string; admin: boolean; close: () => void }) {
  useHCTranslation(["common","verification"]);

  const { revision } = useApp();
  const router = useRouter();
  const [variant, setVariant] = useState<Choice | null>(null);
  const state = useResource<Data>(`${admin ? "/admin" : ""}/verifications/${id}`, revision);
  const openVehicle = (variantId: string) => {
    close();
    router.push(`/vehicle/${variantId}` as Href);
  };
  return (
    <Sheet title={_t("m_65fc1739")} close={close}>
      <Resource state={state}>
        {({ request: r, history, analyses = [] }) => (
          <>
            <Badge text={_ui(statuses[r.status])} tone="accent" />
            {r.description ? <T>{r.description}</T> : null}
            {r.photos.length ? <PhotoStrip photos={r.photos} label={_t("m_ec721a40")} /> : <T kind="muted">{_t("m_880403da")}</T>}
            <T kind="h3">{_t("m_f2b48889")}{r.result.ai.isMock ? " " + _t("m_bff03685") : ""}</T>
            <AiFeatures features={r.result.ai.features} />
            <T kind="h3">{_t("m_dca89caa")}</T>
            <T>{r.result.ai.features?.candidateSuggestions?.join(", ") || _t("m_19878bd6")}</T>
            <T kind="h3">{_t("m_40a5fd74")}</T>
            {!r.result.matches?.length ? <T>{_t("m_ee1cdea0")}</T> : null}
            {r.result.matches?.map((m: Data) => (
              <Tap key={m.variantId} label={_t("m_e49135fe", {p0: m.catalog.title, p1: m.score})} onPress={() => (admin ? setVariant({ id: m.variantId, label: describe(m.catalog) }) : openVehicle(m.variantId))}>
                <Panel><T kind="strong">{details(m.catalog.title, variantDetails(m.catalog))}</T><T kind="small">{m.score}{" "}{_t("m_a0243bc9")}{" "}{m.reasons.join(", ")}</T></Panel>
              </Tap>
            ))}
            <T kind="h3">{_t("m_3cdd01ac")}</T>
            {analyses.length > 1 ? <Disclosure title={_t("m_d9aa4a14", {p0: analyses.length})}>{analyses.map((a: Data) => <PreviousAnalysis key={a.id} analysis={a} />)}</Disclosure> : null}
            {history.map((h: Data, i: number) => <Panel key={i}><T kind="strong">{_ui(statuses[h.status])}</T>{h.notes ? <T>{h.notes}</T> : null}<T kind="small">{moment(h.created_at)}</T></Panel>)}
            {r.variant_id ? <Button kind="primary" title={_t("m_ec2e39e3")} onPress={() => openVehicle(r.variant_id)} /> : null}
            {!admin && ["Pending", "InReview", "AdditionalInformationRequired"].includes(r.status) ? <Supplement r={r} close={close} /> : null}
            {admin ? <Decision id={id} r={r} variant={variant} setVariant={setVariant} close={close} /> : null}
          </>
        )}
      </Resource>
    </Sheet>
  );
}
function PreviousAnalysis({ analysis: a }: { analysis: Data }) {
  useHCTranslation(["common","verification"]);

  return <Disclosure title={_t("m_181d24fb", {p0: moment(a.created_at), p1: _ui(a.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz")})}><AnalysisPhotos id={a.id} /></Disclosure>;
}
function AnalysisPhotos({ id }: { id: string }) {
  useHCTranslation(["common","verification"]);

  const state = useResource<Data>("/recognitions/" + id);
  return <Resource state={state}>{(a) => <><PhotoStrip photos={a.photos} label={_t("m_818ae8a9")} /><AiFeatures features={a.result?.ai?.features} /></>}</Resource>;
}
function Supplement({ r, close }: { r: Data; close: () => void }) {
  useHCTranslation(["common","verification"]);

  const { act, busy, notify } = useApp();
  const [images, setImages] = useState<Photo[]>([]);
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState(false);
  return (
    <Disclosure title={_t("m_f3105a47")}>
      <Button title={images.length ? _t("m_17a875c4", {p0: images.length}) : _t("m_974afde7")} disabled={images.length >= 4 || busy} onPress={async () => {
        try {
          const photo = await pickPhoto();
          if (photo) (setImages((old) => [...old, photo].slice(0, 4)), setConsent(false));
        } catch (e) {
          notify((e as Error).message);
        }
      }} />
      {images.length ? <><PhotoStrip photos={images} label={_t("m_6ea3be0f")} /><Button compact title={_t("m_889462b2")} onPress={() => (setImages([]), setConsent(false))} /></> : null}
      <Field label={_t("m_3ed27d84")} multiline maxLength={4000} value={description} onChangeText={setDescription} />
      {images.length ? <Check2 label={_t("m_59732b00")} value={consent} onChange={setConsent} /> : null}
      <Button kind="primary" title={_t("m_ee708392")} loading={busy} disabled={!description.trim() || (images.length > 0 && !consent)} onPress={async () => {
        const sent = await act(async () => {
          let analysisId = r.analysis_id;
          if (images.length) analysisId = (await request<Data>("/recognitions", { scanType: r.scan_type, images: images.map(payload), aiConsent: true })).id;
          await request(`/verifications/${r.id}/supplements`, { analysisId, description, version: r.version });
        }, _t("m_809ea99c"));
        if (sent) close();
      }} />
    </Disclosure>
  );
}
/** Catalog search used by reviewers to pick the right variant. */
export function VariantSearch({ choose, selected }: { choose: (item: Data) => void; selected?: string }) {
  useHCTranslation(["common","verification"]);

  const c = useColors();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const state = useResource<Data>(search ? "/catalog?" + query({ pageSize: 5, q: search }) : null);
  return (
    <>
      <SearchBox label={_t("m_8dec4fc9")} placeholder={_t("m_79222eec")} value={term} onChange={setTerm} />
      <Button title={_t("m_9efb58a1")} disabled={!term.trim()} onPress={() => setSearch(term.trim())} />
      {search ? (
        <Resource state={state} rows={1}>
          {(d) => (
            <>
              {!d.items.length ? <T>{_t("m_f10b8afe")}</T> : null}
              {d.items.map((i: Data) => (
                <Tap key={i.variant_id} label={_t("m_cc568d2e", {p0: i.catalog.title, p1: selected === i.variant_id ? _t("m_edde88c2") : ""})} onPress={() => choose(i)}>
                  <Panel style={selected === i.variant_id ? { borderColor: c.accent } : undefined}><T kind="strong">{i.catalog.title}</T><T kind="small">{details(i.catalog.sku, describe(i.catalog).split(" · ").slice(1).join(" · "))}</T></Panel>
                </Tap>
              ))}
            </>
          )}
        </Resource>
      ) : null}
    </>
  );
}
const DECISIONS = opts([["InReview", "İncelemeye Al"], ["AdditionalInformationRequired", "Ek Fotoğraf / Açıklama İste"], ["Resolved", "Çeşitle Eşleştir ve Sonuçlandır"], ["Rejected", "Reddet"]]);
function Decision({ id, r, variant, setVariant, close }: { id: string; r: Data; variant: Choice | null; setVariant: (v: Choice) => void; close: () => void }) {
  useHCTranslation(["common","verification"]);

  const { act, busy } = useApp();
  const [status, setStatus] = useState("InReview");
  const [notes, setNotes] = useState("");
  const [related, setRelated] = useState<string | null>(r.related_id ?? null);
  return (
    <>
      <T kind="h3">{_t("m_7a280fb8")}</T>
      <VariantSearch selected={variant?.id} choose={(i) => setVariant({ id: i.variant_id, label: describe(i.catalog) })} />
      <T>{_t("m_8ce16b32")}{" "}{variant?.label || (r.variant_id ? _t("m_297e3022") : _t("m_36142516"))}</T>
      <RelatedRequests excludeId={id} value={related} onChange={setRelated} />
      <Select label={_t("m_2727fa6a")} options={DECISIONS} value={status} onChange={setStatus} />
      <Field label={_t("m_be1a07bd")} multiline maxLength={4000} value={notes} onChangeText={setNotes} />
      <Button kind="primary" title={_t("m_6b8867b2")} loading={busy} disabled={!notes.trim()} onPress={async () =>
        (await act(() => request("/admin/verifications/" + id, { status, notes, variantId: variant?.id || r.variant_id, version: r.version, relatedId: related }, "PUT"), _t("m_184cb90b"))) && close()} />
    </>
  );
}
function RelatedRequests({ excludeId, value, onChange }: { excludeId: string; value: string | null; onChange: (v: string | null) => void }) {
  useHCTranslation(["common","verification"]);

  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const state = useResource<Data[]>("/admin/verifications/options?" + query({ q: term }));
  const rows = (state.data ?? []).filter((r) => r.id !== excludeId);
  return (
    <>
      <T kind="h3">{_t("m_c64bedff")}</T>
      <T kind="muted">{_t("m_00b168cb")}</T>
      <Field label={_t("m_b10935f0")} maxLength={160} placeholder={_t("m_69adba7c")} value={q} onChangeText={setQ} />
      <Select label={_t("m_d47dc81e")} value={value || ""} onChange={(v) => onChange(v || null)} options={[
        { value: "", label: _t("m_9adf68a0") },
        ...(value && !rows.some((o) => o.id === value) ? [{ value, label: _t("m_1bff66ad") }] : []),
        ...rows.map((r) => ({ value: r.id, label: `${r.model_name || _t("m_ee7d4d75")} · ${r.description?.slice(0, 60) || _t("m_94936bd1")} · ${statuses[r.status]} · ${day(r.created_at)}` })),
      ]} />
      {state.error ? <T kind="muted">{state.error}</T> : null}
    </>
  );
}
