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
const all = { value: "", label: "Tümü" };
const none: Record<string, string> = { status: "", role: "", from: "", to: "", visibility: "", plan: "" };
const planSources: Record<string, string> = { iyzico: "web aboneliği", apple: "App Store", google: "Google Play", admin: "yönetici açtı" };

export function AccessScreen({ admins }: { admins?: boolean }) {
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
    <Screen title={admins ? "Adminler" : "Kullanıcılar"} subtitle={admins ? "Yeni admin için Kullanıcılar ekranında doğrulanmış hesabı ara. Admin yetkilerini yalnız Kurucu Admin değiştirir." : undefined}>
      {admins ? null : <MemberSummary />}
      <SearchBox label="Kullanıcı ara" placeholder="Ad, kullanıcı adı veya e-posta" value={q} onChange={setQ} />
      {admins ? null : <Segments label="Plan" items={[["", "Tümü"], ["Standard", "Standart"], ["Pro", "Pro"]]} value={f.plan} onChange={(plan) => change({ plan })} />}
      <Disclosure title="Filtreler">
        <Select label="Hesap durumu" options={[all, ...opts(Object.entries(accountLabels))]} value={f.status} onChange={(status) => change({ status })} />
        <Select label="Rol" options={[all, ...opts(Object.entries(roleLabels))]} value={f.role} onChange={(role) => change({ role })} />
        <DateField label="Kayıt başlangıcı" value={f.from || null} onChange={(v) => change({ from: v ?? "" })} />
        <DateField label="Kayıt bitişi" value={f.to || null} onChange={(v) => change({ to: v ?? "" })} />
        <Select label="Garaj görünürlüğü" options={[all, ...opts([["public", "Herkese açık"], ["private", "Özel"], ["none", "Henüz oluşturulmamış"]])]} value={f.visibility} onChange={(visibility) => change({ visibility })} />
        <Button title="Filtreleri temizle" onPress={() => (setQ(""), setTerm(""), change(none))} />
      </Disclosure>
      <Resource state={state}>
        {(d) => (
          <>
            <T kind="small">{d.total} kayıt</T>
            {!d.items.length ? <T kind="muted">Kullanıcı bulunamadı.</T> : null}
            {d.items.map((u: Data) => (
              <Panel key={u.public_id}>
                <T kind="h3">{u.display_name || "İsimsiz hesap"}</T>
                <T kind="muted">{u.verified_email || "Doğrulanmış e-posta henüz kaydedilmedi"}</T>
                <Row wrap>
                  <Badge tone={u.protected_owner ? "gold" : "plain"} text={u.protected_owner ? "Kurucu Admin · Korunan hesap" : u.active ? roleLabels[u.role] || u.role : "Kullanıcı"} />
                  <Badge text={accountLabels[u.account_status] || u.account_status} />
                  {u.community_restricted ? <Badge text="Topluluk faaliyetleri kısıtlı" /> : null}
                </Row>
                {admins ? null : <MemberStats u={u} base={d.baseScanLimit ?? 5} />}
                {u.added_at ? <T kind="small">Ekleyen: {u.added_by_name || "Yönetici"} · {moment(u.added_at)} · {u.active ? "Yetki açık" : "Adminlik durdurulmuş"}</T> : null}
                <Row wrap>
                  <Button compact title="Geçmiş" onPress={() => setHistory(u.public_id)} />
                  {admins ? null : <Button compact title="Haklar ve puanlar" onPress={() => setCredits(u)} />}
                  {!admins && !u.protected_owner && u.account_status !== "Deleted" && !(u.pro && !u.plan_source) && can(session, "PlansManage") ? <Button compact title={u.pro ? "Standart yap" : "Pro yap"} onPress={() => setPlan(u)} /> : null}
                  {!u.protected_owner && u.account_status !== "Deleted" ? (
                    <>
                      <Button compact title="Hesap faaliyetleri" disabled={!restrict} onPress={() => setEdit({ user: u, admin: false })} />
                      {session?.owner ? <Button compact title="Admin yetkileri" onPress={() => setEdit({ user: u, admin: true })} /> : null}
                      {restrict ? <Button compact kind="danger" title={u.account_status === "Inactive" ? "Yeniden aç" : "Pasife al"} onPress={() => setEdit({ user: u, admin: false, action: u.account_status === "Inactive" ? "Active" : "Inactive" })} /> : null}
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
      {history ? <Sheet title="İşlem geçmişi" close={() => setHistory(null)}><History id={history} /></Sheet> : null}
    </Screen>
  );
}
function MemberStats({ u, base }: { u: Data; base: number }) {
  const limit = u.scan_limit ?? base;
  const date = (v?: string | null) => (v ? day(v) : "–");
  return (
    <>
      <Row wrap>
        <Badge tone={u.pro ? "accent" : "plain"} text={u.pro ? "Pro" : "Standart"} />
        {u.pro ? <T kind="small">{u.plan_source ? planSources[u.plan_source] + (u.plan_until ? ` · ${day(u.plan_until)} tarihine kadar` : "") : "yönetici hesabı"}</T> : null}
      </Row>
      <Stats items={[["Kayıt günü", date(u.created_at)], ["AI taraması", u.pro ? u.ai_used : `${Math.min(u.ai_used, limit)}/${limit}${u.ai_bonus ? ` + ${u.ai_bonus} bonus` : ""}`], ["Cihazda tarama", u.device_scans], ["Kullandığı gün", u.days_used], ["Son kullanım", date(u.last_day)], ["Koleksiyonda araç", `${u.vehicles} (${u.copies} kopya)`], ["Listelerde araç", `${u.list_vehicles} (${u.lists} liste)`]]} />
    </>
  );
}
function PlanEditor({ user: u, close }: { user: Data; close: () => void }) {
  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  const [until, setUntil] = useState<string | null>(null);
  const plan = u.pro ? "Standard" : "Pro";
  // The chosen day itself still belongs to the membership.
  const save = async () => {
    const saved = await act(() => request(`/access/users/${u.public_id}/plan`, { plan, reason, version: u.access_version, until: plan === "Pro" && until ? new Date(until + "T23:59:59").toISOString() : null }, "PUT"),
      plan === "Pro" ? "Üye Pro plana geçirildi." : "Üye Standart plana geçirildi.");
    if (saved) close();
  };
  return (
    <Sheet title={u.pro ? "Standart plana geçir" : "Pro plana geçir"} close={close}>
      <T kind="h3">{u.display_name || u.verified_email || "İsimsiz hesap"}</T>
      {u.pro
        ? <T>Üyenin Pro özellikleri hemen kapanır; koleksiyonu aynen kalır. Web aboneliği varsa iptal edilir. Para iadesi gerekiyorsa iyzico panelinden ayrıca yapılır.</T>
        : <><DateField label="Bitiş günü (isteğe bağlı)" value={until} onChange={setUntil} /><T kind="small">Boş bırakırsan süresiz olur. Ücret alınmaz.</T></>}
      <Field label="Gerekçe" multiline maxLength={1000} value={reason} onChangeText={setReason} />
      <Button kind="primary" title="Kaydet" loading={busy} disabled={!reason.trim()} onPress={() => void save()} />
    </Sheet>
  );
}
function History({ id }: { id: string }) {
  const state = useResource<Data[]>(`/access/users/${id}/history`);
  return (
    <Resource state={state}>
      {(rows) => (
        <>
          {!rows.length ? <T>İşlem kaydı yok.</T> : null}
          {rows.map((r) => <Panel key={r.id} style={{ gap: 4 }}><T kind="strong">{historyLabels[r.action] || r.action}</T>{r.reason ? <T>{r.reason}</T> : null}<T kind="small">{r.actor_name || "Yönetici"} · {moment(r.created_at)}</T></Panel>)}
        </>
      )}
    </Resource>
  );
}
function Editor({ user: t, admin, action: first, close }: { user: Data; admin: boolean; action?: string; close: () => void }) {
  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  const [role, setRole] = useState<string>(t.role === "Moderator" ? "Moderator" : "Admin");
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
      : request(`/access/users/${t.public_id}/status`, { action, reason, version: t.access_version, until: timed && until ? new Date(`${until}T${hour}:00`).toISOString() : null }, "PUT"), "İşlem kaydedildi.");
    if (saved) close();
  };
  return (
    <Sheet title={admin ? "Admin yetkileri" : "Hesap faaliyetleri"} close={close}>
      <T kind="h3">{t.display_name || t.verified_email || "İsimsiz hesap"}</T>
      {admin ? (
        <>
          <Select label="Rol" options={opts([["Admin", "Admin"], ["Moderator", "Moderatör"]])} value={role} onChange={(v) => (setRole(v), v === "Moderator" && setPermissions(["ModerationReview"]))} />
          <Toggle label="Adminlik aktif" value={active} onChange={setActive} />
          {Object.entries(permissionLabels).filter(([p]) => role !== "Moderator" || p === "ModerationReview").map(([p, label]) => (
            <Check2 key={p} label={label} value={permissions.includes(p)} onChange={(on) => setPermissions((old) => (on ? [...old, p] : old.filter((x) => x !== p)))} />
          ))}
        </>
      ) : (
        <>
          <Select label="İşlem" options={ACTIONS} value={action} onChange={setAction} />
          {timed ? <DateField label="Bitiş (isteğe bağlı)" value={until} onChange={setUntil} /> : null}
          {timed && until ? <Field label="Bitiş saati" value={hour} onChangeText={setHour} maxLength={5} placeholder="23:59" hint={badHour ? "Saati SS:DD biçiminde yaz." : undefined} /> : null}
          {action === "Inactive" ? <T>Hesap erişimi durur; ad, e-posta, koleksiyon ve fotoğraflar korunur. Daha sonra yeniden açılabilir.</T> : null}
        </>
      )}
      <Field label="Gerekçe" multiline maxLength={1000} value={reason} onChangeText={setReason} />
      <Button kind="primary" title="Kaydet" loading={busy} disabled={!reason.trim() || badHour} onPress={() => void save()} />
    </Sheet>
  );
}
function Identity({ a, compact }: { a: Data; compact?: boolean }) {
  const deleted = a.account_status === "Deleted";
  const date = (v?: string | null) => (v ? moment(v) : "Belirtilmemiş");
  const rows: [string, string][] = [
    ["Profil adı", a.profile_name || "Bulunmuyor"], ["Hesap durumu", accountLabels[a.account_status] || a.account_status], ["Hesap kimliği", a.public_id], ["Kayıt tarihi", date(a.account_created_at)], ["İtiraz tarihi", date(a.created_at)],
    ["Kısıtlama gerekçesi", a.status_reason || a.community_reason || "Belirtilmemiş"], ...(a.restricted_until || a.community_until ? [["Kısıtlama bitişi", date(a.restricted_until || a.community_until)] as [string, string]] : []),
  ];
  return (
    <View style={{ gap: 4 }}>
      <T kind="h3">{a.display_name || "İsimsiz hesap"}</T>
      <T kind="muted">{a.username ? "@" + a.username : deleted ? "Silinmiş hesap itirazı" : "Kullanıcı adı bulunmuyor"}</T>
      <T kind="muted">{a.identity_visible === false ? "E-posta için kullanıcı görüntüleme yetkisi gerekir." : a.verified_email || (deleted ? "Silinen hesapta e-posta bilgisi kaldırılmış." : "Doğrulanmış e-posta bulunmuyor.")}</T>
      {compact ? null : rows.map(([k, v]) => <Row key={k} style={{ alignItems: "flex-start" }}><T kind="small" style={{ width: 132 }}>{k}</T><T kind="small" style={{ flex: 1 }}>{v}</T></Row>)}
    </View>
  );
}
function Appeals() {
  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [review, setReview] = useState<Data | null>(null);
  const [resolution, setResolution] = useState("");
  const state = useResource<Data[]>("/access/appeals?page=" + page, revision);
  const decide = async (decision: string) => {
    if (await act(() => request("/access/appeals/" + review!.id, { decision, resolution, version: review!.version, accountVersion: review!.account_version }, "PUT"), decision === "Approved" ? "İtiraz kabul edildi; hesap açıldı." : "İtiraz reddedildi.")) setReview(null);
  };
  return (
    <>
      <T kind="h2">Hesap itirazları</T>
      <Resource state={state} rows={1}>
        {(rows) => (
          <>
            {rows.map((a) => (
              <Panel key={a.id}>
                <Identity a={a} compact />
                <T>{a.message}</T>
                {a.status === "Resolved" && !a.decision ? <T kind="muted">Önceki yanıtta hesap durumu değiştirilmemiş. Kabul veya ret kararı verilmeli.</T> : null}
                <Button title="Sonuçlandır" onPress={() => (setReview(a), setResolution(""))} />
              </Panel>
            ))}
            {!rows.length ? <T kind="muted">Bekleyen itiraz yok.</T> : null}
            <Steps page={page} setPage={setPage} more={rows.length === 24} />
          </>
        )}
      </Resource>
      {review ? (
        <Sheet title="İtiraz sonucu" close={() => setReview(null)}>
          <Identity a={review} />
          <T kind="h3">Kullanıcının itirazı</T>
          <T>{review.message}</T>
          {review.status === "Resolved" && !review.decision ? <T>Bu başvuruya daha önce yalnız yanıt verilmiş. Hesabı açmak için kabul kararı ver.</T> : null}
          <Field label="Açıklama" multiline maxLength={1000} value={resolution} onChangeText={setResolution} />
          <T kind="muted">Kabul hesabı yeniden açar ve hesap/topluluk kısıtlarını kaldırır. Ret mevcut durumu korur.</T>
          {review.account_status === "Deleted" ? <T kind="muted">Eski silme işleminde kaldırılan araç ve fotoğraflar geri gelmez; temel boş hesap alanları yeniden oluşturulur.</T> : null}
          <Button kind="primary" title="Kabul et ve hesabı aç" disabled={busy || !resolution.trim()} onPress={() => void decide("Approved")} />
          <Button kind="danger" title="Reddet" disabled={busy || !resolution.trim()} onPress={() => void decide("Rejected")} />
        </Sheet>
      ) : null}
    </>
  );
}
