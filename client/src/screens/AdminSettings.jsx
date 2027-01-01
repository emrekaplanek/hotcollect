import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from "react";
import { useApp, useResource, Resource } from "../App";
import { refreshSite } from "../site";
import { AD_PLACES } from "../AdSlot";
import AdminBack from "./AdminBack";
import SettingsForm from "./SettingsForm";
import { AdStats } from "./AdminPlans";
import "../community.css";

export const Page = ({ title, text, children }) => (
  <>
    <AdminBack />
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
    </div>
    <div className="stack">{children}</div>
  </>
);
const number = (min, max, note) => ({
  type: "number",
  min,
  max,
  required: true,
  note,
});

export function AdminAds() {
  useHCTranslation(["common","adminsettings"]);

  const { revision, loadSession } = useApp();
  const state = useResource("/admin/ads", revision);
  return (
    <Page
      title={_t("m_fe2ad19c")}
      text={_t("m_78770de5")}
    >
      <Resource state={state}>
        {(d) => (
          <>
            <p>
              <a className="button" href="#admin-diagnostics">{_t("m_7fd857c7")}</a>
            </p>
            <AdStats days={d.days} places={d.places} />
            <section className="panel">
              <h2>{_t("m_743e27b4")}</h2>
              <SettingsForm
                key={d.version}
                path="/admin/ads"
                stored={d}
                risks={adRisks}
                saved={() => {
                  refreshSite();
                  loadSession();
                }}
              >
                {(form) => <AdFields {...form} />}
              </SettingsForm>
            </section>
            <History kinds={["settings.ads"]} />
          </>
        )}
      </Resource>
    </Page>
  );
}
function adRisks(next, old) {
  const lines = [];
  if (next.enabled && !next.testMode && (!old.enabled || old.testMode))
    lines.push(
      _t("m_d3270609"),
    );
  if (old.killSwitch && !next.killSwitch)
    lines.push(
      _t("m_25cd54cd"),
    );
  if (old.hideForAdmins && !next.hideForAdmins)
    lines.push(
      _t("m_7d43db55"),
    );
  if (old.hideForPro && !next.hideForPro)
    lines.push(
      _t("m_accd6aee"),
    );
  const approved = (a) =>
    (a.domains || []).filter((x) => x.approved).map((x) => x.host);
  const added = approved(next).filter((h) => !approved(old).includes(h));
  if (added.length)
    lines.push(
      _t("m_e0bfe8a6", {p0: added.join(", ")}),
    );
  return lines;
}

function AdFields({ field, toggle, choose, set, value }) {
  useHCTranslation(["common","adminsettings"]);

  const domains = value.domains || [];
  const change = (i, next) =>
    set(
      "domains",
      domains.map((d, k) => (k === i ? { ...d, ...next } : d)),
    );
  return (
    <>
      <fieldset>
        <legend>{_t("m_433def14")}</legend>
        {toggle(
          "enabled",
          _t("m_76ed6d40"),
          _t("m_afff21dd"),
        )}
        {toggle(
          "killSwitch",
          _t("m_fa29daa8"),
          _t("m_d19e165e"),
        )}
        {toggle(
          "testMode",
          _t("m_248b1940"),
          _t("m_f13de2c4"),
        )}
      </fieldset>
      <fieldset>
        <legend>{_t("m_b940d8d1")}</legend>
        {toggle(
          "hideForAdmins",
          _t("m_a2589fd1"),
          _t("m_42a4a7c5"),
        )}
        {toggle("hideForPro", _t("m_12e4d48f"))}
      </fieldset>
      <fieldset>
        <legend>{_t("m_2a70a7fb")}</legend>
        {Object.entries(AD_PLACES).map(([key, p]) => (
          <div className="ad-place" key={key}>
            {toggle(key, p.name, `${p.type} · ${p.note}`)}
            {value[key] && (
              <details>
                <summary>{_t("m_7f311f78")}</summary>
                <div className="settings-fields">
                  {field(
                    `places.${key}.slot`,
                    _t("m_4379942d"),
                    {
                      inputMode: "numeric",
                      note: _t("m_ade9bfd9"),
                    },
                  )}
                  {field(
                    `places.${key}.minItems`,
                    _t("m_bff2d81e"),
                    {
                      type: "number",
                      min: 0,
                      max: 100,
                      note: _t("m_82e1eb98"),
                    },
                  )}
                  {choose(`places.${key}.device`, "Cihaz", [
                    ["all", "Hepsi"],
                    ["desktop", _t("m_d637c9c5")],
                    ["mobile", _t("m_98f134ab")],
                  ])}
                </div>
                <small>{_t("m_8fd51c61", {p0: key, p1: p.page})}</small>
              </details>
            )}
          </div>
        ))}
        <small>{_t("m_870c810d")}</small>
      </fieldset>
      <fieldset>
        <legend>{_t("m_ad6bed75")}</legend>
        {toggle("web.enabled", _t("m_40aa1266"))}
        {toggle("web.manualAds", _t("m_b9c55eb7"))}
        {toggle(
          "web.autoAds",
          _t("m_24ab7e30"),
          _t("m_9b2952ef"),
          { disabled: true },
        )}
        <div className="settings-fields">
          {field("web.clientId", _t("m_c10385e1"), {
            placeholder: "ca-pub-…",
          })}
          {field("web.slot", _t("m_bdadba6c"), {
            inputMode: "numeric",
          })}
        </div>
        {toggle(
          "web.consentReady",
          _t("m_a9cb3c42"),
          _t("m_4ecb5cd5"),
        )}
      </fieldset>
      <fieldset>
        <legend>{_t("m_415f1358")}</legend>
        {domains.length === 0 && (
          <p>{_t("m_1c12aa44")}</p>
        )}
        {domains.map((d, i) => (
          <div className="ad-domain" key={i}>
            <label>{_t("m_a235df2b")}<input
                value={d.host}
                placeholder={_t("m_be2c390d")}
                spellCheck={false}
                autoComplete="off"
                required
                onChange={(e) =>
                  change(i, { host: e.target.value, approved: false })
                }
              />
            </label>
            <label className="switch">
              <input
                type="checkbox"
                role="switch"
                checked={d.approved}
                onChange={(e) => change(i, { approved: e.target.checked })}
              />
              <span>{_t("m_8b8f58fa")}<small>{_t("m_cc2ce893")}</small>
              </span>
            </label>
            <button
              type="button"
              onClick={() =>
                set(
                  "domains",
                  domains.filter((_, k) => k !== i),
                )
              }
            >{_t("m_2a243d1e")}</button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            set("domains", [...domains, { host: "", approved: false }])
          }
        >{_t("m_51ae223a")}</button>
        <small>{_t("m_e76a0a9f")}</small>
      </fieldset>
      {[
        ["android", _t("m_8782b2a0"), _t("m_9d56abbc")],
        ["ios", _t("m_ff4b1db4"), _t("m_56b8f375")],
      ].map(([key, label, store]) => (
        <fieldset key={key}>
          <legend>{_ui(label)}</legend>
          {toggle(key + ".enabled", _t("m_4c79d068"))}
          <div className="settings-fields">
            {field(key + ".appId", _t("m_8300e2fa"), {
              placeholder: "ca-app-pub-…~…",
              note: _t("m_73ac43f7"),
            })}
            {field(key + ".banner", _t("m_89675cdf"), {
              placeholder: "ca-app-pub-…/…",
            })}
            {field(key + ".interstitial", _t("m_33a9c94e"), {
              placeholder: "ca-app-pub-…/…",
            })}
            {field(key + ".native", _t("m_203bbe3d"), {
              placeholder: "ca-app-pub-…/…",
              note: _t("m_60240131"),
            })}
            {field(key + ".rewarded", _t("m_8d70a864"), {
              placeholder: "ca-app-pub-…/…",
              note: _t("m_22281b36"),
            })}
          </div>
          {toggle(
            key + ".storeReady",
            _t("m_0f2a19fa", {p0: store}),
            _t("m_2eacbd03"),
          )}
        </fieldset>
      ))}
      <fieldset>
        <legend>{_t("m_18751a5c")}</legend>
        <div className="settings-fields">
          {field(
            "everyScans",
            _t("m_8e304505"),
            number(0, 100, _t("m_fe1adc7f")),
          )}
          {field(
            "minMinutes",
            _t("m_5e596961"),
            number(1, 1440),
          )}
          {field("perDay", _t("m_091a6f96"), number(0, 50))}
        </div>
      </fieldset>
    </>
  );
}

export function AdminAnalytics() {
  useHCTranslation(["common","adminsettings"]);

  const { revision } = useApp();
  const analytics = useResource("/admin/analytics", revision);
  const firebase = useResource("/admin/firebase", revision);
  return (
    <Page
      title={_t("m_da816351")}
      text={_t("m_b7eedefa")}
    >
      <section className="panel">
        <h2>{_t("m_4ebfc31a")}</h2>
        <Resource state={analytics}>
          {(d) => (
            <SettingsForm
              key={d.version}
              path="/admin/analytics"
              stored={d}
              saved={refreshSite}
            >
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", _t("m_73303605"))}
                  {toggle(
                    "events",
                    _t("m_88ccc56e"),
                    _t("m_3652f567"),
                  )}
                  {toggle(
                    "debug",
                    _t("m_c3e0326b"),
                    _t("m_ee9acaac"),
                  )}
                  <div className="settings-fields">
                    {field(
                      "measurementId",
                      _t("m_5594d499"),
                      {
                        placeholder: "G-…",
                        note: _t("m_57cbc3af"),
                      },
                    )}
                    {field(
                      "temporaryMeasurementId",
                      _t("m_d2b0ea66"),
                      {
                        placeholder: "G-…",
                      },
                    )}
                    {field(
                      "testMeasurementId",
                      _t("m_c42abc54"),
                      {
                        placeholder: "G-…",
                        note: _t("m_64044001"),
                      },
                    )}
                  </div>
                  <small>{_t("m_d43551d3")}</small>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
      <section className="panel">
        <h2>Firebase</h2>
        <p>{_t("m_6693234c")}</p>
        <Resource state={firebase}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/firebase" stored={d}>
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", _t("m_80cf2ac8"))}
                  {[
                    ["android", "Android"],
                    ["ios", "iPhone"],
                    ["web", "Web"],
                  ].map(([key, label]) => (
                    <fieldset key={key}>
                      <legend>{_ui(label)}</legend>
                      {toggle(key + ".enabled", _t("m_4c79d068"))}
                      <div className="settings-fields">
                        {[
                          ["projectId", _t("m_90ba53b1")],
                          ["appId", _t("m_8300e2fa")],
                          ["apiKey", _t("m_75fee24b")],
                          ["senderId", _t("m_05ab32fc")],
                          ["authDomain", _t("m_8e0ea6c3")],
                          ["storageBucket", _t("m_9c3e7917")],
                          ["measurementId", _t("m_b073b983")],
                        ].map(([name, text]) => field(`${key}.${name}`, text))}
                      </div>
                    </fieldset>
                  ))}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
      <History kinds={["settings.analytics", "settings.firebase"]} />
    </Page>
  );
}

export function AdminSite() {
  useHCTranslation(["common","adminsettings"]);

  const { revision } = useApp();
  const state = useResource("/admin/site", revision);
  return (
    <Page
      title={_t("m_bad1ced3")}
      text={_t("m_ff8f8d44")}
    >
      <section className="panel">
        <Resource state={state}>
          {(d) => (
            <SettingsForm
              key={d.version}
              path="/admin/site"
              stored={d}
              saved={refreshSite}
              risks={(next, old) =>
                [
                  next.legalReviewed && !old.legalReviewed
                    ? _t("m_f5426223")
                    : null,
                  next.consentVersion !== old.consentVersion
                    ? _t("m_8ac1e431")
                    : null,
                  next.domain !== old.domain
                    ? _t("m_4c563626")
                    : null,
                ].filter(Boolean)
              }
            >
              {({ field, toggle }) => (
                <>
                  <div className="settings-fields">
                    {field("brand", _t("m_545d661f"), {
                      required: true,
                      maxLength: 80,
                    })}
                    {field("domain", _t("m_f2fbf9e0"), {
                      placeholder: "ornek.com",
                      note: _t("m_58b049f9"),
                    })}
                    {field("company", _t("m_7bf2213d"), { maxLength: 200 })}
                    {field("email", _t("m_4fea323d"), { type: "email" })}
                    {field("address", "Adres", { maxLength: 500 })}
                    {field(
                      "consentVersion",
                      _t("m_34bb0d20"),
                      number(
                        1,
                        10000,
                        _t("m_6f5d7f4b"),
                      ),
                    )}
                  </div>
                  {toggle(
                    "legalReviewed",
                    _t("m_0e621608"),
                    _t("m_bd9f4ccd"),
                  )}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
      <History kinds={["settings.site"]} />
    </Page>
  );
}

export function AdminScanRules() {
  useHCTranslation(["common","adminsettings"]);

  const { revision } = useApp();
  const state = useResource("/admin/scan-rules", revision);
  return (
    <Page
      title={_t("m_8580c6b7")}
      text={_t("m_c51b9176")}
    >
      <section className="panel">
        <Resource state={state}>
          {(d) => (
            <SettingsForm
              key={d.version}
              path="/admin/scan-rules"
              stored={d}
              risks={(next, old) =>
                [
                  next.baseLimit !== old.baseLimit
                    ? _t("m_4d828ba9", {p0: old.baseLimit, p1: next.baseLimit})
                    : null,
                  next.pointsPerScan !== old.pointsPerScan
                    ? next.pointsPerScan
                      ? _t("m_d69f93f1", {p0: next.pointsPerScan})
                      : _t("m_0438d573")
                    : null,
                ].filter(Boolean)
              }
            >
              {({ field }) => (
                <>
                  <div className="settings-fields">
                    {field(
                      "baseLimit",
                      _t("m_ef79aedc"),
                      number(
                        0,
                        1000,
                        _t("m_f3e83f52"),
                      ),
                    )}
                    {field("pointsPerScan", _t("m_c27eae62"), {
                      type: "number",
                      min: 1,
                      max: 100000,
                      optional: true,
                      placeholder: "Belirlenmedi",
                      note: _t("m_5495a33c"),
                    })}
                  </div>
                  <small>{_t("m_7a7b2b6a")}</small>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
    </Page>
  );
}

const places = {
  ads: "Reklamlar",
  analytics: "Analytics",
  firebase: "Firebase",
  site: "Marka ve hukuki bilgiler",
  seo: "Google ve açık sayfalar",
};
export function AdminDiagnostics() {
  useHCTranslation(["common","adminsettings"]);

  const { revision } = useApp();
  const state = useResource("/admin/diagnostics", revision);
  return (
    <Page
      title={_t("m_d65075ad")}
      text={_t("m_5bffc15e")}
    >
      <Resource state={state}>
        {(d) => (
          <>
            <section className="panel">
              <dl className="member-stats">
                <div>
                  <dt>{_t("m_cba9fbea")}</dt>
                  <dd>{d.stageName}</dd>
                </div>
                <div>
                  <dt>{_t("m_13857536")}</dt>
                  <dd>{d.host}</dd>
                </div>
                <div>
                  <dt>{_t("m_c7f9fd2c")}</dt>
                  <dd>{d.temporaryHost ? _t("m_83e976b5") : _t("m_02ef75b4")}</dd>
                </div>
              </dl>
              {d.stage === "unknown" && (
                <p className="warning">{_t("m_32b9da44")}</p>
              )}
            </section>
            <section className="panel">
              <h2>{_t("m_27c7e486")}</h2>
              <ul className="diagnostics">
                {d.rows.map((r) => (
                  <li key={r.key}>
                    <div>
                      <strong>{_ui(r.label)}</strong>
                      <span>{r.state}</span>
                    </div>
                    <div>
                      <span
                        className={"plan-badge" + (r.configured ? " pro" : "")}
                      >
                        {r.configured ? _t("m_63e089f4") : _t("m_bd472be2")}
                      </span>{" "}
                      <span className={"plan-badge" + (r.active ? " pro" : "")}>
                        {r.active ? "Etkin" : _t("m_4e3b1aa3")}
                      </span>
                    </div>
                    {r.reasons.length > 0 && (
                      <ul>
                        {r.reasons.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel">
              <h2>{_t("m_e74d1c8a")}</h2>
              {d.versions.length ? (
                <ul>
                  {d.versions.map((v) => (
                    <li key={v.key}>
                      {places[v.key]}{_t("m_d6925859")}{" "}{v.version} ·{" "}
                      {new Date(v.updated_at).toLocaleString(getCulture())}
                      {v.updated_by && ` · ${v.updated_by}`}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>{_t("m_c3064415")}</p>
              )}
            </section>
          </>
        )}
      </Resource>
      <History />
    </Page>
  );
}

export function History({ kinds }) {
  useHCTranslation(["common","adminsettings"]);

  const { revision } = useApp();
  const state = useResource("/admin/settings-history", revision);
  return (
    <section className="panel">
      <h2>{_t("m_d5f6ffba")}</h2>
      <Resource state={state}>
        {(rows) => {
          const shown = (Array.isArray(rows) ? rows : []).filter(
            (r) => !kinds || kinds.includes(r.action),
          );
          return shown.length ? (
            <ul className="settings-history">
              {shown.slice(0, 20).map((r) => (
                <li key={r.id}>
                  <strong>{places[r.action.replace("settings.", "")]}</strong>{" "}
                  {r.reason}
                  <small>
                    {r.actor_name || _t("m_36211850")} ·{" "}
                    {new Date(r.created_at).toLocaleString(getCulture())}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p>{_t("m_b6137933")}</p>
          );
        }}
      </Resource>
    </section>
  );
}
