import React, { useState } from "react";
import { Copy, ExternalLink, KeyRound } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import { getCulture, t, ui } from "../locale.js";
import { useLocale } from "../i18n";
import { AD_PLACES } from "../AdSlot";
import { Page } from "./AdminSettings";
import "./admin-services.css";

// The address each button opens, and our own screen that holds the matching settings.
const SERVICES = {
  adsense: ["AdSense", "https://adsense.google.com/", "admin-ads"],
  admob: ["AdMob", "https://apps.admob.com/", "admin-ads"],
  analytics: [
    "Google Analytics (GA4)",
    "https://analytics.google.com/",
    "admin-analytics",
  ],
  firebase: [
    "Firebase",
    "https://console.firebase.google.com/",
    "admin-analytics",
  ],
};
const OTHERS = {
  searchConsole: [
    "Google Search Console",
    "https://search.google.com/search-console",
  ],
  cloud: [
    "Google Cloud Console",
    "https://console.cloud.google.com/apis/credentials",
  ],
  aiStudio: ["Google AI Studio", "https://aistudio.google.com/apikey"],
  play: ["Google Play Console", "https://play.google.com/console"],
  appStore: ["App Store Connect", "https://appstoreconnect.apple.com/"],
  iyzico: ["iyzico", "https://merchant.iyzipay.com/"],
};
const ALL = { ...SERVICES, ...OTHERS };
// "Where was that again?": each everyday job and the one place it is done.
const TASKS = [
  ["webAds", "adsense"],
  ["siteApproval", "adsense"],
  ["adsTxt", "adsense"],
  ["webIncome", "adsense"],
  ["webConsent", "adsense"],
  ["appAds", "admob"],
  ["appIncome", "admob"],
  ["appConsent", "admob"],
  ["appAdsTxt", "admob"],
  ["visitors", "analytics"],
  ["live", "analytics"],
  ["sources", "analytics"],
  ["events", "analytics"],
  ["crashes", "firebase"],
  ["push", "firebase"],
  ["appFiles", "firebase"],
  ["searchRank", "searchConsole"],
  ["googleLogin", "cloud"],
  ["geminiKey", "aiStudio"],
  ["storeAndroid", "play"],
  ["storeIos", "appStore"],
  ["webPayment", "iyzico"],
];
const GROUP_NAMES = {
  adsense: "AdSense",
  admob: "AdMob",
  analytics: "Google Analytics (GA4)",
  firebase: "Firebase",
  searchConsole: "Google Search Console",
  gemini: "Gemini",
};
const SCREENS = {
  adsense: "admin-ads",
  admob: "admin-ads",
  analytics: "admin-analytics",
  firebase: "admin-analytics",
  searchConsole: "admin-seo",
  site: "admin-site",
  payments: "admin-plans",
};
const PLATFORMS = {
  android: "Android",
  ios: "iPhone",
  web: "Web",
  iyzico: "iyzico",
  apple: "App Store",
  google: "Google Play",
};
// Used by other steps, so the running server cannot see whether they are filled in.
const ELSEWHERE = {
  deploy: [
    "ConnectionStrings__Migrations",
    "HC_DATABASE_OWNER_PASSWORD",
    "HC_DATABASE_APP_PASSWORD",
    "HC_DOMAIN",
  ],
  mobile: [
    "HOTCOLLECT_ADMOB_IOS",
    "HOTCOLLECT_ADMOB_ANDROID",
    "HOTCOLLECT_IOS_BUNDLE",
    "HOTCOLLECT_ANDROID_PACKAGE",
    "HOTCOLLECT_LINK_HOST",
    "HOTCOLLECT_APPLE_SIGN_IN",
    "EXPO_PUBLIC_API_URL",
    "EAS_PROJECT_ID",
    "APP_ENV",
  ],
  github: ["EXPO_TOKEN", "HC_KEY", "HC_KNOWN_HOST"],
};

const lower = (text) => text.toLocaleLowerCase(getCulture());
const lines = (key) => t(key).split("\n");
const groupName = (group) => GROUP_NAMES[group] || t("services.group." + group);
function rowName({ group, name }) {
  const parts = name.split(".");
  const field = t("services.field." + parts.at(-1));
  if (name.includes("__") || !name.match(/^[a-z]/)) return null;
  if (parts[0] === "places")
    return `${t("services.field.slot")} · ${ui(AD_PLACES[parts[1]]?.name || parts[1])}`;
  if (group === "adsense" || parts.length === 1) return field;
  return `${PLATFORMS[parts[0]]} · ${field}`;
}

function Open({ id, primary }) {
  const [name, url] = ALL[id];
  return (
    <a
      className={"button" + (primary ? " primary" : "")}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      {name}
      <ExternalLink size={16} aria-hidden="true" />
      <span className="sr-only">{t("services.newTab")}</span>
    </a>
  );
}

export default function AdminServices() {
  useLocale(["common", "adminservices"]);
  const [keys, setKeys] = useState(false);
  return (
    <Page title={t("services.title")} text={t("services.intro")}>
      <Finder />
      {Object.keys(SERVICES).map((id) => (
        <section className="panel service" key={id}>
          <div className="service-open">
            <h2>{SERVICES[id][0]}</h2>
            <Open id={id} primary />
            <a href={"#" + SERVICES[id][2]}>{t("services.ourSettings")}</a>
          </div>
          <div className="service-text">
            <p className="service-role">{t(`services.${id}.role`)}</p>
            <dl>
              {["manage", "learn", "keys"].map((part) => (
                <div key={part}>
                  <dt>{t("services.part." + part)}</dt>
                  <dd>
                    <ul>
                      {lines(`services.${id}.${part}`).map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
            <p className="service-note">{t(`services.${id}.note`)}</p>
          </div>
        </section>
      ))}
      <section className="panel">
        <h2>{t("services.others")}</h2>
        <ul className="service-list">
          {Object.keys(OTHERS).map((id) => (
            <li key={id}>
              <Open id={id} />
              <span>{t(`services.${id}.role`)}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className="panel">
        <h2>{t("services.keysTitle")}</h2>
        <p>{t("services.keysIntro")}</p>
        <button
          type="button"
          className="primary"
          aria-expanded={keys}
          onClick={() => setKeys(!keys)}
        >
          <KeyRound size={18} aria-hidden="true" />
          {keys ? t("services.hideKeys") : t("services.showKeys")}
        </button>
      </section>
      {keys && <Keys />}
    </Page>
  );
}

function Finder() {
  const [q, setQ] = useState("");
  const term = lower(q.trim());
  const found = TASKS.filter(([task, id]) =>
    lower(t("services.task." + task) + " " + ALL[id][0]).includes(term),
  );
  return (
    <section className="panel">
      <h2>{t("services.finder")}</h2>
      <label>
        {t("services.finderLabel")}
        <input
          type="search"
          value={q}
          placeholder={t("services.finderHint")}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {!term ? (
        <details className="tasks-all">
          <summary>{t("services.allTasks")}</summary>
          <Tasks rows={TASKS} />
        </details>
      ) : found.length ? (
        <Tasks rows={found} />
      ) : (
        <p role="status">{t("services.noTask")}</p>
      )}
    </section>
  );
}

const Tasks = ({ rows }) => (
  <ul className="service-list tasks">
    {rows.map(([task, id]) => (
      <li key={task}>
        <span>{t("services.task." + task)}</span>
        <Open id={id} />
      </li>
    ))}
  </ul>
);

function Keys() {
  const { revision } = useApp();
  const state = useResource("/admin/keys", revision);
  const [q, setQ] = useState("");
  const term = lower(q.trim());
  const match = (r) =>
    lower([groupName(r.group), r.name, rowName(r), r.value].join(" ")).includes(
      term,
    );
  return (
    <Resource state={state}>
      {(d) => (
        <>
          <section className="panel">
            <p>{t("services.masked")}</p>
            <label>
              {t("services.keySearch")}
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
          </section>
          <KeyGroups
            title={t("services.fromPanel")}
            text={t("services.fromPanelText")}
            rows={d.panel.filter(match)}
          />
          <KeyGroups
            title={t("services.fromServer")}
            text={t("services.fromServerText")}
            rows={d.environment.filter(match)}
          />
          <section className="panel">
            <h2>{t("services.elsewhere")}</h2>
            <p>{t("services.elsewhereText")}</p>
            {Object.entries(ELSEWHERE).map(([place, names]) => (
              <div key={place}>
                <h3>{t("services.elsewhere." + place)}</h3>
                <ul className="key-names">
                  {names.map((n) => (
                    <li key={n}>
                      <code>{n}</code>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        </>
      )}
    </Resource>
  );
}

function KeyGroups({ title, text, rows }) {
  const groups = [...new Set(rows.map((r) => r.group))];
  return (
    <section className="panel">
      <h2>{title}</h2>
      <p>{text}</p>
      {!groups.length && <p role="status">{t("services.noKey")}</p>}
      {groups.map((group) => {
        const own = rows.filter((r) => r.group === group);
        return (
          <details className="key-group" key={group} open>
            <summary>
              {groupName(group)}{" "}
              <small>
                {t("services.count", {
                  set: own.filter((r) => r.set).length,
                  total: own.length,
                })}
              </small>
            </summary>
            {SCREENS[group] && (
              <p>
                <a href={"#" + SCREENS[group]}>{t("services.change")}</a>
              </p>
            )}
            <ul className="key-rows">
              {own.map((r) => (
                <KeyRow key={r.name} row={r} />
              ))}
            </ul>
          </details>
        );
      })}
    </section>
  );
}

function KeyRow({ row }) {
  const { act } = useApp();
  const label = rowName(row);
  const status = row.set
    ? t("services.set")
    : row.optional
      ? t("services.optional")
      : t("services.missing");
  return (
    <li>
      <div>
        {label ? <strong>{label}</strong> : <code>{row.name}</code>}
        <span
          className={
            "plan-badge" +
            (row.set ? " pro" : row.optional ? "" : " key-missing")
          }
        >
          {status}
        </span>
      </div>
      {row.set &&
        (row.secret ? (
          <span className="key-value">
            <span aria-hidden="true">••••••••{row.tail}</span>
            <small>
              {row.tail
                ? t("services.secretTail", { tail: row.tail })
                : t("services.secret")}
            </small>
          </span>
        ) : (
          <span className="key-value">
            <code>{row.value}</code>
            <button
              type="button"
              className="icon-button"
              aria-label={t("services.copy", { name: label || row.name })}
              onClick={() =>
                act(
                  () => navigator.clipboard.writeText(row.value),
                  t("services.copied"),
                )
              }
            >
              <Copy size={16} aria-hidden="true" />
            </button>
          </span>
        ))}
    </li>
  );
}
