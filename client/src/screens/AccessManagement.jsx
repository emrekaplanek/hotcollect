import {Activity,ChartColumn,CircleAlert,CreditCard,History,Languages,Megaphone,MessagesSquare,PackageSearch,ScanLine,Search,Settings,ShieldCheck,UserCog,Users,Wrench} from "lucide-react";
import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { request } from "../lib";
import AdminBack from "./AdminBack";
import AdminRelease from "./AdminRelease";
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
const adminIcons={"admin-review":ShieldCheck,"admin-missing":PackageSearch,"admin-users":Users,"admin-plans":CreditCard,"admin-ads":Megaphone,"admin-scan-rules":ScanLine,"admin-analytics":ChartColumn,"admin-site":Settings,"admin-localization":Languages,"admin-seo":Search,"admin-services":Wrench,"admin-diagnostics":Activity,"admin-admins":UserCog,"community-moderation":MessagesSquare,"admin-problems":CircleAlert,"admin-scans":History};
export function AdminHome() {
  useHCTranslation(["common","accessmanagement"]);

  const [find,setFind]=useState("");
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
      <h1>{_t("m_5cd28fc9")}</h1>
      {session.admin && <AdminRelease />}
      {session.owner && <FounderStatus />}
      <label className="admin-tool-search"><Search size={18} aria-hidden="true"/><input aria-label={_t("feedback.searchAdmin")} placeholder={_t("feedback.searchAdmin")} value={find} onChange={e=>setFind(e.target.value)}/></label>
      <div className="admin-tools">
        {[
          ["admin-review", _t("m_2c492f77"), "ModerationReview"],
          ["admin-missing", _t("m_76fa4895"), "CatalogManage"],
          ["admin-users", _t("m_c46affef"), "UsersRead"],
          ["admin-plans", _t("m_52705067"), "PaymentsManage"],
          ["admin-ads", "Reklamlar", "AdsManage"],
          ["admin-scan-rules", _t("m_8580c6b7"), "CreditsManage"],
          ["admin-analytics", _t("m_da816351"), "SettingsManage"],
          ["admin-site", _t("m_bad1ced3"), "SettingsManage"],
          ["admin-localization", _t("localization.title"), "SettingsManage"],
          ["admin-seo", _t("m_4a154386"), "SettingsManage"],
          ["admin-services", _t("services.title"), "SettingsManage"],
          ["admin-diagnostics", _t("m_d65075ad"), "AdsManage"],
          ["admin-admins", "Adminler", "AdminsRead"],
          ["community-moderation", _t("m_364a1dfb"), "ModerationReview"],
          ["admin-problems", _t("m_9bc6f45e"), "ModerationReview"],
          ["admin-scans", _t("m_935d8705"), "ScansRead"],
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
                "admin-services",
                "admin-diagnostics",
              ].includes(route) ||
                session.admin) &&
              (session.owner ||
                session.permissions?.includes(p) ||
                (route === "admin-diagnostics" &&
                  session.permissions?.includes("SettingsManage"))),
          )
          .filter(([,title])=>_ui(title).toLocaleLowerCase(getCulture()).includes(find.toLocaleLowerCase(getCulture())))
          .map(([route, title]) => { const Icon=adminIcons[route]||Settings; return (
            <a className="panel admin-tool" href={"#" + route} key={route}>
              <Icon size={20} aria-hidden="true"/><h2>{_ui(title)}</h2>
              {waiting[route] > 0 && <p>{_t("m_b1f9a03c", {p0: waiting[route]})}</p>}
            </a>
          );})}
      </div>
    </>
  );
}
export default function AccessManagement({ admins = false }) {
  useHCTranslation(["common","accessmanagement"]);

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
        <h1>{admins ? "Adminler" : _t("m_ba50dac0")}</h1>
      </div>
      {admins && (
        <p>{_t("m_16ec2058")}</p>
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
        <label>{_t("m_30a28087")}<input
            placeholder={_t("m_043ba147")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        {!admins && (
          <label>{_t("m_1eab5e32")}<select
              value={plan}
              onChange={(e) => {
                setPlan(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{_t("m_c887d6f4")}</option>
              <option value="Standard">{_t("m_f0169238")}</option>
              <option value="Pro">Pro</option>
            </select>
          </label>
        )}
        <label>{_t("m_172dacee")}<select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{_t("m_c887d6f4")}</option>
            {["Active", "Inactive", "Suspended", "Banned", "Deleted"].map(
              (s) => (
                <option key={s} value={s}>
                  {accountLabels[s]}
                </option>
              ),
            )}
          </select>
        </label>
        <label>{_t("m_8f9890e6")}<select
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{_t("m_c887d6f4")}</option>
            {["Owner", _t("m_dcffa3b4"), "Moderator", "User"].map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </select>
        </label>
        <label>{_t("m_7130a81e")}<input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>{_t("m_32191189")}<input
            type="date"
            value={to}
            min={from}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>{_t("m_d5d89dc8")}<select
            value={visibility}
            onChange={(e) => {
              setVisibility(e.target.value);
              setPage(1);
            }}
          >
            <option value="">{_t("m_c887d6f4")}</option>
            <option value="public">{_t("m_72f08188")}</option>
            <option value="private">{_t("m_406ad718")}</option>
            <option value="none">{_t("m_ee3e897e")}</option>
          </select>
        </label>
        <button>{_t("m_9efb58a1")}</button>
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
        >{_t("m_9fcce8dd")}</button>
      </form>
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.length === 0 && <p>{_t("m_6940c25d")}</p>}
            {d.items.map((u) => (
              <article className="panel access-card" key={u.public_id}>
                <h2>{u.display_name || _t("m_0d649e75")}</h2>
                <p>
                  {u.verified_email || _t("m_fd318630")}
                </p>
                <p>
                  {u.protected_owner
                    ? _t("m_dc1ad367")
                    : u.active
                      ? roleLabels[u.role] || u.role
                      : _t("m_8d5cd7f1")}{" "}
                  · {accountLabels[u.account_status] || u.account_status}
                </p>
                {!admins && <MemberStats user={u} base={d.baseScanLimit} />}
                {u.added_at && (
                  <p>{_t("m_0d2f8ac8")}{" "}{u.added_by_name || _t("m_36211850")} ·{" "}
                    {new Date(u.added_at).toLocaleString(getCulture())} ·{" "}
                    {u.active ? _t("m_bad616af") : _t("m_55c49b42")}
                  </p>
                )}
                {u.community_restricted && <p>{_t("m_19cf14bd")}</p>}
                <div className="actions">
                  <button onClick={() => setHistory(u)}>{_t("m_00555391")}</button>
                  {!admins && (
                    <button onClick={() => setCredits(u)}>{_t("m_c5c58128")}</button>
                  )}
                  {!admins &&
                    !u.protected_owner &&
                    u.account_status !== "Deleted" &&
                    !(u.pro && !u.plan_source) &&
                    (session.owner ||
                      session.permissions?.includes("PlansManage")) && (
                      <button onClick={() => setEdit({ ...u, mode: "plan" })}>
                        {u.pro ? _t("m_bf25d4a2") : _t("m_e4ff7ae2")}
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
                      >{_t("m_243ee0b7")}</button>
                      {session.owner && (
                        <button
                          onClick={() => setEdit({ ...u, mode: "admin" })}
                        >{_t("m_09a1cf5c")}</button>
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
                            ? _t("m_e31b246b")
                            : _t("m_5a288f28")}
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            ))}
            <div className="actions">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>{_t("m_2037d289")}</button>
              <span>{_t("m_eaed8be3", {p0: page, p1: d.total})}</span>
              <button
                disabled={page * 24 >= d.total}
                onClick={() => setPage(page + 1)}
              >{_t("m_c2bc7132")}</button>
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
        <Modal title={_t("m_1ab1e3f5")} close={() => setHistory(null)}>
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
  useHCTranslation(["common","accessmanagement"]);

  const limit = u.scan_limit ?? base;
  const day = (v) => (v ? new Date(v).toLocaleDateString(getCulture()) : "–");
  return (
    <>
      <p>
        <span className={"plan-badge" + (u.pro ? " pro" : "")}>
          {u.pro ? "Pro" : _t("m_f0169238")}
        </span>{" "}
        {u.pro &&
          (u.plan_source
            ? planSources[u.plan_source] +
              (u.plan_until ? ` · ${day(u.plan_until)} tarihine kadar` : "")
            : _t("m_b0f9549a"))}
      </p>
      <dl className="member-stats">
        {[
          [_t("m_2718a366"), day(u.created_at)],
          [
            _t("m_ea2beee9"),
            u.pro ? u.ai_used : `${Math.min(u.ai_used, limit)}/${limit}`,
          ],
          [_t("m_caf652a8"), u.ai_bonus ?? 0],
          [_t("m_1e3d9fa9"), u.device_scans],
          [_t("m_18aa17d6"), u.days_used],
          [_t("m_da0a27f4"), day(u.last_day)],
          [_t("m_d1e049e1"), `${u.vehicles} (${u.copies} kopya)`],
          [_t("m_5392d507"), `${u.list_vehicles} (${u.lists} liste)`],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{_ui(label)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
function AccessHistory({ id }) {
  useHCTranslation(["common","accessmanagement"]);

  const state = useResource("/access/users/" + id + "/history");
  return (
    <Resource state={state}>
      {(rows) => (
        <>
          {rows.length === 0 && <p>{_t("m_5e083ecb")}</p>}
          {rows.map((r) => (
            <article key={r.id}>
              <strong>{historyLabels[r.action] || r.action}</strong>
              <p>{r.reason}</p>
              <small>
                {r.actor_name || _t("m_36211850")} ·{" "}
                {new Date(r.created_at).toLocaleString(getCulture())}
              </small>
            </article>
          ))}
        </>
      )}
    </Resource>
  );
}
function AccessEditor({ target: t, close, act, busy }) {
  useHCTranslation(["common","accessmanagement"]);

  const [reason, setReason] = useState("");
  const [role, setRole] = useState(t.role || _t("m_dcffa3b4"));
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
            ? _t("m_593bc0c4")
            : _t("m_fcf3f784")
          : t.mode === "admin"
            ? _t("m_09a1cf5c")
            : _t("m_243ee0b7")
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
                  ? _t("m_827161a6")
                  : _t("m_e086f6ee"),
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
            await act(() => request(endpoint, body, "PUT"), _t("m_4bae4a0e"))
          )
            close();
        }}
      >
        <h3>{t.display_name || t.verified_email || _t("m_0d649e75")}</h3>
        {t.mode === "plan" &&
          (t.pro ? (
            <p>{_t("m_e9390b6f")}</p>
          ) : (
            <label>{_t("m_4050d33e")}<input
                type="date"
                value={until}
                min={new Date().toLocaleDateString("sv")}
                onChange={(e) => setUntil(e.target.value)}
              />
              <small>{_t("m_8877738d")}</small>
            </label>
          ))}
        {t.mode === "admin" && (
          <>
            <label>{_t("m_8f9890e6")}<select
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  if (e.target.value === "Moderator")
                    setPermissions(["ModerationReview"]);
                }}
              >
                <option value="Admin">{_t("m_dcffa3b4")}</option>
                <option value="Moderator">{_t("m_0c36d021")}</option>
              </select>
            </label>
            <label className="community-check">
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
              />{_t("m_836b273b")}</label>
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
                    {_ui(label)}
                  </label>
                ))}
            </div>
          </>
        )}
        {t.mode === "account" && (
          <>
            <label>{_t("m_2727fa6a")}<select
                value={action}
                onChange={(e) => setAction(e.target.value)}
              >
                {[
                  ["Warning", _t("m_40a58775")],
                  ["Inactive", _t("m_d44c9be4")],
                  ["Suspended", _t("m_8210f4c6")],
                  ["Banned", _t("m_03118c2a")],
                  ["Active", _t("m_55ea9b87")],
                  [
                    "CommunityRestrict",
                    _t("m_6bfd8eb0"),
                  ],
                  ["CommunityRestore", _t("m_0debd58c")],
                ].map(([v, label]) => (
                  <option key={v} value={v}>
                    {_ui(label)}
                  </option>
                ))}
              </select>
            </label>
            {["Suspended", "CommunityRestrict"].includes(action) && (
              <label>{_t("m_ab55ebb9")}<input
                  type="datetime-local"
                  value={until}
                  onChange={(e) => setUntil(e.target.value)}
                />
              </label>
            )}
          </>
        )}
        {t.mode === "account" && action === "Inactive" && (
          <p>{_t("m_108bd49c")}</p>
        )}
        <label>{_t("m_0bfd00e9")}<textarea
            required
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <button disabled={busy || !reason.trim()} className="primary">{_t("m_80a231d5")}</button>
      </form>
    </Modal>
  );
}
function AppealIdentity({ appeal: a, compact = false }) {
  useHCTranslation(["common","accessmanagement"]);

  const deleted = a.account_status === "Deleted";
  const status = accountLabels[a.account_status] || a.account_status;
  const date = (value) =>
    value ? new Date(value).toLocaleString(getCulture()) : _t("m_776dc0d9");
  const email =
    a.identity_visible === false
      ? _t("m_5269885e")
      : a.verified_email ||
        (deleted
          ? _t("m_fac2c21a")
          : _t("m_01ce03ef"));
  return (
    <section className="appeal-identity">
      <h3>{a.display_name || _t("m_0d649e75")}</h3>
      <p>
        {a.username
          ? "@" + a.username
          : deleted
            ? _t("m_160164f2")
            : _t("m_ca48f39f")}
      </p>
      <p>{email}</p>
      {!compact && (
        <dl>
          <dt>{_t("m_9abd8a63")}</dt>
          <dd>{a.profile_name || "Bulunmuyor"}</dd>
          <dt>{_t("m_172dacee")}</dt>
          <dd>{status}</dd>
          <dt>{_t("m_4f28ea6a")}</dt>
          <dd>{a.public_id}</dd>
          <dt>{_t("m_e83017ba")}</dt>
          <dd>{date(a.account_created_at)}</dd>
          <dt>{_t("m_79727742")}</dt>
          <dd>{date(a.created_at)}</dd>
          <dt>{_t("m_004eed00")}</dt>
          <dd>{a.status_reason || a.community_reason || _t("m_776dc0d9")}</dd>
          {(a.restricted_until || a.community_until) && (
            <>
              <dt>{_t("m_57050588")}</dt>
              <dd>{date(a.restricted_until || a.community_until)}</dd>
            </>
          )}
        </dl>
      )}
    </section>
  );
}
function Appeals() {
  useHCTranslation(["common","accessmanagement"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [review, setReview] = useState(null);
  const [resolution, setResolution] = useState("");
  const state = useResource("/access/appeals?page=" + page, revision);
  return (
    <section className="panel">
      <h2>{_t("m_17325559")}</h2>
      <Resource state={state}>
        {(rows) => (
          <>
            {rows.map((a) => (
              <article key={a.id}>
                <AppealIdentity appeal={a} compact />
                <p>{a.message}</p>
                {a.status === "Resolved" && !a.decision && (
                  <p>{_t("m_6ef169db")}</p>
                )}
                <button
                  onClick={() => {
                    setReview(a);
                    setResolution("");
                  }}
                >{_t("m_a6d3b909")}</button>
              </article>
            ))}
            {rows.length === 0 && <p>{_t("m_6d42b850")}</p>}
            <div className="actions">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>{_t("m_2037d289")}</button>
              <button
                disabled={rows.length < 24}
                onClick={() => setPage(page + 1)}
              >{_t("m_c2bc7132")}</button>
            </div>
          </>
        )}
      </Resource>
      {review && (
        <Modal title={_t("m_bcbcf8dc")} close={() => setReview(null)}>
          <AppealIdentity appeal={review} />
          <h3>{_t("m_92938726")}</h3>
          <p className="community-text">{review.message}</p>
          <div className="community-form">
            {review.status === "Resolved" && !review.decision && (
              <p>{_t("m_7e3e75d7")}</p>
            )}
            <label>{_t("m_3ed27d84")}<textarea
                required
                value={resolution}
                maxLength={1000}
                onChange={(e) => setResolution(e.target.value)}
              />
            </label>
            <p>{_t("m_f9a2ae17")}</p>
            {review.account_status === "Deleted" && (
              <p>{_t("m_278affd9")}</p>
            )}
            <div className="actions">
              {[
                ["Approved", _t("m_1df10218")],
                ["Rejected", _t("m_03619c19")],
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
                          ? _t("m_0dc0cdd3")
                          : _t("m_cb15ae8d"),
                      )
                    )
                      setReview(null);
                  }}
                >
                  {_ui(label)}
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
  useHCTranslation(["common","accessmanagement"]);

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
          }, _t("m_37d0a5c7"));
          if (ok) setMessage("");
        }}
      >
        <h2>{_t("m_68215bb6")}</h2>
        {reason && (
          <p id="appeal-unavailable" role="status">
            {reason}
          </p>
        )}
        <label>{_t("m_c12f6978")}<textarea
            required
            maxLength={2000}
            value={message}
            disabled={!allowed || busy}
            aria-describedby={reason ? "appeal-unavailable" : "appeal-help"}
            placeholder={_t("m_c0bf6fc5")}
            onChange={(e) => {
              setMessage(e.target.value);
              setError("");
            }}
          />
        </label>
        {!reason && (
          <small id="appeal-help">{_t("m_b6934bbe")}</small>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          className="primary"
          disabled={busy || !allowed || !message.trim()}
        >
          {busy
            ? _t("m_c4320737")
            : pending
              ? _t("m_ae0f6d3a")
              : _t("m_a4d9294f")}
        </button>
      </form>
      {data.appeals?.map((a) => (
        <article className="panel" key={a.id}>
          <strong>
            {a.status === "Pending"
              ? _t("m_c5c3670f")
              : a.decision === "Approved"
                ? _t("m_6567e124")
                : a.decision === "Rejected"
                  ? "Reddedildi"
                  : _t("m_43b64e81")}
          </strong>
          <p>{a.message}</p>
          {a.resolution && <p>{_t("m_c1dfa268", {p0: a.resolution})}</p>}
        </article>
      ))}
    </>
  );
}
function AccountStatusRefresh() {
  useHCTranslation(["common","accessmanagement"]);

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
        {checking ? _t("m_9ccdad75") : _t("m_b593038b")}
      </button>
      <p className="muted">{_t("m_3fa39716")}</p>
    </div>
  );
}
export function RestrictedAccount() {
  useHCTranslation(["common","accessmanagement"]);

  const { revision, loadSession, session } = useApp();
  const state = useResource("/access/status", revision);
  return (
    <main className="public-garage">
      <h1>{_t("m_172dacee")}</h1>
      {session.publicId && (
        <p>{_t("m_ed68dbf0")}<code>{session.publicId}</code>
        </p>
      )}
      <Resource state={state}>
        {(d) => (
          <>
            <p>
              {{
                Suspended: _t("m_260a213a"),
                Banned: _t("m_b2ea131e"),
                Inactive: _t("m_aa1d1946"),
                Deleted: _t("m_7312bd19"),
                Active: _t("m_389ee1f0"),
              }[d.account.account_status] || d.account.account_status}
            </p>
            <p>{d.account.status_reason}</p>
            {d.account.account_status === "Deleted" && (
              <p>{_t("m_a0662236")}</p>
            )}
            {d.account.restricted_until && (
              <p>{_t("m_fec3b962")}{" "}
                {new Date(d.account.restricted_until).toLocaleString(getCulture())}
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
        >{_t("m_432b2bf4")}</button>
      </div>
      {state.data && state.data.account.account_status !== "Deleted" && (
        <DeleteAccount />
      )}
    </main>
  );
}
export function AccountStanding() {
  useHCTranslation(["common","accessmanagement"]);

  const { revision } = useApp();
  const state = useResource("/access/status", revision);
  if (
    !state.data?.account?.community_restricted &&
    !state.data?.warnings?.length
  )
    return null;
  return (
    <section className="panel">
      <h2>{_t("m_49c45efb")}</h2>
      {state.data.warnings?.map((w, i) => (
        <p key={i}>{_t("m_cc489aa5", {p0: w.reason})}</p>
      ))}
      {state.data.account.community_restricted && (
        <>
          <p>{_t("m_5d44b996", {p0: " ", p1: state.data.account.community_reason})}</p>
          {state.data.account.community_until && (
            <p>{_t("m_fec3b962")}{" "}
              {new Date(state.data.account.community_until).toLocaleString(
                getCulture(),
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
  useHCTranslation(["common","accessmanagement"]);

  const s = useResource("/access/founder");
  return (
    <Resource state={s}>
      {(d) => (
        <section className="panel founder-status">
          <strong>
            {d.pinned && d.identity?.current_identity && d.identity?.verified
              ? _t("m_c255fc75")
              : _t("m_597e585b")}
          </strong>
          {d.identity?.pinned_at && (
            <small>{_t("m_680cd4ed")}{" "}
              {new Date(d.identity.pinned_at).toLocaleString(getCulture())}
            </small>
          )}
        </section>
      )}
    </Resource>
  );
}
