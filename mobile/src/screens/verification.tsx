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
  const rows = Object.entries(FEATURES).map(([key, label]) => [label, [features?.[key]].flat().filter(Boolean)] as const).filter(([, values]) => values.length);
  if (!rows.length) return <T>Fotoğraftan ayırt edici bir özellik okunamadı.</T>;
  return <View style={{ gap: 6 }}>{rows.map(([label, values]) => <Row key={label} style={{ alignItems: "flex-start" }}><T kind="muted" style={{ width: 130 }}>{label}</T><T style={{ flex: 1 }}>{values.join(", ")}</T></Row>)}</View>;
}
export function PhotoStrip({ photos, label }: { photos: Pick<Photo, "mimeType" | "data">[]; label: string }) {
  const c = useColors();
  return (
    <Row wrap>
      {photos.map((p, i) => <Image key={i} accessibilityLabel={`${label} ${i + 1}`} source={{ uri: photoUri(p as Photo) }} contentFit="contain" style={{ width: photos.length > 1 ? "48%" : "100%", aspectRatio: 4 / 3, backgroundColor: c.photo, borderRadius: radius.m }} />)}
    </Row>
  );
}
/** Own requests, or with `admin` the review queue of moderators. */
export function VerificationList({ admin }: { admin?: boolean }) {
  const { revision } = useApp();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const state = useResource<Data[]>(`${admin ? "/admin" : ""}/verifications?page=${page}&status=${status}`, revision);
  return (
    <>
      <Select label="Talep durumu" value={status} onChange={(v) => (setStatus(v), setPage(1))}
        options={[{ value: "", label: "Tüm talepler" }, ...["Pending", "InReview", "AdditionalInformationRequired", "Approved", "Rejected", "Resolved"].map((s) => ({ value: s, label: statuses[s] }))]} />
      <Resource state={state}>
        {(rows) => rows.length || page > 1 ? (
          <>
            {rows.map((r) => (
              <Tap key={r.id} label={`${r.result?.ai?.features?.modelName || "Tanımlanamayan araç"}, ${statuses[r.status]}. Talebi aç`} onPress={() => setSelected(r.id)}>
                <Panel>
                  <T kind="h3">{r.result?.ai?.features?.modelName || "Tanımlanamayan araç"}</T>
                  <T>{r.description || "Kullanıcı adaylardan hiçbirini seçmedi."}</T>
                  <Row style={{ justifyContent: "space-between" }}><T kind="small">{moment(r.created_at)}</T><Badge text={statuses[r.status]} /></Row>
                </Panel>
              </Tap>
            ))}
            <Steps page={page} setPage={setPage} more={rows.length === 24} />
          </>
        ) : (
          <Empty title={status ? "Bu durumda talep yok." : admin ? "Bekleyen talep yok." : "Henüz doğrulama talebin yok."}
            text={admin ? "Kullanıcıların gönderdiği doğrulama talepleri burada görünür." : "Eşleşmeyen araçların için tarama sonucundan doğrulama talebi oluşturabilirsin."}
            action={admin ? undefined : "Araç Tara"} onAction={() => router.navigate("/scan")} />
        )}
      </Resource>
      {selected ? <Review id={selected} admin={!!admin} close={() => setSelected(null)} /> : null}
    </>
  );
}
type Choice = { id: string; label: string };
const describe = (c: Data) => `${c.title} · ${c.release_year ?? "Yıl bilinmiyor"} · ${c.body_color ?? "Renk bilinmiyor"} · ${c.wheel_types ?? "Jant bilinmiyor"}`;

function Review({ id, admin, close }: { id: string; admin: boolean; close: () => void }) {
  const { revision } = useApp();
  const router = useRouter();
  const [variant, setVariant] = useState<Choice | null>(null);
  const state = useResource<Data>(`${admin ? "/admin" : ""}/verifications/${id}`, revision);
  const openVehicle = (variantId: string) => {
    close();
    router.push(`/vehicle/${variantId}` as Href);
  };
  return (
    <Sheet title="Araç Doğrulama Talebi" close={close}>
      <Resource state={state}>
        {({ request: r, history, analyses = [] }) => (
          <>
            <Badge text={statuses[r.status]} tone="accent" />
            {r.description ? <T>{r.description}</T> : null}
            {r.photos.length ? <PhotoStrip photos={r.photos} label="Kullanıcının yüklediği fotoğraf" /> : <T kind="muted">Saklama süresi dolan fotoğraflar silindi.</T>}
            <T kind="h3">Yapay zekânın gözlemleri{r.result.ai.isMock ? " · Demo" : ""}</T>
            <AiFeatures features={r.result.ai.features} />
            <T kind="h3">Gemini aday önerileri (doğrulanmış katalog değildir)</T>
            <T>{r.result.ai.features?.candidateSuggestions?.join(", ") || "Öneri yok."}</T>
            <T kind="h3">Katalog eşleşmeleri</T>
            {!r.result.matches?.length ? <T>Eşleşen katalog kaydı yok.</T> : null}
            {r.result.matches?.map((m: Data) => (
              <Tap key={m.variantId} label={`${m.catalog.title}, ${m.score} puan`} onPress={() => (admin ? setVariant({ id: m.variantId, label: describe(m.catalog) }) : openVehicle(m.variantId))}>
                <Panel><T kind="strong">{details(m.catalog.title, variantDetails(m.catalog))}</T><T kind="small">{m.score} puan: {m.reasons.join(", ")}</T></Panel>
              </Tap>
            ))}
            <T kind="h3">Talep geçmişi</T>
            {analyses.length > 1 ? <Disclosure title={`Önceki analizler (${analyses.length})`}>{analyses.map((a: Data) => <PreviousAnalysis key={a.id} analysis={a} />)}</Disclosure> : null}
            {history.map((h: Data, i: number) => <Panel key={i}><T kind="strong">{statuses[h.status]}</T>{h.notes ? <T>{h.notes}</T> : null}<T kind="small">{moment(h.created_at)}</T></Panel>)}
            {r.variant_id ? <Button kind="primary" title="Eşleştirilen Aracı Gör" onPress={() => openVehicle(r.variant_id)} /> : null}
            {!admin && ["Pending", "InReview", "AdditionalInformationRequired"].includes(r.status) ? <Supplement r={r} close={close} /> : null}
            {admin ? <Decision id={id} r={r} variant={variant} setVariant={setVariant} close={close} /> : null}
          </>
        )}
      </Resource>
    </Sheet>
  );
}
function PreviousAnalysis({ analysis: a }: { analysis: Data }) {
  return <Disclosure title={`${moment(a.created_at)} · ${a.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz"}`}><AnalysisPhotos id={a.id} /></Disclosure>;
}
function AnalysisPhotos({ id }: { id: string }) {
  const state = useResource<Data>("/recognitions/" + id);
  return <Resource state={state}>{(a) => <><PhotoStrip photos={a.photos} label="Önceki analiz fotoğrafı" /><AiFeatures features={a.result?.ai?.features} /></>}</Resource>;
}
function Supplement({ r, close }: { r: Data; close: () => void }) {
  const { act, busy, notify } = useApp();
  const [images, setImages] = useState<Photo[]>([]);
  const [description, setDescription] = useState("");
  const [consent, setConsent] = useState(false);
  return (
    <Disclosure title="Bu Talebe Ek Fotoğraf / Açıklama Gönder">
      <Button title={images.length ? `Fotoğraf ekle · ${images.length}/4` : "Ek fotoğraf seç (isteğe bağlı)"} disabled={images.length >= 4 || busy} onPress={async () => {
        try {
          const photo = await pickPhoto();
          if (photo) (setImages((old) => [...old, photo].slice(0, 4)), setConsent(false));
        } catch (e) {
          notify((e as Error).message);
        }
      }} />
      {images.length ? <><PhotoStrip photos={images} label="Ek fotoğraf" /><Button compact title="Fotoğrafları kaldır" onPress={() => (setImages([]), setConsent(false))} /></> : null}
      <Field label="Açıklama" multiline maxLength={4000} value={description} onChangeText={setDescription} />
      {images.length ? <Check2 label="Ek fotoğrafların Google Gemini'ye gönderilmesine izin veriyorum. Fotoğraflarım 30 gün saklanır ve kötüye kullanımı önlemek için yetkili yöneticiler inceleyebilir." value={consent} onChange={setConsent} /> : null}
      <Button kind="primary" title="Aynı Talebe Ekle" loading={busy} disabled={!description.trim() || (images.length > 0 && !consent)} onPress={async () => {
        const sent = await act(async () => {
          let analysisId = r.analysis_id;
          if (images.length) analysisId = (await request<Data>("/recognitions", { scanType: r.scan_type, images: images.map(payload), aiConsent: true })).id;
          await request(`/verifications/${r.id}/supplements`, { analysisId, description, version: r.version });
        }, "Ek bilgi aynı talebe eklendi.");
        if (sent) close();
      }} />
    </Disclosure>
  );
}
/** Catalog search used by reviewers to pick the right variant. */
export function VariantSearch({ choose, selected }: { choose: (item: Data) => void; selected?: string }) {
  const c = useColors();
  const [term, setTerm] = useState("");
  const [search, setSearch] = useState("");
  const state = useResource<Data>(search ? "/catalog?" + query({ pageSize: 5, q: search }) : null);
  return (
    <>
      <SearchBox label="Katalogda çeşit ara" placeholder="Model veya ürün kodu" value={term} onChange={setTerm} />
      <Button title="Ara" disabled={!term.trim()} onPress={() => setSearch(term.trim())} />
      {search ? (
        <Resource state={state} rows={1}>
          {(d) => (
            <>
              {!d.items.length ? <T>Bu aramaya uygun araç yok.</T> : null}
              {d.items.map((i: Data) => (
                <Tap key={i.variant_id} label={`${i.catalog.title}${selected === i.variant_id ? ", seçili" : ""}`} onPress={() => choose(i)}>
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
  const { act, busy } = useApp();
  const [status, setStatus] = useState("InReview");
  const [notes, setNotes] = useState("");
  const [related, setRelated] = useState<string | null>(r.related_id ?? null);
  return (
    <>
      <T kind="h3">Doğru katalog çeşidini bul</T>
      <VariantSearch selected={variant?.id} choose={(i) => setVariant({ id: i.variant_id, label: describe(i.catalog) })} />
      <T>Seçilen çeşit: {variant?.label || (r.variant_id ? "Daha önce eşleştirilmiş çeşit" : "Seçilmedi")}</T>
      <RelatedRequests excludeId={id} value={related} onChange={setRelated} />
      <Select label="İşlem" options={DECISIONS} value={status} onChange={setStatus} />
      <Field label="Yönetici açıklaması" multiline maxLength={4000} value={notes} onChangeText={setNotes} />
      <Button kind="primary" title="Talebi Güncelle" loading={busy} disabled={!notes.trim()} onPress={async () =>
        (await act(() => request("/admin/verifications/" + id, { status, notes, variantId: variant?.id || r.variant_id, version: r.version, relatedId: related }, "PUT"), "Talep güncellendi; kullanıcıya bildirim gönderildi.")) && close()} />
    </>
  );
}
function RelatedRequests({ excludeId, value, onChange }: { excludeId: string; value: string | null; onChange: (v: string | null) => void }) {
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
      <T kind="h3">İlişkili Talep (isteğe bağlı)</T>
      <T kind="muted">Aynı araca ait olabilecek talepleri ilişkilendirebilirsin. Kayıtlar veya araç çeşitleri birleştirilmez.</T>
      <Field label="İlişkili talep ara" maxLength={160} placeholder="Model veya açıklama ara" value={q} onChangeText={setQ} />
      <Select label="İlişkilendirilecek talep" value={value || ""} onChange={(v) => onChange(v || null)} options={[
        { value: "", label: "İlişkilendirme yok" },
        ...(value && !rows.some((o) => o.id === value) ? [{ value, label: "Mevcut ilişkili talep" }] : []),
        ...rows.map((r) => ({ value: r.id, label: `${r.model_name || "Tanımlanamayan araç"} · ${r.description?.slice(0, 60) || "Açıklama yok"} · ${statuses[r.status]} · ${day(r.created_at)}` })),
      ]} />
      {state.error ? <T kind="muted">{state.error}</T> : null}
    </>
  );
}
