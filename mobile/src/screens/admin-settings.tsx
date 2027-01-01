import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import React from "react";
import { View } from "react-native";
import { useAdRefresh } from "@/lib/ads";
import type { Row as Data } from "@/lib/api";
import { can, useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Badge, Button, Field, opts, Panel, Resource, Row, Screen, Select, T, Toggle } from "@/ui/kit";
import { AdStats, Denied, placements, Stats } from "./admin-plans";
import { Disclosure } from "./saved-filters";
import { SettingsForm, type Tools } from "./settings-form";

const notes: Record<string, string> = {
  home: "Ana sayfada akışın altında. Şimdilik yalnız webde.", catalog: "Katalog sonuçlarının altında.", feed: "Katalogda 12. araçtan sonra, daha fazla araç varsa.",
  detail: "Araç bilgilerinin altında.", collection: "Koleksiyon listesinin altında.", scan: "Tarama bittikten sonra; telefonda tam ekran reklam da buna bağlıdır.",
};
const DEVICES = opts([["all", "Hepsi"], ["desktop", "Yalnız geniş ekran"], ["mobile", "Yalnız telefon tarayıcısı"]]);

const approved = (a: Data): string[] => (a.domains ?? []).filter((d: Data) => d.approved).map((d: Data) => d.host);
export const adRisks = (next: Data, old: Data) => {
  const added = approved(next).filter((h) => !approved(old).includes(h));
  return [
    next.enabled && !next.testMode && (!old.enabled || old.testMode) && _t("m_d3270609"),
    old.killSwitch && !next.killSwitch && _t("m_25cd54cd"),
    old.hideForAdmins && !next.hideForAdmins && _t("m_7d43db55"),
    old.hideForPro && !next.hideForPro && _t("m_accd6aee"),
    added.length > 0 && _t("m_e0bfe8a6", {p0: added.join(", ")}),
  ];
};

function Domains({ set, value }: Tools) {
  useHCTranslation(["common","adminsettings"]);

  const domains: Data[] = value.domains ?? [];
  const change = (i: number, next: Data) => set("domains", domains.map((d, k) => (k === i ? { ...d, ...next } : d)));
  return (
    <>
      <T kind="h3">{_t("m_dd2088cd")}</T>
      {domains.length ? null : <T kind="muted">{_t("m_1c12aa44")}</T>}
      {domains.map((d, i) => (
        <View key={i} style={{ gap: 8 }}>
          <Field label={_t("m_4612b315", {p0: i + 1})} placeholder={_t("m_be2c390d")} keyboardType="url" autoCapitalize="none" autoCorrect={false} value={d.host} onChangeText={(host) => change(i, { host, approved: false })} />
          <Toggle label={_t("m_8b8f58fa")} hint={_t("m_cc2ce893")} value={!!d.approved} onChange={(on) => change(i, { approved: on })} />
          <Button compact title={_t("m_2a243d1e")} label={_t("m_67b98547", {p0: d.host || _ui("Boş")})} onPress={() => set("domains", domains.filter((_, k) => k !== i))} />
        </View>
      ))}
      <Button title={_t("m_51ae223a")} onPress={() => set("domains", [...domains, { host: "", approved: false }])} />
    </>
  );
}
function AdFields(tools: Tools) {
  useHCTranslation(["common","adminsettings"]);

  const { field, toggle, set, value } = tools;
  return (
    <>
      {toggle("enabled", _t("m_76ed6d40"), _t("m_afff21dd"))}
      {toggle("killSwitch", _t("m_fa29daa8"), _t("m_d19e165e"))}
      {toggle("testMode", _t("m_248b1940"), _t("m_f13de2c4"))}
      <T kind="h3">{_t("m_b940d8d1")}</T>
      {toggle("hideForAdmins", _t("m_a2589fd1"), _t("m_42a4a7c5"))}
      {toggle("hideForPro", _t("m_12e4d48f"))}
      <T kind="h3">{_t("m_2a70a7fb")}</T>
      {Object.entries(placements).map(([key, label]) => (
        <React.Fragment key={key}>
          {toggle(key, label, notes[key])}
          {value[key] ? (
            <Disclosure title={_t("m_f665bb92", {p0: _ui(label)})}>
              {field(`places.${key}.slot`, _t("m_ebd4938e", {p0: _ui(label)}), { hint: _t("m_ade9bfd9") })}
              {field(`places.${key}.minItems`, _t("m_d65761fc", {p0: _ui(label)}), { hint: _t("m_82e1eb98") })}
              <Select label={_t("m_0c7fce1a", {p0: _ui(label)})} options={DEVICES} value={value.places?.[key]?.device ?? "all"} onChange={(v) => set(`places.${key}.device`, v)} />
            </Disclosure>
          ) : null}
        </React.Fragment>
      ))}
      <T kind="small">{_t("m_be6dac94")}</T>
      <T kind="h3">{_t("m_ad6bed75")}</T>
      {toggle("web.enabled", _t("m_40aa1266"))}
      {toggle("web.manualAds", _t("m_b9c55eb7"))}
      {toggle("web.autoAds", _t("m_24ab7e30"), _t("m_9b2952ef"), true)}
      {field("web.clientId", _t("m_c10385e1"), { placeholder: "ca-pub-…" })}
      {field("web.slot", _t("m_bdadba6c"))}
      {toggle("web.consentReady", _t("m_a9cb3c42"), _t("m_4ecb5cd5"))}
      <Domains {...tools} />
      {[["android", _t("m_8782b2a0"), _t("m_9d56abbc")], ["ios", _t("m_ff4b1db4"), _t("m_56b8f375")]].map(([key, label, store]) => (
        <React.Fragment key={key}>
          <T kind="h3">{_ui(label)}</T>
          {toggle(key + ".enabled", _t("m_226ff3f3", {p0: _ui(label)}))}
          {field(key + ".appId", _t("m_8300e2fa"), { placeholder: "ca-app-pub-…~…", hint: _t("m_73ac43f7") })}
          {field(key + ".banner", _t("m_89675cdf"), { placeholder: "ca-app-pub-…/…" })}
          {field(key + ".interstitial", _t("m_33a9c94e"), { placeholder: "ca-app-pub-…/…" })}
          {field(key + ".native", _t("m_203bbe3d"), { placeholder: "ca-app-pub-…/…", hint: _t("m_60240131") })}
          {field(key + ".rewarded", _t("m_8d70a864"), { placeholder: "ca-app-pub-…/…", hint: _t("m_22281b36") })}
          {toggle(key + ".storeReady", _t("m_0f2a19fa", {p0: store}), _t("m_2eacbd03"))}
        </React.Fragment>
      ))}
      <T kind="h3">{_t("m_18751a5c")}</T>
      {field("everyScans", _t("m_8e304505"), { hint: _t("m_fe1adc7f") })}
      {field("minMinutes", _t("m_5e596961"))}
      {field("perDay", _t("m_091a6f96"))}
    </>
  );
}
export function AdsScreen() {
  useHCTranslation(["common","adminsettings"]);

  const { session, revision } = useApp();
  const router = useRouter();
  const allowed = !!session?.admin && can(session, "AdsManage");
  const state = useResource<Data>(allowed ? "/admin/ads" : null, revision);
  useAdRefresh(state.data?.version);
  if (!allowed) return <Denied title={_t("m_fe2ad19c")} />;
  return (
    <Screen title={_t("m_fe2ad19c")} subtitle={_t("m_d0bd5fb0")}>
      <Button title={_t("m_7fd857c7")} onPress={() => router.push("/admin/diagnostics")} />
      <Resource state={state}>
        {(d) => (
          <>
            <AdStats days={d.days} places={d.places} />
            <Panel>
              <T kind="h2">{_t("m_743e27b4")}</T>
              <SettingsForm key={d.version} path="/admin/ads" stored={d} risks={adRisks} numbers={["everyScans", "minMinutes", "perDay", ...Object.keys(d.value.places ?? {}).map((p) => `places.${p}.minItems`)]}>{(tools) => <AdFields {...tools} />}</SettingsForm>
            </Panel>
            <History kinds={["ads"]} />
          </>
        )}
      </Resource>
    </Screen>
  );
}

const firebaseFields = [["projectId", "Proje kimliği"], ["appId", "Uygulama kimliği"], ["apiKey", "API anahtarı (herkese açık)"], ["senderId", "Gönderen numarası"], ["authDomain", "Auth alan adı"], ["storageBucket", "Depolama alanı"], ["measurementId", "Ölçüm kimliği"]];
function useSetting(path: string, permission = "SettingsManage") {
  const { session, revision } = useApp();
  const allowed = !!session?.admin && can(session, permission);
  return { allowed, state: useResource<Data>(allowed ? path : null, revision) };
}
export function AnalyticsScreen() {
  useHCTranslation(["common","adminsettings"]);

  const { allowed, state } = useSetting("/admin/analytics");
  const { state: firebase } = useSetting("/admin/firebase");
  if (!allowed) return <Denied title={_t("m_da816351")} />;
  return (
    <Screen title={_t("m_da816351")} subtitle={_t("m_b7eedefa")}>
      <Panel>
        <T kind="h2">{_t("m_4ebfc31a")}</T>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/analytics" stored={d}>
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", _t("m_73303605"))}
                  {toggle("events", _t("m_88ccc56e"), _t("m_3652f567"))}
                  {toggle("debug", _t("m_c3e0326b"), _t("m_ee9acaac"))}
                  {field("measurementId", _t("m_5594d499"), { placeholder: "G-…", hint: _t("m_a3496527") })}
                  {field("temporaryMeasurementId", _t("m_d2b0ea66"), { placeholder: "G-…" })}
                  {field("testMeasurementId", _t("m_c42abc54"), { placeholder: "G-…", hint: _t("m_64044001") })}
                  <T kind="small">{_t("m_327af71a")}</T>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <Panel>
        <T kind="h2">Firebase</T>
        <T kind="muted">{_t("m_6693234c")}</T>
        <Resource state={firebase}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/firebase" stored={d}>
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", _t("m_80cf2ac8"))}
                  {[["android", "Android"], ["ios", "iPhone"], ["web", "Web"]].map(([key, label]) => (
                    <Disclosure key={key} title={_ui(label)}>
                      {toggle(key + ".enabled", _t("m_b27a6db0", {p0: _ui(label)}))}
                      {firebaseFields.map(([name, text]) => field(`${key}.${name}`, `${label}: ${_ui(text)}`))}
                    </Disclosure>
                  ))}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <History kinds={["analytics", "firebase"]} />
    </Screen>
  );
}
export function SiteScreen() {
  useHCTranslation(["common","adminsettings"]);

  const { allowed, state } = useSetting("/admin/site");
  if (!allowed) return <Denied title={_t("m_bad1ced3")} />;
  return (
    <Screen title={_t("m_bad1ced3")} subtitle={_t("m_ff8f8d44")}>
      <Panel>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/site" stored={d} numbers={["consentVersion"]} risks={(next, old) => [
              next.legalReviewed && !old.legalReviewed && _t("m_f5426223"),
              next.consentVersion !== old.consentVersion && _t("m_8ac1e431"),
              next.domain !== old.domain && _t("m_4c563626"),
            ]}>
              {({ field, toggle }) => (
                <>
                  {field("brand", _t("m_545d661f"))}
                  {field("domain", _t("m_f2fbf9e0"), { placeholder: "ornek.com", hint: _t("m_58b049f9") })}
                  {field("company", _t("m_7bf2213d"))}
                  {field("email", _t("m_4fea323d"))}
                  {field("address", "Adres")}
                  {field("consentVersion", _t("m_34bb0d20"), { hint: _t("m_6f5d7f4b") })}
                  {toggle("legalReviewed", _t("m_0e621608"), _t("m_bd9f4ccd"))}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <History kinds={["site"]} />
    </Screen>
  );
}
export const seoRisks = (next: Data, old: Data) => [
  next.indexing && !old.indexing && _t("m_2d90d4ae"),
  next.vehicles && !old.vehicles && _t("m_a725705e"),
  next.memberPhotos && !old.memberPhotos && _t("m_5480288f"),
  !next.pages && old.pages && _t("m_2d2b36da"),
];
export function SeoScreen() {
  useHCTranslation(["common","adminsettings"]);

  const { allowed, state } = useSetting("/admin/seo");
  const { state: report } = useSetting("/admin/seo/report");
  if (!allowed) return <Denied title={_t("m_4a154386")} />;
  return (
    <Screen title={_t("m_4a154386")} subtitle={_t("m_006401e3")}>
      <Panel>
        <Resource state={report}>
          {(d) => (
            <>
              <T kind="h2">{d.open ? _t("m_908fac8e") : _t("m_15fd1022")}</T>
              {d.reasons.map((x: string) => <T key={x} kind="small">• {x}</T>)}
              <Stats items={[[_t("m_8babf632"), d.counts.cars], [_t("m_53ef680f"), d.counts.variants], [_t("m_b20d1f2a"), d.sitemap]]} />
            </>
          )}
        </Resource>
      </Panel>
      <Panel>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/seo" stored={d} risks={seoRisks}>
              {({ field, toggle }) => (
                <>
                  {toggle("pages", _t("m_ae6b574b"), _t("m_c230a70f"))}
                  {toggle("indexing", _t("m_ce346018"), _t("m_dbdd8e63"))}
                  {toggle("vehicles", _t("m_f4ec74b2"), _t("m_5e7eab6b"))}
                  {toggle("memberPhotos", _t("m_b6999007"), _t("m_4b06706d"))}
                  {toggle("widgets", _t("m_6f041c43"))}
                  {field("verification", _t("m_8d6cce9b"), { hint: _t("m_f52a8a74") })}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <History kinds={["seo"]} />
    </Screen>
  );
}
export function ScanRulesScreen() {
  useHCTranslation(["common","adminsettings"]);

  const { allowed, state } = useSetting("/admin/scan-rules", "CreditsManage");
  if (!allowed) return <Denied title={_t("m_8580c6b7")} />;
  return (
    <Screen title={_t("m_8580c6b7")} subtitle={_t("m_c51b9176")}>
      <Panel>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/scan-rules" stored={d} numbers={["baseLimit"]} optional={["pointsPerScan"]} risks={(next, old) => [
              next.baseLimit !== old.baseLimit && _t("m_4d828ba9", {p0: old.baseLimit, p1: next.baseLimit}),
              next.pointsPerScan !== old.pointsPerScan && (next.pointsPerScan ? _t("m_d69f93f1", {p0: next.pointsPerScan}) : _t("m_0438d573")),
            ]}>
              {({ field }) => (
                <>
                  {field("baseLimit", _t("m_ef79aedc"), { hint: _t("m_f3e83f52") })}
                  {field("pointsPerScan", _t("m_c27eae62"), { placeholder: "Belirlenmedi", hint: _t("m_5495a33c") })}
                  <T kind="small">{_t("m_7a7b2b6a")}</T>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
    </Screen>
  );
}

const names: Record<string, string> = { ads: "Reklamlar", analytics: "Analytics", firebase: "Firebase", site: "Marka ve hukuki bilgiler", seo: "Google ve açık sayfalar" };
export function DiagnosticsScreen() {
  useHCTranslation(["common","adminsettings"]);

  const { session, revision } = useApp();
  const allowed = !!session?.admin && (can(session, "AdsManage") || can(session, "SettingsManage"));
  const state = useResource<Data>(allowed ? "/admin/diagnostics" : null, revision);
  if (!allowed) return <Denied title={_t("m_d65075ad")} />;
  return (
    <Screen title={_t("m_d65075ad")} subtitle={_t("m_5bffc15e")}>
      <Resource state={state}>
        {(d) => (
          <>
            <Panel>
              <Stats items={[["Ortam", d.stageName], ["Adres", d.host], [_t("m_c7f9fd2c"), d.temporaryHost ? _t("m_83e976b5") : _t("m_02ef75b4")]]} />
              {d.stage === "unknown" ? <T>{_t("m_32b9da44")}</T> : null}
            </Panel>
            {d.rows.map((r: Data) => (
              <Panel key={r.key} style={{ gap: 6 }}>
                <T kind="h3">{_ui(r.label)}</T>
                <T>{r.state}</T>
                <Row wrap><Badge tone={r.configured ? "accent" : "plain"} text={r.configured ? _t("m_63e089f4") : _t("m_bd472be2")} /><Badge tone={r.active ? "accent" : "plain"} text={r.active ? _t("m_a6ca45ee") : _t("m_4e3b1aa3")} /></Row>
                {r.reasons.map((x: string) => <T key={x} kind="small">• {x}</T>)}
              </Panel>
            ))}
            <Panel>
              <T kind="h2">{_t("m_e74d1c8a")}</T>
              {d.versions.length ? d.versions.map((v: Data) => <T key={v.key}>{_ui(names[v.key])}{_t("m_d6925859")}{" "}{v.version} · {moment(v.updated_at)}{v.updated_by ? ` · ${v.updated_by}` : ""}</T>) : <T kind="muted">{_t("m_c3064415")}</T>}
            </Panel>
          </>
        )}
      </Resource>
      {allowed ? <History /> : null}
    </Screen>
  );
}
function History({ kinds }: { kinds?: string[] }) {
  useHCTranslation(["common","adminsettings"]);

  const { revision } = useApp();
  const state = useResource<Data[]>("/admin/settings-history", revision);
  return (
    <Disclosure title={_t("m_d5f6ffba")}>
      <Resource state={state} rows={1}>
        {(rows) => {
          const shown = (Array.isArray(rows) ? rows : []).filter((r) => !kinds || kinds.includes(r.action.replace("settings.", ""))).slice(0, 20);
          return shown.length ? shown.map((r) => <View key={r.id}><T kind="strong">{_ui(names[r.action.replace("settings.", "")])}</T><T>{r.reason}</T><T kind="small">{r.actor_name || _t("m_36211850")} · {moment(r.created_at)}</T></View>) : <T kind="muted">{_t("m_b6137933")}</T>;
        }}
      </Resource>
    </Disclosure>
  );
}
