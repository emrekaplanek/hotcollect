import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { query, request, type Row as Data } from "@/lib/api";
import { can, useApp, useResource } from "@/lib/state";
import { day, moment } from "@/lib/tools";
import { Badge, Button, Check2, DateField, Field, opts, Panel, Resource, Row, Screen, SearchBox, Segments, Select, Sheet, Steps, T, Toggle } from "@/ui/kit";
import { MemberSummary, Stats } from "./admin-plans";
import { Credits } from "./credits";
import { Disclosure } from "./saved-filters";

const permissionLabels: Record<string, string> = { UsersRead: "Kullanıcıları gör", UsersRestrict: "Kullanıcıları kısıtla", AdminsRead: "Adminleri gör", CatalogManage: "Katalog yönetimi", CommunityManage: "Topluluk kategorilerini yönet", ModerationReview: "Moderasyon", AuditRead: "İşlem geçmişini gör", ScansRead: "Üye taramalarını incele", PlansManage: "Üyeleri Pro veya Standart yap", AdsManage: "Reklamları yönet", PaymentsManage: "Fiyat ve ödeme ayarlarını yönet", CreditsManage: "Üye haklarını ve Hot Point'i yönet", SettingsManage: "Analytics, marka ve tarama kurallarını yönet" };
const roleLabels: Record<string, string> = { Owner: "Kurucu Admin", Admin: "Admin", Moderator: "Moderatör", User: "Kullanıcı" };
const accountLabels: Record<string, string> = { Active: "Aktif", Inactive: "Pasif", Suspended: "Askıda", Banned: "Kullanıma kapalı", Deleted: "Silinmiş" };
const historyLabels: Record<string, string> = {
  "plan.Pro": "Pro plana geçirildi", "plan.Standard": "Standart plana geçirildi", "admin.grant": "Yönetici yetkileri değiştirildi", "account.Warning": "Uyarı gönderildi", "account.Inactive": "Hesap pasife alındı", "account.Suspended": "Hesap askıya alındı", "account.Banned": "Hesap kullanıma kapatıldı", "account.Active": "Hesap yeniden açıldı", "account.Deleted": "Hesap silindi",
  "account.CommunityRestrict": "Topluluk faaliyetleri durduruldu", "account.CommunityRestore": "Topluluk kısıtı kaldırıldı", "account.appeal": "Hesap itirazı gönderildi", "appeal.Approved": "Hesap itirazı kabul edildi", "appeal.Rejected": "Hesap itirazı reddedildi", "content.appeal": "İçerik itirazı sonuçlandırıldı",
};
const ACTIONS = opts([["Warning", "Uyarı gönder"], ["Inactive", "Hesabı pasife al"], ["Suspended", "Hesabı geçici askıya al"], ["Banned", "Hesabı süresiz kapat"], ["Active", "Hesabı yeniden aç"], ["CommunityRestrict", "Yalnız topluluk faaliyetlerini durdur"], ["CommunityRestore", "Topluluk kısıtını kaldır"]]);
const all = { value: "", label: "Tümü", localize: true };
const none: Record<string, string> = { status: "", role: "", from: "", to: "", visibility: "", plan: "" };
const planSources: Record<string, string> = { iyzico: "web aboneliği", apple: "App Store", google: "Google Play", admin: "yönetici açtı" };

export function AccessScreen({ admins }: { admins?: boolean }) {
  useHCTranslation(["common","access"]);

  const { session, revision } = useApp();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [f, setF] = useState(none);
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<{ user: Data; admin: boolean; action?: string } | null>(null);
  const [plan, setPlan] = useState<Data | null>(null);
  const [credits, setCredits] = useState<Data | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const change = (patch: Record<string, string>) => (setF((old) => ({ ...old, ...patch })), setPage(1));
  useEffect(() => {
    if (q === term) return;
    const timer = setTimeout(() => (setTerm(q), setPage(1)), 400);
    return () => clearTimeout(timer);
  }, [q]);
  const state = useResource<Data>(`/access/${admins ? "admins" : "users"}?` + query({ q: term, page, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)) }), revision);
  const restrict = can(session, "UsersRestrict");
  return (
    <Screen title={admins ? _t("m_4f7fce7f") : _t("m_ba50dac0")} subtitle={admins ? _t("m_16ec2058") : undefined}>
      {admins ? null : <MemberSummary />}
      <SearchBox label={_t("m_30a28087")} placeholder={_t("m_fd9eaa72")} value={q} onChange={setQ} />
      {admins ? null : <Segments label={_t("m_1eab5e32")} items={[["", _t("m_c887d6f4")], ["Standard", _t("m_f0169238")], ["Pro", "Pro"]]} value={f.plan} onChange={(plan) => change({ plan })} />}
      <Disclosure title={_t("m_8c12fa94")}>
        <Select label={_t("m_172dacee")} options={[all, ...opts(Object.entries(accountLabels))]} value={f.status} onChange={(status) => change({ status })} />
        <Select label={_t("m_8f9890e6")} options={[all, ...opts(Object.entries(roleLabels))]} value={f.role} onChange={(role) => change({ role })} />
        <DateField label={_t("m_7130a81e")} value={f.from || null} onChange={(v) => change({ from: v ?? "" })} />
        <DateField label={_t("m_32191189")} value={f.to || null} onChange={(v) => change({ to: v ?? "" })} />
        <Select label={_t("m_d5d89dc8")} options={[all, ...opts([["public", _t("m_72f08188")], ["private", _t("m_406ad718")], ["none", _t("m_ee3e897e")]])]} value={f.visibility} onChange={(visibility) => change({ visibility })} />
        <Button title={_t("m_9fcce8dd")} onPress={() => (setQ(""), setTerm(""), change(none))} />
      </Disclosure>
      <Resource state={state}>
        {(d) => (
          <>
            <T kind="small">{_t("m_33d389c7", {p0: d.total})}</T>
            {!d.items.length ? <T kind="muted">{_t("m_6940c25d")}</T> : null}
            {d.items.map((u: Data) => (
              <Panel key={u.public_id}>
                <T kind="h3">{u.display_name || _t("m_0d649e75")}</T>
                <T kind="muted">{u.verified_email || _t("m_fd318630")}</T>
                <Row wrap>
                  <Badge tone={u.protected_owner ? "gold" : "plain"} text={u.protected_owner ? _t("m_dc1ad367") : u.active ? roleLabels[u.role] || u.role : _t("m_8d5cd7f1")} />
                  <Badge text={accountLabels[u.account_status] || u.account_status} />
                  {u.community_restricted ? <Badge text={_t("m_19cf14bd")} /> : null}
                </Row>
                {admins ? null : <MemberStats u={u} base={d.baseScanLimit ?? 5} />}
                {u.added_at ? <T kind="small">{_t("m_0d2f8ac8")}{" "}{u.added_by_name || _t("m_36211850")} · {moment(u.added_at)} · {u.active ? _t("m_bad616af") : _t("m_55c49b42")}</T> : null}
                <Row wrap>
                  <Button compact title={_t("m_00555391")} onPress={() => setHistory(u.public_id)} />
                  {admins ? null : <Button compact title={_t("m_c5c58128")} onPress={() => setCredits(u)} />}
                  {!admins && !u.protected_owner && u.account_status !== "Deleted" && !(u.pro && !u.plan_source) && can(session, "PlansManage") ? <Button compact title={u.pro ? _t("m_bf25d4a2") : _t("m_e4ff7ae2")} onPress={() => setPlan(u)} /> : null}
                  {!u.protected_owner && u.account_status !== "Deleted" ? (
                    <>
                      <Button compact title={_t("m_243ee0b7")} disabled={!restrict} onPress={() => setEdit({ user: u, admin: false })} />
                      {session?.owner ? <Button compact title={_t("m_09a1cf5c")} onPress={() => setEdit({ user: u, admin: true })} /> : null}
                      {restrict ? <Button compact kind="danger" title={u.account_status === "Inactive" ? _t("m_e31b246b") : _t("m_5a288f28")} onPress={() => setEdit({ user: u, admin: false, action: u.account_status === "Inactive" ? "Active" : "Inactive" })} /> : null}
                    </>
                  ) : null}
                </Row>
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={page * 24 < d.total} />
          </>
        )}
      </Resource>
      {!admins && restrict ? <Appeals /> : null}
      {edit ? <Editor key={edit.user.public_id} {...edit} close={() => setEdit(null)} /> : null}
      {plan ? <PlanEditor key={plan.public_id} user={plan} close={() => setPlan(null)} /> : null}
      {credits ? <Credits user={credits} close={() => setCredits(null)} /> : null}
      {history ? <Sheet title={_t("m_1ab1e3f5")} close={() => setHistory(null)}><History id={history} /></Sheet> : null}
    </Screen>
  );
}
function MemberStats({ u, base }: { u: Data; base: number }) {
  useHCTranslation(["common","access"]);

  const limit = u.scan_limit ?? base;
  const date = (v?: string | null) => (v ? day(v) : "–");
  return (
    <>
      <Row wrap>
        <Badge tone={u.pro ? "accent" : "plain"} text={u.pro ? "Pro" : _t("m_f0169238")} />
        {u.pro ? <T kind="small">{u.plan_source ? _ui(planSources[u.plan_source]) + (u.plan_until ? ` · ${_t("app.until", {p0: day(u.plan_until)})}` : "") : _t("m_b0f9549a")}</T> : null}
      </Row>
      <Stats items={[[_t("m_2718a366"), date(u.created_at)], [_t("m_ea2beee9"), u.pro ? u.ai_used : `${Math.min(u.ai_used, limit)}/${limit}${u.ai_bonus ? ` + ${u.ai_bonus} bonus` : ""}`], [_t("m_1e3d9fa9"), u.device_scans], [_t("m_18aa17d6"), u.days_used], [_t("m_da0a27f4"), date(u.last_day)], [_t("m_d1e049e1"), _t("count.vehicleCopies", {p0: u.vehicles, p1: u.copies})], [_t("m_5392d507"), _t("count.vehicleLists", {p0: u.list_vehicles, p1: u.lists})]]} />
    </>
  );
}
function PlanEditor({ user: u, close }: { user: Data; close: () => void }) {
  useHCTranslation(["common","access"]);

  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState<string | null>(null);
  const plan = u.pro ? "Standard" : "Pro";
  // The chosen day itself still belongs to the membership.
  const save = async () => {
    const saved = await act(() => request(`/access/users/${u.public_id}/plan`, { plan, reason, version: u.access_version, until: plan === "Pro" && until ? new Date(until + "T23:59:59").toISOString() : null }, "PUT"),
      plan === "Pro" ? _t("m_827161a6") : _t("m_e086f6ee"));
    if (saved) close();
  };
  return (
    <Sheet title={u.pro ? _t("m_593bc0c4") : _t("m_fcf3f784")} close={close}>
      <T kind="h3">{u.display_name || u.verified_email || _t("m_0d649e75")}</T>
      {u.pro
        ? <T>{_t("m_e9390b6f")}</T>
        : <><DateField label={_t("m_4050d33e")} value={until} onChange={setUntil} /><T kind="small">{_t("m_8877738d")}</T></>}
      <Field label={_t("m_0bfd00e9")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
      <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!reason.trim()} onPress={() => void save()} />
    </Sheet>
  );
}
function History({ id }: { id: string }) {
  useHCTranslation(["common","access"]);

  const state = useResource<Data[]>(`/access/users/${id}/history`);
  return (
    <Resource state={state}>
      {(rows) => (
        <>
          {!rows.length ? <T>{_t("m_5e083ecb")}</T> : null}
          {rows.map((r) => <Panel key={r.id} style={{ gap: 4 }}><T kind="strong">{_ui(historyLabels[r.action]) || r.action}</T>{r.reason ? <T>{r.reason}</T> : null}<T kind="small">{r.actor_name || _t("m_36211850")} · {moment(r.created_at)}</T></Panel>)}
        </>
      )}
    </Resource>
  );
}
function Editor({ user: t, admin, action: first, close }: { user: Data; admin: boolean; action?: string; close: () => void }) {
  useHCTranslation(["common","access"]);

  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  const [role, setRole] = useState<string>(t.role === "Moderator" ? "Moderator" : _t("m_dcffa3b4"));
  const [active, setActive] = useState<boolean>(t.active ?? true);
  const [permissions, setPermissions] = useState<string[]>(t.permissions || ["ModerationReview"]);
  const [action, setAction] = useState(first || "Suspended");
  const [until, setUntil] = useState<string | null>(null);
  const [hour, setHour] = useState("23:59");
  const timed = ["Suspended", "CommunityRestrict"].includes(action);
  const badHour = !admin && timed && !!until && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hour);
  const save = async () => {
    const saved = await act(() => admin
      ? request("/access/admins/" + t.public_id, { role, active, permissions, reason, version: t.version || 0 }, "PUT")
      : request(`/access/users/${t.public_id}/status`, { action, reason, version: t.access_version, until: timed && until ? new Date(`${until}T${hour}:00`).toISOString() : null }, "PUT"), _t("m_4bae4a0e"));
    if (saved) close();
  };
  return (
    <Sheet title={admin ? _t("m_09a1cf5c") : _t("m_243ee0b7")} close={close}>
      <T kind="h3">{t.display_name || t.verified_email || _t("m_0d649e75")}</T>
      {admin ? (
        <>
          <Select label={_t("m_8f9890e6")} options={opts([[_t("m_dcffa3b4"), _t("m_dcffa3b4")], ["Moderator", _t("m_0c36d021")]])} value={role} onChange={(v) => (setRole(v), v === "Moderator" && setPermissions(["ModerationReview"]))} />
          <Toggle label={_t("m_836b273b")} value={active} onChange={setActive} />
          {Object.entries(permissionLabels).filter(([p]) => role !== "Moderator" || p === "ModerationReview").map(([p, label]) => (
            <Check2 key={p} label={_ui(label)} value={permissions.includes(p)} onChange={(on) => setPermissions((old) => (on ? [...old, p] : old.filter((x) => x !== p)))} />
          ))}
        </>
      ) : (
        <>
          <Select label={_t("m_2727fa6a")} options={ACTIONS} value={action} onChange={setAction} />
          {timed ? <DateField label={_t("m_ab55ebb9")} value={until} onChange={setUntil} /> : null}
          {timed && until ? <Field label={_t("m_3172bfc0")} value={hour} onChangeText={setHour} maxLength={5} placeholder="23:59" hint={badHour ? _t("m_cf7b94df") : undefined} /> : null}
          {action === "Inactive" ? <T>{_t("m_108bd49c")}</T> : null}
        </>
      )}
      <Field label={_t("m_0bfd00e9")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
      <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!reason.trim() || badHour} onPress={() => void save()} />
    </Sheet>
  );
}
function Identity({ a, compact }: { a: Data; compact?: boolean }) {
  useHCTranslation(["common","access"]);

  const deleted = a.account_status === "Deleted";
  const date = (v?: string | null) => (v ? moment(v) : _t("m_776dc0d9"));
  const rows: [string, string][] = [
    [_t("m_9abd8a63"), a.profile_name || _ui("Bulunmuyor")], [_t("m_172dacee"), _ui(accountLabels[a.account_status]) || a.account_status], [_t("m_4f28ea6a"), a.public_id], [_t("m_e83017ba"), date(a.account_created_at)], [_t("m_79727742"), date(a.created_at)],
    [_t("m_004eed00"), a.status_reason || a.community_reason || _t("m_776dc0d9")], ...(a.restricted_until || a.community_until ? [[_t("m_57050588"), date(a.restricted_until || a.community_until)] as [string, string]] : []),
  ];
  return (
    <View style={{ gap: 4 }}>
      <T kind="h3">{a.display_name || _t("m_0d649e75")}</T>
      <T kind="muted">{a.username ? "@" + a.username : deleted ? _t("m_160164f2") : _t("m_ca48f39f")}</T>
      <T kind="muted">{a.identity_visible === false ? _t("m_5269885e") : a.verified_email || (deleted ? _t("m_fac2c21a") : _t("m_01ce03ef"))}</T>
      {compact ? null : rows.map(([k, v]) => <Row key={k} style={{ alignItems: "flex-start" }}><T kind="small" style={{ width: 132 }}>{k}</T><T kind="small" style={{ flex: 1 }}>{v}</T></Row>)}
    </View>
  );
}
function Appeals() {
  useHCTranslation(["common","access"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<Data | null>(null);
  const [resolution, setResolution] = useState("");
  const state = useResource<Data[]>("/access/appeals?page=" + page, revision);
  const decide = async (decision: string) => {
    if (await act(() => request("/access/appeals/" + review!.id, { decision, resolution, version: review!.version, accountVersion: review!.account_version }, "PUT"), decision === "Approved" ? _t("m_0dc0cdd3") : _t("m_cb15ae8d"))) setReview(null);
  };
  return (
    <>
      <T kind="h2">{_t("m_17325559")}</T>
      <Resource state={state} rows={1}>
        {(rows) => (
          <>
            {rows.map((a) => (
              <Panel key={a.id}>
                <Identity a={a} compact />
                <T>{a.message}</T>
                {a.status === "Resolved" && !a.decision ? <T kind="muted">{_t("m_6ef169db")}</T> : null}
                <Button title={_t("m_a6d3b909")} onPress={() => (setReview(a), setResolution(""))} />
              </Panel>
            ))}
            {!rows.length ? <T kind="muted">{_t("m_6d42b850")}</T> : null}
            <Steps page={page} setPage={setPage} more={rows.length === 24} />
          </>
        )}
      </Resource>
      {review ? (
        <Sheet title={_t("m_bcbcf8dc")} close={() => setReview(null)}>
          <Identity a={review} />
          <T kind="h3">{_t("m_92938726")}</T>
          <T>{review.message}</T>
          {review.status === "Resolved" && !review.decision ? <T>{_t("m_7e3e75d7")}</T> : null}
          <Field label={_t("m_3ed27d84")} multiline maxLength={1000} value={resolution} onChangeText={setResolution} />
          <T kind="muted">{_t("m_f9a2ae17")}</T>
          {review.account_status === "Deleted" ? <T kind="muted">{_t("m_278affd9")}</T> : null}
          <Button kind="primary" title={_t("m_1df10218")} disabled={busy || !resolution.trim()} onPress={() => void decide("Approved")} />
          <Button kind="danger" title={_t("m_03619c19")} disabled={busy || !resolution.trim()} onPress={() => void decide("Rejected")} />
        </Sheet>
      ) : null}
    </>
  );
}
