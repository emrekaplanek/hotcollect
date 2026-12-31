import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { request } from "../lib";
import AdminBack from "./AdminBack";
import { MemberSummary } from "./AdminPlans";
import Credits from "./Credits";
import { Modal } from "../components";
import "../community.css";
import DeleteAccount from "./DeleteAccount";
const permissionLabels = {
  UsersRead: "Kullanıcıları gör",
  UsersRestrict: "Kullanıcıları kısıtla",
  AdminsRead: "Adminleri gör",
  CatalogManage: "Katalog yönetimi",
  CommunityManage: "Topluluk kategorilerini yönet",
  ModerationReview: "Moderasyon",
  AuditRead: "İşlem geçmişini gör",
  ScansRead: "Üye taramalarını incele",
  PlansManage: "Üyeleri Pro veya Standart yap",
  AdsManage: "Reklamları yönet",
  PaymentsManage: "Fiyat ve ödeme ayarlarını yönet",
  CreditsManage: "Tarama hakkı ve Hot Point yönet",
  SettingsManage: "Analytics, Firebase, marka ve hukuki bilgileri yönet",
};
const roleLabels = {
  Owner: "Kurucu Admin",
  Admin: "Admin",
  Moderator: "Moderatör",
  User: "Kullanıcı",
};
const accountLabels = {
  Active: "Aktif",
  Inactive: "Pasif",
  Suspended: "Askıda",
  Banned: "Kullanıma kapalı",
  Deleted: "Silinmiş",
};
const historyLabels = {
  "plan.Pro": "Pro plana geçirildi",
  "plan.Standard": "Standart plana geçirildi",
  "credits.scan": "Tarama hakkı değiştirildi",
  "credits.point": "Hot Point değiştirildi",
  "scan-limit.set": "Kişisel tarama limiti verildi",
  "scan-limit.removed": "Kişisel tarama limiti kaldırıldı",
  "admin.grant": "Yönetici yetkileri değiştirildi",
  "account.Warning": "Uyarı gönderildi",
  "account.Inactive": "Hesap pasife alındı",
  "account.Suspended": "Hesap askıya alındı",
  "account.Banned": "Hesap kullanıma kapatıldı",
  "account.Active": "Hesap yeniden açıldı",
  "account.Deleted": "Hesap silindi",
  "account.CommunityRestrict": "Topluluk faaliyetleri durduruldu",
  "account.CommunityRestore": "Topluluk kısıtı kaldırıldı",
  "account.appeal": "Hesap itirazı gönderildi",
  "appeal.Approved": "Hesap itirazı kabul edildi",
  "appeal.Rejected": "Hesap itirazı reddedildi",
  "content.appeal": "İçerik itirazı sonuçlandırıldı",
};
export function AdminHome() {
  const { session, revision } = useApp();
  const problems = useResource(
    session.admin &&
      (session.owner || session.permissions?.includes("ModerationReview"))
      ? "/admin/problem-reports"
      : "/session",
    revision,
  );
  const missing = useResource(
    session.admin &&
      (session.owner || session.permissions?.includes("CatalogManage"))
      ? "/admin/catalog/missing-vehicles"
      : "/session",
    revision,
  );
  const waiting = {
    "admin-problems": Number(problems.data?.total) || 0,
    "admin-missing": Number(missing.data?.total) || 0,
  };
  return (
    <>
      <h1>Admin Paneli</h1>
      {session.owner && <FounderStatus />}
      <div className="community-grid">
        {[
          ["admin-review", "Araç ve fotoğraf doğrulama", "ModerationReview"],
          ["admin-missing", "Eksik araç bildirimleri", "CatalogManage"],
          ["admin-users", "Kullanıcılar ve planlar", "UsersRead"],
          ["admin-plans", "Üyelik ve ödeme", "PaymentsManage"],
          ["admin-ads", "Reklamlar", "AdsManage"],
          ["admin-scan-rules", "Tarama hakkı ve Hot Point", "CreditsManage"],
          ["admin-analytics", "Analytics ve Firebase", "SettingsManage"],
          ["admin-site", "Marka ve hukuki bilgiler", "SettingsManage"],
          ["admin-seo", "Google ve açık sayfalar", "SettingsManage"],
          ["admin-diagnostics", "Reklam ve ölçüm teşhisi", "AdsManage"],
          ["admin-admins", "Adminler", "AdminsRead"],
          ["community-moderation", "Topluluk moderasyonu", "ModerationReview"],
          ["admin-problems", "Teknik sorun bildirimleri", "ModerationReview"],
          ["admin-scans", "Üye taramaları", "ScansRead"],
        ]
          .filter(
            ([route, , p]) =>
              // Vehicle review, problem reports and scans also need the Admin role; moderators only handle the community.
              (![
                "admin-review",
                "admin-missing",
                "admin-problems",
                "admin-scans",
                "admin-plans",
                "admin-ads",
                "admin-scan-rules",
                "admin-analytics",
                "admin-site",
                "admin-seo",
                "admin-diagnostics",
              ].includes(route) ||
                session.admin) &&
              (session.owner ||
                session.permissions?.includes(p) ||
                (route === "admin-diagnostics" &&
                  session.permissions?.includes("SettingsManage"))),
          )
          .map(([route, title]) => (
            <a className="panel garage-card" href={"#" + route} key={route}>
              <h2>{title}</h2>
              {waiting[route] > 0 && <p>{waiting[route]} bekleyen bildirim</p>}
            </a>
          ))}
      </div>
    </>
  );
}
export default function AccessManagement({ admins = false }) {
  const { session, revision, act, busy } = useApp();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState("");
  const [role, setRole] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [visibility, setVisibility] = useState("");
  const [plan, setPlan] = useState("");
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const [history, setHistory] = useState(null);
  const [credits, setCredits] = useState(null);
  const state = useResource(
    "/access/" +
      (admins ? "admins" : "users") +
      "?" +
      new URLSearchParams({
        q: term,
        status,
        role,
        page,
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(visibility ? { visibility } : {}),
        ...(plan ? { plan } : {}),
      }),
    revision,
  );
  return (
    <>
      <AdminBack />
      <div className="page-heading">
        <h1>{admins ? "Adminler" : "Kullanıcılar"}</h1>
      </div>
      {admins && (
        <p>
          Yeni admin için Kullanıcılar ekranında doğrulanmış hesabı ara. Admin
          yetkilerini yalnız Kurucu Admin değiştirir.
        </p>
      )}
      {!admins && <MemberSummary />}
      <form
        className="community-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(q);
          setPage(1);
        }}
      >
        <label>
          Kullanıcı ara
          <input
            placeholder="Ad, kullanıcı adı veya doğrulanmış e-posta"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {!admins && (
          <label>
            Plan
            <select
              value={plan}
              onChange={(e) => {
                setPlan(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tümü</option>
              <option value="Standard">Standart</option>
              <option value="Pro">Pro</option>
            </select>
          </label>
        )}
        <label>
          Hesap durumu
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tümü</option>
            {["Active", "Inactive", "Suspended", "Banned", "Deleted"].map(
              (s) => (
                <option key={s} value={s}>
                  {accountLabels[s]}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          Rol
          <select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tümü</option>
            {["Owner", "Admin", "Moderator", "User"].map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Kayıt başlangıcı
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Kayıt bitişi
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Garaj görünürlüğü
          <select
            value={visibility}
            onChange={(e) => {
              setVisibility(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tümü</option>
            <option value="public">Herkese açık</option>
            <option value="private">Özel</option>
            <option value="none">Henüz oluşturulmamış</option>
          </select>
        </label>
        <button>Ara</button>
        <button
          type="button"
          onClick={() => {
            setQ("");
            setTerm("");
            setStatus("");
            setRole("");
            setFrom("");
            setTo("");
            setVisibility("");
            setPlan("");
            setPage(1);
          }}
        >
          Filtreleri temizle
        </button>
      </form>
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.length === 0 && <p>Kullanıcı bulunamadı.</p>}
            {d.items.map((u) => (
              <article className="panel access-card" key={u.public_id}>
                <h2>{u.display_name || "İsimsiz hesap"}</h2>
                <p>
                  {u.verified_email || "Doğrulanmış e-posta henüz kaydedilmedi"}
                </p>
                <p>
                  {u.protected_owner
                    ? "Kurucu Admin · Korunan hesap"
                    : u.active
                      ? roleLabels[u.role] || u.role
                      : "Kullanıcı"}{" "}
                  · {accountLabels[u.account_status] || u.account_status}
                </p>
                {!admins && <MemberStats user={u} base={d.baseScanLimit} />}
                {u.added_at && (
                  <p>
                    Ekleyen: {u.added_by_name || "Yönetici"} ·{" "}
                    {new Date(u.added_at).toLocaleString("tr-TR")} ·{" "}
                    {u.active ? "Yetki açık" : "Adminlik durdurulmuş"}
                  </p>
                )}
                {u.community_restricted && <p>Topluluk faaliyetleri kısıtlı</p>}
                <div className="actions">
                  <button onClick={() => setHistory(u)}>Geçmiş</button>
                  {!admins && (
                    <button onClick={() => setCredits(u)}>
                      Haklar ve puanlar
                    </button>
                  )}
                  {!admins &&
                    !u.protected_owner &&
                    u.account_status !== "Deleted" &&
                    !(u.pro && !u.plan_source) &&
                    (session.owner ||
                      session.permissions?.includes("PlansManage")) && (
                      <button onClick={() => setEdit({ ...u, mode: "plan" })}>
                        {u.pro ? "Standart yap" : "Pro yap"}
                      </button>
                    )}
                  {!u.protected_owner && u.account_status !== "Deleted" && (
                    <>
                      <button
                        onClick={() => setEdit({ ...u, mode: "account" })}
                        disabled={
                          !session.owner &&
                          !session.permissions?.includes("UsersRestrict")
                        }
                      >
                        Hesap faaliyetleri
                      </button>
                      {session.owner && (
                        <button
                          onClick={() => setEdit({ ...u, mode: "admin" })}
                        >
                          Admin yetkileri
                        </button>
                      )}
                      {(session.owner ||
                        session.permissions?.includes("UsersRestrict")) && (
                        <button
                          className="danger"
                          onClick={() =>
                            setEdit({
                              ...u,
                              mode: "account",
                              initialAction:
                                u.account_status === "Inactive"
                                  ? "Active"
                                  : "Inactive",
                            })
                          }
                        >
                          {u.account_status === "Inactive"
                            ? "Yeniden aç"
                            : "Pasife al"}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            ))}
            <div className="actions">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Önceki
              </button>
              <span>
                Sayfa {page} · {d.total} kayıt
              </span>
              <button
                disabled={page * 24 >= d.total}
                onClick={() => setPage(page + 1)}
              >
                Sonraki
              </button>
            </div>
          </>
        )}
      </Resource>
      {edit && (
        <AccessEditor
          key={edit.public_id + edit.mode}
          target={edit}
          close={() => setEdit(null)}
          act={act}
          busy={busy}
        />
      )}{" "}
      {history && (
        <Modal title="İşlem geçmişi" close={() => setHistory(null)}>
          <AccessHistory id={history.public_id} />
        </Modal>
      )}
      {credits && <Credits user={credits} close={() => setCredits(null)} />}
      {!admins &&
        (session.owner || session.permissions?.includes("UsersRestrict")) && (
          <Appeals />
        )}
    </>
  );
}
const planSources = {
  iyzico: "web aboneliği",
  apple: "App Store",
  google: "Google Play",
  admin: "yönetici açtı",
};
function MemberStats({ user: u, base = 5 }) {
  const limit = u.scan_limit ?? base;
  const day = (v) => (v ? new Date(v).toLocaleDateString("tr-TR") : "–");
  return (
    <>
      <p>
        <span className={"plan-badge" + (u.pro ? " pro" : "")}>
          {u.pro ? "Pro" : "Standart"}
        </span>{" "}
        {u.pro &&
          (u.plan_source
            ? planSources[u.plan_source] +
              (u.plan_until ? ` · ${day(u.plan_until)} tarihine kadar` : "")
            : "yönetici hesabı")}
      </p>
      <dl className="member-stats">
        {[
          ["Kayıt günü", day(u.created_at)],
          [
            "AI taraması",
            u.pro ? u.ai_used : `${Math.min(u.ai_used, limit)}/${limit}`,
          ],
          ["Bonus tarama", u.ai_bonus ?? 0],
          ["Cihazda tarama", u.device_scans],
          ["Kullandığı gün", u.days_used],
          ["Son kullanım", day(u.last_day)],
          ["Koleksiyonda araç", `${u.vehicles} (${u.copies} kopya)`],
          ["Listelerde araç", `${u.list_vehicles} (${u.lists} liste)`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
function AccessHistory({ id }) {
  const state = useResource("/access/users/" + id + "/history");
  return (
    <Resource state={state}>
      {(rows) => (
        <>
          {rows.length === 0 && <p>İşlem kaydı yok.</p>}
          {rows.map((r) => (
            <article key={r.id}>
              <strong>{historyLabels[r.action] || r.action}</strong>
              <p>{r.reason}</p>
              <small>
                {r.actor_name || "Yönetici"} ·{" "}
                {new Date(r.created_at).toLocaleString("tr-TR")}
              </small>
            </article>
          ))}
        </>
      )}
    </Resource>
  );
}
function AccessEditor({ target: t, close, act, busy }) {
  const [reason, setReason] = useState("");
  const [role, setRole] = useState(t.role || "Admin");
  const [active, setActive] = useState(t.active ?? true);
  const [permissions, setPermissions] = useState(
    t.permissions || ["ModerationReview"],
  );
  const [action, setAction] = useState(t.initialAction || "Suspended");
  const [until, setUntil] = useState("");
  return (
    <Modal
      title={
        t.mode === "plan"
          ? t.pro
            ? "Standart plana geçir"
            : "Pro plana geçir"
          : t.mode === "admin"
            ? "Admin yetkileri"
            : "Hesap faaliyetleri"
      }
      close={close}
    >
      <form
        className="community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (t.mode === "plan") {
            const plan = t.pro ? "Standard" : "Pro";
            const body = {
              plan,
              reason,
              version: t.access_version,
              // The chosen day itself still belongs to the membership.
              until:
                plan === "Pro" && until
                  ? new Date(until + "T23:59:59").toISOString()
                  : null,
            };
            if (
              await act(
                () => request(`/access/users/${t.public_id}/plan`, body, "PUT"),
                plan === "Pro"
                  ? "Üye Pro plana geçirildi."
                  : "Üye Standart plana geçirildi.",
              )
            )
              close();
            return;
          }
          const endpoint =
            t.mode === "admin"
              ? "/access/admins/" + t.public_id
              : "/access/users/" + t.public_id + "/status";
          const body =
            t.mode === "admin"
              ? { role, active, permissions, reason, version: t.version || 0 }
              : {
                  action,
                  reason,
                  version: t.access_version,
                  until: until ? new Date(until).toISOString() : null,
                };
          if (
            await act(() => request(endpoint, body, "PUT"), "İşlem kaydedildi.")
          )
            close();
        }}
      >
        <h3>{t.display_name || t.verified_email || "İsimsiz hesap"}</h3>
        {t.mode === "plan" &&
          (t.pro ? (
            <p>
              Üyenin Pro özellikleri hemen kapanır; koleksiyonu aynen kalır. Web
              aboneliği varsa iptal edilir. Para iadesi gerekiyorsa iyzico
              panelinden ayrıca yapılır.
            </p>
          ) : (
            <label>
              Bitiş günü (isteğe bağlı)
              <input
                type="date"
                value={until}
                min={new Date().toLocaleDateString("sv")}
                onChange={(e) => setUntil(e.target.value)}
              />
              <small>Boş bırakırsan süresiz olur. Ücret alınmaz.</small>
            </label>
          ))}
        {t.mode === "admin" && (
          <>
            <label>
              Rol
              <select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  if (e.target.value === "Moderator")
                    setPermissions(["ModerationReview"]);
                }}
              >
                <option value="Admin">Admin</option>
                <option value="Moderator">Moderatör</option>
              </select>
            </label>
            <label className="community-check">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />
              Adminlik aktif
            </label>
            <div className="access-permissions">
              {Object.entries(permissionLabels)
                .filter(
                  ([p]) => role !== "Moderator" || p === "ModerationReview",
                )
                .map(([p, label]) => (
                  <label className="community-check" key={p}>
                    <input
                      type="checkbox"
                      checked={permissions.includes(p)}
                      onChange={(e) =>
                        setPermissions(
                          e.target.checked
                            ? [...permissions, p]
                            : permissions.filter((x) => x !== p),
                        )
                      }
                    />
                    {label}
                  </label>
                ))}
            </div>
          </>
        )}
        {t.mode === "account" && (
          <>
            <label>
              İşlem
              <select
                value={action}
                onChange={(e) => setAction(e.target.value)}
              >
                {[
                  ["Warning", "Uyarı gönder"],
                  ["Inactive", "Hesabı pasife al"],
                  ["Suspended", "Hesabı geçici askıya al"],
                  ["Banned", "Hesabı süresiz kapat"],
                  ["Active", "Hesabı yeniden aç"],
                  [
                    "CommunityRestrict",
                    "Yalnız topluluk faaliyetlerini durdur",
                  ],
                  ["CommunityRestore", "Topluluk kısıtını kaldır"],
                ].map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {["Suspended", "CommunityRestrict"].includes(action) && (
              <label>
                Bitiş (isteğe bağlı)
                <input
                  type="datetime-local"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </label>
            )}
          </>
        )}
        {t.mode === "account" && action === "Inactive" && (
          <p>
            Hesap erişimi durur; ad, e-posta, koleksiyon ve fotoğraflar korunur.
            Daha sonra yeniden açılabilir.
          </p>
        )}
        <label>
          Gerekçe
          <textarea
            required
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <button disabled={busy || !reason.trim()} className="primary">
          Kaydet
        </button>
      </form>
    </Modal>
  );
}
function AppealIdentity({ appeal: a, compact = false }) {
  const deleted = a.account_status === "Deleted";
  const status = accountLabels[a.account_status] || a.account_status;
  const date = (value) =>
    value ? new Date(value).toLocaleString("tr-TR") : "Belirtilmemiş";
  const email =
    a.identity_visible === false
      ? "E-posta için kullanıcı görüntüleme yetkisi gerekir."
      : a.verified_email ||
        (deleted
          ? "Silinen hesapta e-posta bilgisi kaldırılmış."
          : "Doğrulanmış e-posta bulunmuyor.");
  return (
    <section className="appeal-identity">
      <h3>{a.display_name || "İsimsiz hesap"}</h3>
      <p>
        {a.username
          ? "@" + a.username
          : deleted
            ? "Silinmiş hesap itirazı"
            : "Kullanıcı adı bulunmuyor"}
      </p>
      <p>{email}</p>
      {!compact && (
        <dl>
          <dt>Profil adı</dt>
          <dd>{a.profile_name || "Bulunmuyor"}</dd>
          <dt>Hesap durumu</dt>
          <dd>{status}</dd>
          <dt>Hesap kimliği</dt>
          <dd>{a.public_id}</dd>
          <dt>Kayıt tarihi</dt>
          <dd>{date(a.account_created_at)}</dd>
          <dt>İtiraz tarihi</dt>
          <dd>{date(a.created_at)}</dd>
          <dt>Kısıtlama gerekçesi</dt>
          <dd>{a.status_reason || a.community_reason || "Belirtilmemiş"}</dd>
          {(a.restricted_until || a.community_until) && (
            <>
              <dt>Kısıtlama bitişi</dt>
              <dd>{date(a.restricted_until || a.community_until)}</dd>
            </>
          )}
        </dl>
      )}
    </section>
  );
}
function Appeals() {
  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [review, setReview] = useState(null);
  const [resolution, setResolution] = useState("");
  const state = useResource("/access/appeals?page=" + page, revision);
  return (
    <section className="panel">
      <h2>Hesap itirazları</h2>
      <Resource state={state}>
        {(rows) => (
          <>
            {rows.map((a) => (
              <article key={a.id}>
                <AppealIdentity appeal={a} compact />
                <p>{a.message}</p>
                {a.status === "Resolved" && !a.decision && (
                  <p>
                    Önceki yanıtta hesap durumu değiştirilmemiş. Kabul veya ret
                    kararı verilmeli.
                  </p>
                )}
                <button
                  onClick={() => {
                    setReview(a);
                    setResolution("");
                  }}
                >
                  Sonuçlandır
                </button>
              </article>
            ))}
            {rows.length === 0 && <p>Bekleyen itiraz yok.</p>}
            <div className="actions">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Önceki
              </button>
              <button
                disabled={rows.length < 24}
                onClick={() => setPage(page + 1)}
              >
                Sonraki
              </button>
            </div>
          </>
        )}
      </Resource>
      {review && (
        <Modal title="İtiraz sonucu" close={() => setReview(null)}>
          <AppealIdentity appeal={review} />
          <h3>Kullanıcının itirazı</h3>
          <p className="community-text">{review.message}</p>
          <div className="community-form">
            {review.status === "Resolved" && !review.decision && (
              <p>
                Bu başvuruya daha önce yalnız yanıt verilmiş. Hesabı açmak için
                kabul kararı ver.
              </p>
            )}
            <label>
              Açıklama
              <textarea
                required
                value={resolution}
                maxLength={1000}
                onChange={(e) => setResolution(e.target.value)}
              />
            </label>
            <p>
              Kabul hesabı yeniden açar ve hesap/topluluk kısıtlarını kaldırır.
              Ret mevcut durumu korur.
            </p>
            {review.account_status === "Deleted" && (
              <p>
                Eski silme işleminde kaldırılan araç ve fotoğraflar geri gelmez;
                temel boş hesap alanları yeniden oluşturulur.
              </p>
            )}
            <div className="actions">
              {[
                ["Approved", "Kabul et ve hesabı aç"],
                ["Rejected", "Reddet"],
              ].map(([decision, label]) => (
                <button
                  key={decision}
                  className={decision === "Approved" ? "primary" : "danger"}
                  disabled={busy || !resolution.trim()}
                  onClick={async () => {
                    if (
                      await act(
                        () =>
                          request(
                            "/access/appeals/" + review.id,
                            {
                              decision,
                              resolution,
                              version: review.version,
                              accountVersion: review.account_version,
                            },
                            "PUT",
                          ),
                        decision === "Approved"
                          ? "İtiraz kabul edildi; hesap açıldı."
                          : "İtiraz reddedildi.",
                      )
                    )
                      setReview(null);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
function AccountAppeal({ data }) {
  const { act, busy, refresh } = useApp();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const allowed = data.appeal?.canSubmit === true;
  const pending = data.appeal?.pending === true;
  const reason = data.appeal?.reason;
  return (
    <>
      <form
        className="panel community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!allowed || !message.trim() || busy) return;
          setError("");
          const ok = await act(async () => {
            try {
              return await request("/access/appeals", {
                message: message.trim(),
              });
            } catch (e) {
              setError(e.message);
              if (e.status === 409 || e.status === 403) refresh();
              throw e;
            }
          }, "İtirazın kaydedildi ve incelemeye gönderildi.");
          if (ok) setMessage("");
        }}
      >
        <h2>Hesap itirazı</h2>
        {reason && (
          <p id="appeal-unavailable" role="status">
            {reason}
          </p>
        )}
        <label>
          İtiraz açıklaman
          <textarea
            required
            maxLength={2000}
            value={message}
            disabled={!allowed || busy}
            aria-describedby={reason ? "appeal-unavailable" : "appeal-help"}
            placeholder="Karara neden itiraz ettiğini yaz."
            onChange={(e) => {
              setMessage(e.target.value);
              setError("");
            }}
          />
        </label>
        {!reason && (
          <small id="appeal-help">Göndermek için itiraz açıklamanı yaz.</small>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          className="primary"
          disabled={busy || !allowed || !message.trim()}
        >
          {busy
            ? "Gönderiliyor…"
            : pending
              ? "İtiraz incelemede"
              : "İtiraz gönder"}
        </button>
      </form>
      {data.appeals?.map((a) => (
        <article className="panel" key={a.id}>
          <strong>
            {a.status === "Pending"
              ? "İnceleme bekliyor"
              : a.decision === "Approved"
                ? "Kabul edildi · Hesabın açıldı"
                : a.decision === "Rejected"
                  ? "Reddedildi"
                  : "Yanıtlandı · Hesap durumu değiştirilmedi"}
          </strong>
          <p>{a.message}</p>
          {a.resolution && <p>Yanıt: {a.resolution}</p>}
        </article>
      ))}
    </>
  );
}
function AccountStatusRefresh() {
  const { loadSession, refresh, busy } = useApp();
  const [checking, setChecking] = useState(false);
  return (
    <div>
      <button
        type="button"
        disabled={checking || busy}
        onClick={async () => {
          setChecking(true);
          try {
            await loadSession();
            refresh();
          } finally {
            setChecking(false);
          }
        }}
      >
        {checking ? "Kontrol ediliyor…" : "Hesap durumunu kontrol et"}
      </button>
      <p className="muted">
        Yönetici kararını ve itiraz sonucunu yeniden kontrol eder. Yeni itiraz
        göndermez.
      </p>
    </div>
  );
}
export function RestrictedAccount() {
  const { revision, loadSession, session } = useApp();
  const state = useResource("/access/status", revision);
  return (
    <main className="public-garage">
      <h1>Hesap durumu</h1>
      {session.publicId && (
        <p>
          Hesap kimliği: <code>{session.publicId}</code>
        </p>
      )}
      <Resource state={state}>
        {(d) => (
          <>
            <p>
              {{
                Suspended: "Hesabın askıya alınmış",
                Banned: "Hesabın kullanıma kapatılmış",
                Inactive: "Hesabın pasife alınmış",
                Deleted: "Bu hesap silinmiş",
                Active: "Hesabın aktif",
              }[d.account.account_status] || d.account.account_status}
            </p>
            <p>{d.account.status_reason}</p>
            {d.account.account_status === "Deleted" && (
              <p>
                Hesabının silinmesi kararına itiraz edebilirsin. Başvurun
                yönetici tarafından incelenecek.
              </p>
            )}
            {d.account.restricted_until && (
              <p>
                Bitiş:{" "}
                {new Date(d.account.restricted_until).toLocaleString("tr-TR")}
              </p>
            )}
            <AccountAppeal data={d} />
          </>
        )}
      </Resource>
      <div className="actions">
        <AccountStatusRefresh />
        <button
          onClick={async () => {
            await request("/logout", {});
            await loadSession();
          }}
        >
          Çıkış yap
        </button>
      </div>
      {state.data && state.data.account.account_status !== "Deleted" && (
        <DeleteAccount />
      )}
    </main>
  );
}
export function AccountStanding() {
  const { revision } = useApp();
  const state = useResource("/access/status", revision);
  if (
    !state.data?.account?.community_restricted &&
    !state.data?.warnings?.length
  )
    return null;
  return (
    <section className="panel">
      <h2>Hesap bilgilendirmeleri</h2>
      {state.data.warnings?.map((w, i) => (
        <p key={i}>Uyarı: {w.reason}</p>
      ))}
      {state.data.account.community_restricted && (
        <>
          <p>
            Topluluk faaliyetlerin kısıtlı:{" "}
            {state.data.account.community_reason}
          </p>
          {state.data.account.community_until && (
            <p>
              Bitiş:{" "}
              {new Date(state.data.account.community_until).toLocaleString(
                "tr-TR",
              )}
            </p>
          )}
          <AccountAppeal data={state.data} />
          <AccountStatusRefresh />
        </>
      )}
    </section>
  );
}

function FounderStatus() {
  const s = useResource("/access/founder");
  return (
    <Resource state={s}>
      {(d) => (
        <section className="panel founder-status">
          <strong>
            {d.pinned && d.identity?.current_identity && d.identity?.verified
              ? "✓ Kurucu kimliği doğrulandı ve korunuyor"
              : "Kurucu kimliği doğrulanmalı"}
          </strong>
          {d.identity?.pinned_at && (
            <small>
              Kimlik eşleştirme:{" "}
              {new Date(d.identity.pinned_at).toLocaleString("tr-TR")}
            </small>
          )}
        </section>
      )}
    </Resource>
  );
}
