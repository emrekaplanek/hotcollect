import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { details, fieldLabel, moment, reportReasons, shownValue, statuses, variantDetails } from "@/lib/tools";
import { Badge, Button, Check2, Field, opts, Pager, Panel, Resource, Row, Select, Sheet, Steps, T, Tap } from "@/ui/kit";
import { RemoteImage } from "@/ui/vehicle";
import { VariantSearch } from "./verification";

const who = (name?: string | null) => name || _t("m_e2fd264f");
const Meta = ({ rows }: { rows: [string, string][] }) => <>{rows.map(([k, v]) => <Row key={k} style={{ alignItems: "flex-start" }}><T kind="small" style={{ width: 128 }}>{k}</T><T kind="small" style={{ flex: 1 }}>{v}</T></Row>)}</>;

export function PhotoContributions() {
  useHCTranslation(["common","catalogadmin"]);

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
      <T kind="h2">{_t("m_d1786f8b")}</T>
      <Resource state={state} rows={1}>
        {(rows) => (
          <>
            {!rows.length ? <T kind="muted">{_t("m_f9a40fc0")}</T> : null}
            {rows.map((p) => (
              <Panel key={p.id}>
                <T kind="h3">{p.catalog.title}</T>
                <T kind="muted">{details(p.catalog.sku, variantDetails(p.catalog))}</T>
                <Button title={_t("m_c78a3448")} onPress={() => (setDecision("Approved"), setConfirmed(false), setReason(""), setChosen(p))} />
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={rows.length === 24} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title={_t("m_bd9b01cd")} close={() => setChosen(null)}>
          <T kind="h3">{chosen.catalog.title}</T>
          <T kind="muted">{details(chosen.catalog.sku, chosen.catalog.series_name, variantDetails(chosen.catalog), chosen.catalog.rarity)}</T>
          <Button kind="link" title={_t("m_e7242299")} onPress={() => (setChosen(null), router.push(`/vehicle/${chosen.variant_id}`))} />
          <RemoteImage path={`/photos/${chosen.id}`} label={_t("m_3d429a30")} />
          <T>{_t("m_49bdef58")}</T>
          <Select label={_t("m_4a10c68e")} options={opts([["Approved", _t("m_45a9feee")], ["Rejected", _t("m_03619c19")]])} value={decision} onChange={setDecision} />
          <Check2 label={_t("m_f810a4e5")} value={confirmed} onChange={setConfirmed} />
          <Field label={decision === "Rejected" ? _t("m_4ffc1431") : _t("m_4b51c6bb")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
          <T kind="muted">{_t("m_d6e02803")}</T>
          <Button kind="primary" title={_t("m_85c3c8d3")} loading={busy} disabled={decision === "Rejected" && !reason.trim()} onPress={async () =>
            (await act(() => request(`/admin/photo-contributions/${chosen.id}/review`, { decision, reason, confirmed }, "PUT"), _t("m_f21635f3"))) && setChosen(null)} />
        </Sheet>
      ) : null}
    </>
  );
}
export function CatalogChanges() {
  useHCTranslation(["common","catalogadmin"]);

  const { revision, act, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const state = useResource<Data>("/admin/catalog-changes?page=" + page, revision);
  const review = (id: string, decision: string, text?: string) => act(() => request(`/admin/catalog-changes/${id}/review`, { decision, reason: text || null }, "PUT"),
    decision === "Approved" ? _t("m_8709a295") : _t("m_a30eb898"));
  return (
    <>
      <T kind="h2">{_t("m_091f4a35")}</T>
      <Resource state={state} rows={1}>
        {(d) => d.items?.length ? (
          <>
            {d.items.map((r: Data) => (
              <Panel key={r.id}>
                <Tap label={_t("m_e13827ac", {p0: r.title})} onPress={() => router.push(`/vehicle/${r.variant_id}`)}><T kind="h3" color={c.accentText}>{r.title}</T></Tap>
                <T kind="small">{who(r.requester_name)} · {moment(r.created_at)}</T>
                {Object.entries<Data>(r.changes).map(([key, change]) => (
                  <Panel key={key} style={{ gap: 2, padding: 10 }}>
                    <T kind="strong">{_ui(fieldLabel[key]) || key}</T>
                    <T kind="muted">{_t("m_6ba7a061")}{" "}{shownValue(change.from)}</T>
                    <T>{_t("m_391e6a5a")}{" "}{String(change.to)}</T>
                  </Panel>
                ))}
                {r.note ? <T kind="muted">“{r.note}”</T> : null}
                <Row>
                  <Button kind="primary" title={_t("m_317646a5")} disabled={busy} onPress={() => void review(r.id, "Approved")} style={{ flex: 1 }} />
                  <Button kind="danger" title={_t("m_03619c19")} disabled={busy} onPress={() => (setReason(""), setRejecting(r.id))} style={{ flex: 1 }} />
                </Row>
              </Panel>
            ))}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        ) : <T kind="muted">{_t("m_b0979a9b")}</T>}
      </Resource>
      {rejecting ? (
        <Sheet title={_t("m_fd5d3153")} close={() => setRejecting(null)}>
          <Field label={_t("m_4ffc1431")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
          <Button kind="danger" title={_t("m_03619c19")} loading={busy} disabled={!reason.trim()} onPress={async () => (await review(rejecting, "Rejected", reason.trim())) && setRejecting(null)} />
          <Button title={_t("m_5ad62e9f")} onPress={() => setRejecting(null)} />
        </Sheet>
      ) : null}
    </>
  );
}
const VARIANT_FIELDS: [string, string][] = [["sku", "Ürün kodu"], ["oem", "Marka"], ["release_year", "Çıkış yılı"], ["series_name", "Seri"], ["segment", "Kategori"], ["body_color", "Renk"], ["wheel_types", "Jant"], ["scale", "Ölçek"], ["mainline_index", "Mainline numarası"], ["series_index", "Seri numarası"], ["rarity", "Kaynak nadirlik etiketi"]];
export function ManufacturerRecords() {
  useHCTranslation(["common","catalogadmin"]);

  const [form, setForm] = useState<"model" | "variant" | null>(null);
  return (
    <Panel>
      <T kind="h2">{_t("m_e69e7aec")}</T>
      <T>{_t("m_368799e4")}</T>
      <Button title={_t("m_3dc7f641")} onPress={() => setForm("model")} />
      <Button title={_t("m_f93f11da")} onPress={() => setForm("variant")} />
      {form ? <RecordForm key={form} variant={form === "variant"} close={() => setForm(null)} /> : null}
    </Panel>
  );
}
function RecordForm({ variant, close }: { variant: boolean; close: () => void }) {
  useHCTranslation(["common","catalogadmin"]);

  const { act, busy, revision, notify } = useApp();
  const models = useResource<Data[]>(variant ? "/admin/catalog/models" : null, revision);
  const [f, set] = useState<Record<string, string>>({});
  const [verified, setVerified] = useState(false);
  const input = (key: string, label: string, props: object = {}) => <Field key={key} label={_ui(label)} maxLength={500} value={f[key] ?? ""} onChangeText={(v: string) => set((old) => ({ ...old, [key]: v }))} {...props} />;
  const missing = ["url", "title", ...(variant ? ["modelId", "sourceId", "evidence"] : [])].some((k) => !f[k]?.trim()) || (variant && !verified);
  const save = async () => {
    if (!variant) {
      if (await act(() => request("/admin/catalog/models", { brand: f.brand || null, modelName: f.title, vehicleType: f.type || null, sourceUrl: f.url }), _t("m_d26fe548"))) close();
      return;
    }
    const catalog: Data = { title: f.title };
    // An empty field stays absent: unknown is never sent as an empty text or zero.
    for (const [key] of VARIANT_FIELDS) if (f[key]) catalog[key] = key === "release_year" ? Number(f[key]) : f[key];
    const result = await act(() => request<Data>("/admin/catalog/variants", { sourceUrl: f.url, sourceRecordId: f.sourceId, evidence: f.evidence, manufacturerVerified: true, modelId: f.modelId, catalog }), _t("m_49d3ff2f"));
    if (result) {
      close();
      if (typeof result === "object") notify(_t("catalog.variantCreated", {p0: result.id}));
    }
  };
  return (
    <Sheet title={variant ? _t("m_e7fdf52b") : _t("m_0a0d8c7f")} close={close}>
      {input("url", _t("m_0b44be04"), { placeholder: "https://…mattel.com/…", keyboardType: "url", autoCapitalize: "none", autoCorrect: false })}
      {input("title", _t("m_570f483e"), { maxLength: 160 })}
      {variant ? (
        <>
          <Select label={_t("m_9be90ffe")} placeholder={_t("m_491c52f6")} options={(models.data ?? []).map((m) => ({ value: m.id, label: details(m.brand, m.model_name) }))} value={f.modelId ?? ""} onChange={(modelId) => set((old) => ({ ...old, modelId }))} />
          {input("sourceId", _t("m_70062e6d"), { maxLength: 160, placeholder: _t("m_9c8aa98d") })}
          {VARIANT_FIELDS.map(([key, label]) => input(key, label, key === "release_year" ? { keyboardType: "number-pad", maxLength: 4 } : {}))}
          {input("evidence", _t("m_369467fb"), { multiline: true, maxLength: 4000 })}
          <Check2 label={_t("m_a00cde4c")} value={verified} onChange={setVerified} />
        </>
      ) : <>{input("brand", _t("m_99709e73"), { maxLength: 100 })}{input("type", _t("m_91c40bfa"), { maxLength: 100 })}</>}
      <Button kind="primary" title={_t("m_493be83d")} loading={busy} disabled={missing} onPress={() => void save()} />
    </Sheet>
  );
}
export function PhotoReports() {
  useHCTranslation(["common","catalogadmin"]);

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
      <T kind="h2">{_t("m_c29923f1")}</T>
      <Resource state={state} rows={1}>
        {(rows) => (
          <>
            {!rows.length ? <T kind="muted">{_t("m_ff54aea7")}</T> : null}
            {rows.map((r) => {
              const live = r.status === "Approved";
              return (
                <Panel key={r.id}>
                  {live ? <RemoteImage path={`/photos/${r.photo_id}`} label={_t("m_db4ae4e0")} /> : <T kind="muted">{_t("m_d63bf4fd")}</T>}
                  <Row><T kind="h3" style={{ flex: 1 }}>{_ui(reasons[r.reason]) || r.reason}</T><Badge text={statuses[r.status] ?? r.status} /></Row>
                  {r.notes ? <T>“{r.notes}”</T> : null}
                  {r.variant_id ? <Tap label={_t("m_6a532143")} onPress={() => router.push(`/vehicle/${r.variant_id}`)}><T kind="strong" color={c.accentText}>{r.catalog?.title || _t("m_6a532143")}</T></Tap> : null}
                  <Meta rows={[[_t("m_bb629531"), who(r.photo_owner_name)], ["Eklenme", r.photo_created_at ? moment(r.photo_created_at) : "Bilinmiyor"], ["Onaylayan", r.reviewed_at ? who(r.reviewer_name) : _t("m_963343e5")], ["Onay", r.reviewed_at ? moment(r.reviewed_at) : "—"], [_t("m_4a043549"), who(r.reporter_name)], [_t("m_9bc99ae9"), moment(r.created_at)]]} />
                  {live ? <Button title={_t("m_f127a45a")} onPress={() => open("move", r)} /> : null}
                  {r.status !== "Removed" ? <Button kind="danger" title={_t("m_587d2593")} disabled={busy} onPress={() => open("remove", r)} /> : null}
                </Panel>
              );
            })}
          </>
        )}
      </Resource>
      {sheet?.kind === "remove" ? (
        <Sheet title={_t("m_587d2593")} close={close}>
          <T>{sheet.r.catalog?.title ? `${sheet.r.catalog.title} · ` : ""}{_t("m_e7b123cc")}</T>
          <Field label={_t("m_e862995f")} multiline maxLength={1000} placeholder={_t("m_a06c58d1")} value={reason} onChangeText={setReason} />
          <Button kind="danger" title={_t("m_587d2593")} loading={busy} onPress={async () => (await act(() => request("/admin/photos/" + sheet.r.photo_id, { reason: reason.trim() || null }, "DELETE"), _t("m_ee643863"))) && close()} />
          <Button title={_t("m_5ad62e9f")} onPress={close} />
        </Sheet>
      ) : null}
      {sheet?.kind === "move" ? (
        <Sheet title={_t("m_4ccd6229")} close={close}>
          <T>{_t("m_30b7deda")}</T>
          <VariantSearch selected={target?.variant_id} choose={setTarget} />
          {target ? (
            <>
              <T>{_t("m_84e9ad0a")}{" "}{details(target.catalog.title, variantDetails(target.catalog))}</T>
              <Field label={_t("m_3d305018")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
              <Button kind="primary" title={_t("m_b6096f34")} loading={busy} disabled={!reason.trim()} onPress={async () =>
                (await act(() => request(`/admin/photos/${sheet.r.photo_id}/variant`, { variantId: target.variant_id, reason }, "PUT"), _t("m_86958044"))) && close()} />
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
  useHCTranslation(["common","catalogadmin"]);

  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>(`/admin/audit?page=${page}&pageSize=20`, revision);
  return (
    <>
      <T kind="h2">{_t("m_03f38e15")}</T>
      <Resource state={state} rows={1}>
        {(d) => d.items?.length ? (
          <>
            {d.items.map((a: Data) => <Panel key={a.id} style={{ gap: 4 }}><T kind="strong">{_ui(auditActions[a.action]) || a.action}</T><T>{a.reason || _t("m_ea0e7270")}</T><T kind="small">{a.admin_name || _t("m_36211850")} · {moment(a.created_at)}</T></Panel>)}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        ) : <T kind="muted">{_t("m_aafd4201")}</T>}
      </Resource>
    </>
  );
}
