import { useRouter } from "expo-router";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { details, fieldLabel, moment, reportReasons, shownValue, statuses, variantDetails } from "@/lib/tools";
import { Badge, Button, Check2, Field, opts, Pager, Panel, Resource, Row, Select, Sheet, Steps, T, Tap } from "@/ui/kit";
import { RemoteImage } from "@/ui/vehicle";
import { VariantSearch } from "./verification";

const who = (name?: string | null) => name || "Adı kayıtlı değil";
const Meta = ({ rows }: { rows: [string, string][] }) => <>{rows.map(([k, v]) => <Row key={k} style={{ alignItems: "flex-start" }}><T kind="small" style={{ width: 128 }}>{k}</T><T kind="small" style={{ flex: 1 }}>{v}</T></Row>)}</>;

export function PhotoContributions() {
  const { revision, act, busy } = useApp();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<Data | null>(null);
  const [decision, setDecision] = useState("Approved");
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState("");
  const state = useResource<Data[]>("/admin/photo-contributions?page=" + page, revision);
  return (
    <>
      <T kind="h2">Fotoğraf Katkıları</T>
      <Resource state={state} rows={1}>
        {(rows) => (
          <>
            {!rows.length ? <T kind="muted">Onay bekleyen fotoğraf yok.</T> : null}
            {rows.map((p) => (
              <Panel key={p.id}>
                <T kind="h3">{p.catalog.title}</T>
                <T kind="muted">{details(p.catalog.sku, variantDetails(p.catalog))}</T>
                <Button title="Fotoğrafı incele" onPress={() => (setDecision("Approved"), setConfirmed(false), setReason(""), setChosen(p))} />
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={rows.length === 24} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title="Fotoğraf Katkısını İncele" close={() => setChosen(null)}>
          <T kind="h3">{chosen.catalog.title}</T>
          <T kind="muted">{details(chosen.catalog.sku, chosen.catalog.series_name, variantDetails(chosen.catalog), chosen.catalog.rarity)}</T>
          <Button kind="link" title="Katalog detayını aç" onPress={() => (setChosen(null), router.push(`/vehicle/${chosen.variant_id}`))} />
          <RemoteImage path={`/photos/${chosen.id}`} label="Onay bekleyen kullanıcı fotoğrafı" />
          <T>Kullanıcı araç eşleşmesini ve paylaşım iznini onayladı.</T>
          <Select label="Karar" options={opts([["Approved", "Onayla ve yayımla"], ["Rejected", "Reddet"]])} value={decision} onChange={setDecision} />
          <Check2 label="Doğru varyantı gösteriyor; kalite ve içerik uygun, kişisel bilgi içermiyor." value={confirmed} onChange={setConfirmed} />
          <Field label={decision === "Rejected" ? "Reddetme gerekçesi" : "Not (isteğe bağlı)"} multiline maxLength={1000} value={reason} onChangeText={setReason} />
          <T kind="muted">İlk onayda kullanıcıya 1 Hot Point verilir.</T>
          <Button kind="primary" title="Kararı kaydet" loading={busy} disabled={decision === "Rejected" && !reason.trim()} onPress={async () =>
            (await act(() => request(`/admin/photo-contributions/${chosen.id}/review`, { decision, reason, confirmed }, "PUT"), "Fotoğraf kararı kaydedildi.")) && setChosen(null)} />
        </Sheet>
      ) : null}
    </>
  );
}
export function CatalogChanges() {
  const { revision, act, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const state = useResource<Data>("/admin/catalog-changes?page=" + page, revision);
  const review = (id: string, decision: string, text?: string) => act(() => request(`/admin/catalog-changes/${id}/review`, { decision, reason: text || null }, "PUT"),
    decision === "Approved" ? "Düzeltme onaylandı, katalog güncellendi." : "Düzeltme önerisi reddedildi.");
  return (
    <>
      <T kind="h2">Bilgi Düzeltme Talepleri</T>
      <Resource state={state} rows={1}>
        {(d) => d.items?.length ? (
          <>
            {d.items.map((r: Data) => (
              <Panel key={r.id}>
                <Tap label={`${r.title} detayları`} onPress={() => router.push(`/vehicle/${r.variant_id}`)}><T kind="h3" color={c.accentText}>{r.title}</T></Tap>
                <T kind="small">{who(r.requester_name)} · {moment(r.created_at)}</T>
                {Object.entries<Data>(r.changes).map(([key, change]) => (
                  <Panel key={key} style={{ gap: 2, padding: 10 }}>
                    <T kind="strong">{fieldLabel[key] || key}</T>
                    <T kind="muted">Mevcut: {shownValue(change.from)}</T>
                    <T>Önerilen: {String(change.to)}</T>
                  </Panel>
                ))}
                {r.note ? <T kind="muted">“{r.note}”</T> : null}
                <Row>
                  <Button kind="primary" title="Onayla" disabled={busy} onPress={() => void review(r.id, "Approved")} style={{ flex: 1 }} />
                  <Button kind="danger" title="Reddet" disabled={busy} onPress={() => (setReason(""), setRejecting(r.id))} style={{ flex: 1 }} />
                </Row>
              </Panel>
            ))}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        ) : <T kind="muted">Onay bekleyen düzeltme önerisi yok.</T>}
      </Resource>
      {rejecting ? (
        <Sheet title="Düzeltme Önerisini Reddet" close={() => setRejecting(null)}>
          <Field label="Reddetme gerekçesi" multiline maxLength={1000} value={reason} onChangeText={setReason} />
          <Button kind="danger" title="Reddet" loading={busy} disabled={!reason.trim()} onPress={async () => (await review(rejecting, "Rejected", reason.trim())) && setRejecting(null)} />
          <Button title="Vazgeç" onPress={() => setRejecting(null)} />
        </Sheet>
      ) : null}
    </>
  );
}
const VARIANT_FIELDS: [string, string][] = [["sku", "Ürün kodu"], ["oem", "Marka"], ["release_year", "Çıkış yılı"], ["series_name", "Seri"], ["segment", "Kategori"], ["body_color", "Renk"], ["wheel_types", "Jant"], ["scale", "Ölçek"], ["mainline_index", "Mainline numarası"], ["series_index", "Seri numarası"], ["rarity", "Kaynak nadirlik etiketi"]];
export function ManufacturerRecords() {
  const [form, setForm] = useState<"model" | "variant" | null>(null);
  return (
    <Panel>
      <T kind="h2">Doğrulanmış Üretici Kaydı</T>
      <T>Yeni araç kaydı yalnız güvenilir üretici belgesiyle oluşturulur. Gemini önerileri üretici verisi değildir. Mevcut çeşitleri ürün koduna göre birleştirme.</T>
      <Button title="+ Araç Modeli Oluştur" onPress={() => setForm("model")} />
      <Button title="+ Kataloğa Yeni Çeşit Ekle" onPress={() => setForm("variant")} />
      {form ? <RecordForm key={form} variant={form === "variant"} close={() => setForm(null)} /> : null}
    </Panel>
  );
}
function RecordForm({ variant, close }: { variant: boolean; close: () => void }) {
  const { act, busy, revision, notify } = useApp();
  const models = useResource<Data[]>(variant ? "/admin/catalog/models" : null, revision);
  const [f, set] = useState<Record<string, string>>({});
  const [verified, setVerified] = useState(false);
  const input = (key: string, label: string, props: object = {}) => <Field key={key} label={label} maxLength={500} value={f[key] ?? ""} onChangeText={(v: string) => set((old) => ({ ...old, [key]: v }))} {...props} />;
  const missing = ["url", "title", ...(variant ? ["modelId", "sourceId", "evidence"] : [])].some((k) => !f[k]?.trim()) || (variant && !verified);
  const save = async () => {
    if (!variant) {
      if (await act(() => request("/admin/catalog/models", { brand: f.brand || null, modelName: f.title, vehicleType: f.type || null, sourceUrl: f.url }), "Model oluşturuldu.")) close();
      return;
    }
    const catalog: Data = { title: f.title };
    // An empty field stays absent: unknown is never sent as an empty text or zero.
    for (const [key] of VARIANT_FIELDS) if (f[key]) catalog[key] = key === "release_year" ? Number(f[key]) : f[key];
    const result = await act(() => request<Data>("/admin/catalog/variants", { sourceUrl: f.url, sourceRecordId: f.sourceId, evidence: f.evidence, manufacturerVerified: true, modelId: f.modelId, catalog }), "Katalog çeşidi oluşturuldu.");
    if (result) {
      close();
      if (typeof result === "object") notify("Çeşit oluşturuldu: " + result.id);
    }
  };
  return (
    <Sheet title={variant ? "Üretici Bilgileriyle Çeşit Ekle" : "Üretici Verisinden Model"} close={close}>
      {input("url", "Üretici belge bağlantısı", { placeholder: "https://…mattel.com/…", keyboardType: "url", autoCapitalize: "none", autoCorrect: false })}
      {input("title", "Model adı", { maxLength: 160 })}
      {variant ? (
        <>
          <Select label="Araç modeli" placeholder="Doğrulanmış model seç" options={(models.data ?? []).map((m) => ({ value: m.id, label: details(m.brand, m.model_name) }))} value={f.modelId ?? ""} onChange={(modelId) => set((old) => ({ ...old, modelId }))} />
          {input("sourceId", "Üreticinin bu çeşide verdiği benzersiz kimlik", { maxLength: 160, placeholder: "Yalnız SKU değildir" })}
          {VARIANT_FIELDS.map(([key, label]) => input(key, label, key === "release_year" ? { keyboardType: "number-pad", maxLength: 4 } : {}))}
          {input("evidence", "Doğrulama gerekçesi", { multiline: true, maxLength: 4000 })}
          <Check2 label="Bu çeşidi güvenilir üretici belgesinden doğruladım; Gemini önerisini kaynak olarak kullanmadım." value={verified} onChange={setVerified} />
        </>
      ) : <>{input("brand", "Marka", { maxLength: 100 })}{input("type", "Araç tipi", { maxLength: 100 })}</>}
      <Button kind="primary" title="Kaydı Oluştur" loading={busy} disabled={missing} onPress={() => void save()} />
    </Sheet>
  );
}
export function PhotoReports() {
  const { revision, act, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const state = useResource<Data[]>("/admin/photo-reports", revision);
  const [sheet, setSheet] = useState<{ kind: "remove" | "move"; r: Data } | null>(null);
  const [reason, setReason] = useState("");
  const [target, setTarget] = useState<Data | null>(null);
  const open = (kind: "remove" | "move", r: Data) => (setReason(""), setTarget(null), setSheet({ kind, r }));
  const close = () => setSheet(null);
  const reasons = Object.fromEntries(reportReasons);
  return (
    <>
      <T kind="h2">Fotoğraf Şikâyetleri</T>
      <Resource state={state} rows={1}>
        {(rows) => (
          <>
            {!rows.length ? <T kind="muted">Şikâyet bulunmuyor.</T> : null}
            {rows.map((r) => {
              const live = r.status === "Approved";
              return (
                <Panel key={r.id}>
                  {live ? <RemoteImage path={`/photos/${r.photo_id}`} label="Şikâyet edilen katalog fotoğrafı" /> : <T kind="muted">Fotoğraf yayında değil</T>}
                  <Row><T kind="h3" style={{ flex: 1 }}>{reasons[r.reason] || r.reason}</T><Badge text={statuses[r.status] ?? r.status} /></Row>
                  {r.notes ? <T>“{r.notes}”</T> : null}
                  {r.variant_id ? <Tap label="Araç detayları" onPress={() => router.push(`/vehicle/${r.variant_id}`)}><T kind="strong" color={c.accentText}>{r.catalog?.title || "Araç detayları"}</T></Tap> : null}
                  <Meta rows={[["Fotoğrafı ekleyen", who(r.photo_owner_name)], ["Eklenme", r.photo_created_at ? moment(r.photo_created_at) : "Bilinmiyor"], ["Onaylayan", r.reviewed_at ? who(r.reviewer_name) : "Henüz incelenmedi"], ["Onay", r.reviewed_at ? moment(r.reviewed_at) : "—"], ["Şikâyet eden", who(r.reporter_name)], ["Şikâyet", moment(r.created_at)]]} />
                  {live ? <Button title="Doğru Çeşide Taşı" onPress={() => open("move", r)} /> : null}
                  {r.status !== "Removed" ? <Button kind="danger" title="Fotoğrafı Kaldır" disabled={busy} onPress={() => open("remove", r)} /> : null}
                </Panel>
              );
            })}
          </>
        )}
      </Resource>
      {sheet?.kind === "remove" ? (
        <Sheet title="Fotoğrafı Kaldır" close={close}>
          <T>{sheet.r.catalog?.title ? `${sheet.r.catalog.title} · ` : ""}Fotoğraf yayından kaldırılır ve katalogda artık görünmez.</T>
          <Field label="Kaldırma gerekçesi (isteğe bağlı)" multiline maxLength={1000} placeholder="Örneğin: Görsel bu araca ait değil." value={reason} onChangeText={setReason} />
          <Button kind="danger" title="Fotoğrafı Kaldır" loading={busy} onPress={async () => (await act(() => request("/admin/photos/" + sheet.r.photo_id, { reason: reason.trim() || null }, "DELETE"), "Fotoğraf yayından kaldırıldı.")) && close()} />
          <Button title="Vazgeç" onPress={close} />
        </Sheet>
      ) : null}
      {sheet?.kind === "move" ? (
        <Sheet title="Fotoğrafı Doğru Çeşide Taşı" close={close}>
          <T>Hedef çeşit için yeniden yapay zekâ kontrolü yapılır. Doğrulanamayan fotoğraf yayımlanmaz.</T>
          <VariantSearch selected={target?.variant_id} choose={setTarget} />
          {target ? (
            <>
              <T>Seçilen: {details(target.catalog.title, variantDetails(target.catalog))}</T>
              <Field label="Düzeltme gerekçesi" multiline maxLength={1000} value={reason} onChangeText={setReason} />
              <Button kind="primary" title="Çeşidi Değiştir ve Yeniden Doğrula" loading={busy} disabled={!reason.trim()} onPress={async () =>
                (await act(() => request(`/admin/photos/${sheet.r.photo_id}/variant`, { variantId: target.variant_id, reason }, "PUT"), "Düzeltme analizi tamamlandı.")) && close()} />
            </>
          ) : null}
        </Sheet>
      ) : null}
    </>
  );
}
const auditActions: Record<string, string> = {
  "verification.review": "Doğrulama talebi incelendi", "photo.review": "Fotoğraf katkısı incelendi", "photo.remove": "Fotoğraf kaldırıldı", "photo.correct": "Fotoğraf başka çeşide taşındı", "catalog.model.create": "Araç modeli oluşturuldu",
  "catalog.variant.create": "Kataloğa çeşit eklendi", "catalog.change.review": "Bilgi düzeltme önerisi incelendi", "missing-vehicle.review": "Eksik araç bildirimi incelendi", "problem.resolve": "Teknik sorun bildirimi sonuçlandırıldı", "scan.view": "Üye taraması görüntülendi", "photo.correct.request": "Fotoğraf taşıma işlemi başlatıldı", "photo.correct.result": "Fotoğraf taşıma işlemi sonuçlandı",
};
export function AuditLog() {
  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>(`/admin/audit?page=${page}&pageSize=20`, revision);
  return (
    <>
      <T kind="h2">İşlem Geçmişi</T>
      <Resource state={state} rows={1}>
        {(d) => d.items?.length ? (
          <>
            {d.items.map((a: Data) => <Panel key={a.id} style={{ gap: 4 }}><T kind="strong">{auditActions[a.action] || a.action}</T><T>{a.reason || "Gerekçe yok"}</T><T kind="small">{a.admin_name || "Yönetici"} · {moment(a.created_at)}</T></Panel>)}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        ) : <T kind="muted">Henüz yönetici işlemi yok.</T>}
      </Resource>
    </>
  );
}
