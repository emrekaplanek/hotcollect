import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { request } from "../lib";
import { Modal } from "../components";
import "../community.css";
const permissionLabels = {
  UsersRead: "Kullanıcıları gör",
  UsersRestrict: "Kullanıcıları kısıtla",
  UsersDelete: "Hesap sil",
  AdminsRead: "Adminleri gör",
  CatalogManage: "Katalog yönetimi",
  CommunityManage: "Topluluk kategorilerini yönet",
  ModerationReview: "Moderasyon",
  AuditRead: "Audit kayıtları",
};
export function AdminHome() {
  const { session } = useApp();
  return (
    <>
      <h1>Yönetim</h1>
      <div className="community-grid">
        {[
          ["admin-review", "Araç ve fotoğraf doğrulama", "ModerationReview"],
          ["admin-users", "Kullanıcılar", "UsersRead"],
          ["admin-admins", "Adminler", "AdminsRead"],
          ["community-moderation", "Topluluk moderasyonu", "ModerationReview"],
        ]
          .filter(
            ([, , p]) => session.owner || session.permissions?.includes(p),
          )
          .map(([route, title]) => (
            <a className="panel garage-card" href={"#" + route} key={route}>
              <h2>{title}</h2>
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
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const [history, setHistory] = useState(null);
  const state = useResource(
    "/access/" +
      (admins ? "admins" : "users") +
      "?" +
      new URLSearchParams({ q: term, status, role, page }),
    revision,
  );
  return (
    <>
      <div className="page-heading">
        <h1>{admins ? "Adminler" : "Kullanıcılar"}</h1>
        <a href="#admin">← Yönetim</a>
      </div>
      {admins && (
        <p>
          Yeni admin için Kullanıcılar ekranında doğrulanmış hesabı ara. Admin
          yetkilerini yalnız Kurucu Admin değiştirir.
        </p>
      )}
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
            placeholder="Ad veya doğrulanmış e-posta"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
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
            {["Active", "Suspended", "Banned", "Deleted"].map((s) => (
              <option key={s}>{s}</option>
            ))}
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
              <option key={r}>{r}</option>
            ))}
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
                      ? u.role
                      : "Kullanıcı"}{" "}
                  · {u.account_status}
                </p>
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
                        session.permissions?.includes("UsersDelete")) && (
                        <button
                          className="danger"
                          onClick={() => setEdit({ ...u, mode: "delete" })}
                        >
                          Hesabı sil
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
                {page} · {d.total} kayıt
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
      {!admins &&
        (session.owner || session.permissions?.includes("UsersRestrict")) && (
          <Appeals />
        )}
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
              <strong>{r.action}</strong>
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
  const [action, setAction] = useState("Suspended");
  const [until, setUntil] = useState("");
  const [step, setStep] = useState(1);
  const [confirm, setConfirm] = useState("");
  return (
    <Modal
      title={
        t.mode === "admin"
          ? "Admin yetkileri"
          : t.mode === "delete"
            ? "Hesabı sil"
            : "Hesap faaliyetleri"
      }
      close={close}
    >
      <form
        className="community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (t.mode === "delete" && step === 1) {
            setStep(2);
            return;
          }
          const endpoint =
            t.mode === "admin"
              ? "/access/admins/" + t.public_id
              : "/access/users/" +
                t.public_id +
                (t.mode === "account" ? "/status" : "");
          const body =
            t.mode === "admin"
              ? { role, active, permissions, reason, version: t.version || 0 }
              : t.mode === "account"
                ? {
                    action,
                    reason,
                    version: t.access_version,
                    until: until ? new Date(until).toISOString() : null,
                  }
                : { confirmation: confirm, reason, version: t.access_version };
          if (
            await act(
              () =>
                request(endpoint, body, t.mode === "delete" ? "DELETE" : "PUT"),
              "İşlem kaydedildi.",
            )
          )
            close();
        }}
      >
        <h3>{t.display_name || t.verified_email}</h3>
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
                <option>Admin</option>
                <option>Moderator</option>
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
                  ["Suspended", "Hesabı askıya al"],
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
        {t.mode === "delete" && (
          <>
            <p>
              Özel koleksiyon, listeler, kişisel görseller ve analizler silinir.
              Ortak katalog ve diğer kullanıcılar etkilenmez. Kimlik engelleme
              kaydı ve gerekli audit tutulur.
            </p>
            {step === 2 && (
              <label>
                Onaylamak için aşağıdaki kimliği yaz: <code>{t.public_id}</code>
                <input
                  required
                  autoComplete="off"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </label>
            )}
            <a
              href={
                "/auth/google?returnUrl=" + encodeURIComponent("/#admin-users")
              }
            >
              Hassas işlem için Google ile yeniden giriş
            </a>
          </>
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
        <button
          disabled={
            busy ||
            (t.mode === "delete" && step === 2 && confirm !== t.public_id)
          }
          className={t.mode === "delete" ? "danger" : "primary"}
        >
          {t.mode === "delete"
            ? step === 1
              ? "Sonuçları inceledim, devam et"
              : "Hesabı ve özel verileri sil"
            : "Kaydet"}
        </button>
      </form>
    </Modal>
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
                <h3>{a.display_name}</h3>
                <p>{a.message}</p>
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
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(
                      "/access/appeals/" + review.id,
                      { resolution },
                      "PUT",
                    ),
                  "İtiraz sonuçlandı.",
                )
              )
                setReview(null);
            }}
          >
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
              Kısıtlama gerekiyorsa kullanıcı ekranından ayrıca değiştirilir.
            </p>
            <button disabled={busy}>Kaydet</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
export function RestrictedAccount() {
  const { revision, act, busy, loadSession } = useApp();
  const [message, setMessage] = useState("");
  const state = useResource("/access/status", revision);
  return (
    <main className="public-garage">
      <h1>Hesap durumu</h1>
      <Resource state={state}>
        {(d) => (
          <>
            <p>{d.account.account_status}</p>
            <p>{d.account.status_reason}</p>
            {d.account.restricted_until && (
              <p>
                Bitiş:{" "}
                {new Date(d.account.restricted_until).toLocaleString("tr-TR")}
              </p>
            )}
            <form
              className="panel community-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await act(
                    () => request("/access/appeals", { message }),
                    "İtirazın kaydedildi.",
                  )
                )
                  setMessage("");
              }}
            >
              <label>
                İtirazın
                <textarea
                  maxLength={2000}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </label>
              <button disabled={busy || d.account.account_status === "Deleted"}>
                İtiraz gönder
              </button>
            </form>
            {d.appeals.map((a) => (
              <article className="panel" key={a.id}>
                <p>{a.message}</p>
                <p>
                  {a.status} · {a.resolution}
                </p>
              </article>
            ))}
          </>
        )}
      </Resource>
      <div className="actions">
        <button onClick={loadSession}>Durumu yenile</button>
        <button
          onClick={async () => {
            await request("/logout", {});
            await loadSession();
          }}
        >
          Çıkış yap
        </button>
      </div>
    </main>
  );
}

export function AccountStanding() {
  const { revision, act, busy } = useApp();
  const [message, setMessage] = useState("");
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
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () => request("/access/appeals", { message }),
                  "İtiraz kaydedildi.",
                )
              )
                setMessage("");
            }}
          >
            <label>
              İtirazın
              <textarea
                required
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <button disabled={busy}>İtiraz gönder</button>
          </form>
        </>
      )}
      {state.data.appeals?.map((a) => (
        <p key={a.id}>
          {a.status} · {a.resolution}
        </p>
      ))}
    </section>
  );
}
