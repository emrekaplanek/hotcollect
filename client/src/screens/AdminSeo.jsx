import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { request } from "../lib";
import { History, Page } from "./AdminSettings";
import SettingsForm, { Switch } from "./SettingsForm";

const KINDS = {
  home: "Ana sayfa",
  cars: "Bütün araçlar",
  car: "Araç",
  variant: "Araç çeşidi",
  years: "Bütün yıllar",
  year: "Yıl",
  rare: "Treasure Hunt listesi",
  rareyear: "Yılın Treasure Hunt listesi",
  brands: "Bütün markalar",
  brand: "Marka",
  seriesindex: "Bütün seriler",
  series: "Seri",
  guides: "Rehberler",
  collections: "Seçilmiş listeler",
  photo: "Fotoğraftan bulma tanıtımı",
  tracker: "Koleksiyon takibi tanıtımı",
  collector: "Üyenin koleksiyon sayfası",
  find: "Arama",
};
const ALIASES = { car: "Araç", brand: "Marka", series: "Seri" };

export default function AdminSeo() {
  useHCTranslation(["common","adminseo"]);

  const { revision } = useApp();
  const state = useResource("/admin/seo", revision);
  const report = useResource("/admin/seo/report", revision);
  return (
    <Page
      title={_t("m_4a154386")}
      text={_t("m_88ef9e49")}
    >
      <Resource state={report}>
        {(r) => (
          <>
            <section className="panel">
              <h2>{r.open ? _t("m_908fac8e") : _t("m_15fd1022")}</h2>
              {r.reasons.length > 0 && (
                <ul>
                  {r.reasons.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              )}
              <p>{_t("m_bfc3c138")}{" "}{r.sitemap.toLocaleString(getCulture())}{" "}{_t("m_75ff332a")}{" "}{!r.vehicles &&
                  _t("m_c7898d12")}
              </p>
              <p>
                <a href="/tr/">{_t("m_2b5059fe")}</a> ·{" "}
                <a href="/en/">{_t("m_e3cbb7b6")}</a>
              </p>
            </section>
            <section className="panel">
              <h2>{_t("m_9ffa56bf")}</h2>
              <Resource state={state}>
                {(d) => (
                  <SettingsForm
                    key={d.version}
                    path="/admin/seo"
                    stored={d}
                    risks={risks}
                  >
                    {(form) => <Fields {...form} report={r} />}
                  </SettingsForm>
                )}
              </Resource>
            </section>
            <section className="panel">
              <h2>{_t("m_5e10f16d")}</h2>
              <ul>
                {r.issues.map((x) => (
                  <li key={x.label}>
                    {_ui(x.label)}: {x.count.toLocaleString(getCulture())}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </Resource>
      <Preview />
      <Documents />
      <History kinds={["settings.seo"]} />
    </Page>
  );
}
const risks = (next, old) =>
  [
    next.indexing &&
      !old.indexing &&
      _t("m_2d90d4ae"),
    next.vehicles &&
      !old.vehicles &&
      _t("m_a725705e"),
    next.memberPhotos &&
      !old.memberPhotos &&
      _t("m_5480288f"),
    !next.pages &&
      old.pages &&
      _t("m_2d2b36da"),
  ].filter(Boolean);

function Fields({ field, toggle, set, value, report }) {
  useHCTranslation(["common","adminseo"]);

  const [kind, setKind] = useState("year.tr");
  const template = report.templates.find((t) => t.key === kind);
  // Keys contain a dot, so the record is replaced as a whole.
  const text = (part, next) =>
    set("templates", {
      ...value.templates,
      [kind]: {
        title: "",
        description: "",
        ...value.templates[kind],
        [part]: next,
      },
    });
  const change = (i, next) =>
    set(
      "overrides",
      value.overrides.map((o, k) => (k === i ? { ...o, ...next } : o)),
    );
  const known = new Set(value.aliases.map((a) => a.kind + a.from));
  const suggestions = report.suggestions.filter(
    (s) => !known.has(s.kind + s.from),
  );
  return (
    <>
      <fieldset>
        <legend>{_t("m_433def14")}</legend>
        {toggle(
          "pages",
          _t("m_ae6b574b"),
          _t("m_c230a70f"),
        )}
        {toggle(
          "indexing",
          _t("m_ce346018"),
          _t("m_dbdd8e63"),
        )}
        {toggle(
          "vehicles",
          _t("m_f4ec74b2"),
          _t("m_5e7eab6b"),
        )}
        {toggle(
          "memberPhotos",
          _t("m_b6999007"),
          _t("m_4b06706d"),
        )}
        {toggle(
          "widgets",
          _t("m_6f041c43"),
        )}
        {field("verification", _t("m_8d6cce9b"), {
          maxLength: 100,
          note: _t("m_f52a8a74"),
        })}
      </fieldset>
      <details>
        <summary>{_t("m_b82d39b7")}</summary>
        <label>{_t("m_c7d7048d")}<select value={kind} onChange={(e) => setKind(e.target.value)}>
            {report.templates.map((t) => {
              const [name, lang] = t.key.split(".");
              return (
                <option key={t.key} value={t.key}>
                  {KINDS[name] || name} ·{" "}
                  {lang === "tr" ? _t("m_ca98de7e") : _t("m_11fa8ba6")}
                </option>
              );
            })}
          </select>
        </label>
        <label>{_t("m_cf304c33")}<input
            maxLength={200}
            placeholder={template.title}
            value={value.templates[kind]?.title || ""}
            onChange={(e) => text("title", e.target.value)}
          />
        </label>
        <label>{_t("m_3ed27d84")}<textarea
            maxLength={400}
            rows={3}
            placeholder={template.description}
            value={value.templates[kind]?.description || ""}
            onChange={(e) => text("description", e.target.value)}
          />
        </label>
        <small>{_t("m_c8b50c8a")}{" "}
          {template.fields.map((f) => `{${f}}`).join(", ")}
        </small>
      </details>
      <details>
        <summary>{_t("m_7c036dc4", {p0: value.overrides.length})}</summary>
        {value.overrides.map((o, i) => (
          <fieldset key={i}>
            <legend>{o.path || _t("m_91cbf3dc")}</legend>
            <label>{_t("m_748625fb")}<input
                required
                placeholder={_t("m_872a9450")}
                value={o.path}
                onChange={(e) => change(i, { path: e.target.value.trim() })}
              />
            </label>
            <label>{_t("m_cf304c33")}<input
                maxLength={200}
                value={o.title}
                onChange={(e) => change(i, { title: e.target.value })}
              />
            </label>
            <label>{_t("m_3ed27d84")}<input
                maxLength={400}
                value={o.description}
                onChange={(e) => change(i, { description: e.target.value })}
              />
            </label>
            <Switch
              label={_t("m_4f39a7df")}
              checked={o.closed}
              onChange={(e) => change(i, { closed: e.target.checked })}
            />
            <button
              type="button"
              onClick={() =>
                set(
                  "overrides",
                  value.overrides.filter((_, k) => k !== i),
                )
              }
            >{_t("m_2a243d1e")}</button>
          </fieldset>
        ))}
        <button
          type="button"
          onClick={() =>
            set("overrides", [
              ...value.overrides,
              { path: "", title: "", description: "", closed: false },
            ])
          }
        >{_t("m_3cdea558")}</button>
      </details>
      <details>
        <summary>{_t("m_79561c45", {p0: value.aliases.length})}</summary>
        <p>{_t("m_3d9cb9be")}</p>
        {value.aliases.map((a, i) => (
          <p key={a.kind + a.from}>
            {ALIASES[a.kind]}: {a.from} → {a.to}{" "}
            <button
              type="button"
              aria-label={_t("m_4e31d69a", {p0: a.from})}
              onClick={() =>
                set(
                  "aliases",
                  value.aliases.filter((_, k) => k !== i),
                )
              }
            >{_t("m_2a243d1e")}</button>
          </p>
        ))}
        {suggestions.length > 0 && <h3>{_t("m_9118db16")}</h3>}
        {suggestions.slice(0, 20).map((s) => (
          <p key={s.kind + s.from}>
            {ALIASES[s.kind]}: {s.fromName} → {s.toName}{" "}
            <button
              type="button"
              aria-label={_t("m_f26aa79b", {p0: s.fromName, p1: s.toName})}
              onClick={() =>
                set("aliases", [
                  ...value.aliases,
                  { kind: s.kind, from: s.from, to: s.to },
                ])
              }
            >{_t("m_038dc186")}</button>
          </p>
        ))}
      </details>
    </>
  );
}

function Preview() {
  useHCTranslation(["common","adminseo"]);

  const { act, busy } = useApp();
  const [path, setPath] = useState("/tr/years/2026");
  const [result, setResult] = useState(null);
  return (
    <section className="panel">
      <h2>{_t("m_e903e968")}</h2>
      <form
        className="settings-form"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () =>
            setResult(
              await request(
                "/admin/seo/preview?path=" + encodeURIComponent(path.trim()),
              ),
            ),
          );
        }}
      >
        <label>{_t("m_748625fb")}<input value={path} onChange={(e) => setPath(e.target.value)} />
        </label>
        <button disabled={busy}>{_t("m_d038116c")}</button>
      </form>
      {result &&
        (result.redirect ? (
          <p>{_t("m_70523701", {p0: result.redirect})}</p>
        ) : (
          <div role="status">
            <h3>{result.title}</h3>
            <p>{result.description}</p>
            <p>{_t("m_d33552bb", {p0: result.title.length, p1: result.description.length, p2: " ", p3: result.canonical})}</p>
            <p>{result.listed ? _t("m_322cbfe0") : _t("m_b56055c8")}</p>
            <ul>
              {result.reasons.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        ))}
    </section>
  );
}

const empty = { slug: "", title: "", description: "", body: "" };
function Documents() {
  useHCTranslation(["common","adminseo"]);

  const { revision } = useApp();
  const state = useResource("/admin/seo/documents", revision);
  const [open, setOpen] = useState(null);
  return (
    <section className="panel">
      <h2>{_t("m_f1690866")}</h2>
      <Resource state={state}>
        {(all) => {
          const rows = Array.isArray(all) ? all : [];
          const current =
            open && (rows.find((d) => d.id === open.id) || open.draft);
          return current ? (
            <DocumentForm
              key={current.id + current.version}
              doc={current}
              close={() => setOpen(null)}
            />
          ) : (
            <>
              <ul className="settings-history">
                {rows.map((d) => (
                  <li key={d.id}>
                    <strong>
                      {d.content.tr?.title || d.content.en?.title}
                    </strong>
                    <small>
                      {d.kind === "guide" ? "Rehber" : _t("m_fbe2c98c")} ·{" "}
                      {d.published ? _t("m_0b65ec56") : "Taslak"}
                    </small>
                    <button type="button" onClick={() => setOpen({ id: d.id })}>{_t("m_4d81c255")}</button>
                  </li>
                ))}
              </ul>
              <div className="actions">
                {[
                  ["guide", _t("m_37cbd702")],
                  ["collection", _t("m_6746bd0d")],
                ].map(([kind, label]) => (
                  <button
                    type="button"
                    key={kind}
                    onClick={() => {
                      const id = crypto.randomUUID();
                      setOpen({
                        id,
                        draft: {
                          id,
                          kind,
                          content: { tr: empty, en: empty },
                          cars: [],
                          published: false,
                          version: 0,
                        },
                      });
                    }}
                  >
                    {_ui(label)}
                  </button>
                ))}
              </div>
            </>
          );
        }}
      </Resource>
    </section>
  );
}
function DocumentForm({ doc, close }) {
  useHCTranslation(["common","adminseo"]);

  const { act, busy } = useApp();
  const [content, setContent] = useState({
    tr: { ...empty, ...doc.content.tr },
    en: { ...empty, ...doc.content.en },
  });
  const [cars, setCars] = useState(doc.cars.join("\n"));
  const [published, setPublished] = useState(doc.published);
  const [lang, setLang] = useState("tr");
  const [html, setHtml] = useState(null);
  const text = content[lang];
  const change = (part, value) => {
    setHtml(null);
    setContent({ ...content, [lang]: { ...text, [part]: value } });
  };
  return (
    <form
      className="settings-form"
      onSubmit={(e) => {
        e.preventDefault();
        act(
          () =>
            request(
              "/admin/seo/documents/" + doc.id,
              {
                kind: doc.kind,
                content,
                cars: cars.split(/\s+/).filter(Boolean),
                published,
                version: doc.version,
              },
              "PUT",
            ),
          published ? _t("m_a9da8315") : _t("m_9a7051d5"),
        );
      }}
    >
      <label>{_t("m_34691c46")}<select
          value={lang}
          onChange={(e) => {
            setLang(e.target.value);
            setHtml(null);
          }}
        >
          <option value="tr">{_t("m_ca98de7e")}</option>
          <option value="en">{_t("m_11fa8ba6")}</option>
        </select>
      </label>
      <label>{_t("m_cf304c33")}<input
          maxLength={160}
          value={text.title}
          onChange={(e) => change("title", e.target.value)}
        />
      </label>
      <label>{_t("m_854fc7a2")}<input
          maxLength={90}
          value={text.slug}
          onChange={(e) => change("slug", e.target.value)}
        />
        <small>{_t("m_c1527bc6")}</small>
      </label>
      <label>{_t("m_778f5406")}<input
          maxLength={300}
          value={text.description}
          onChange={(e) => change("description", e.target.value)}
        />
      </label>
      <label>{_t("m_8b3d7a8a")}<textarea
          rows={16}
          maxLength={30000}
          value={text.body}
          onChange={(e) => change("body", e.target.value)}
        />
        <small>{_t("m_653e57c8")}</small>
      </label>
      {doc.kind === "collection" && (
        <label>{_t("m_9c2e2e09")}<textarea
            rows={6}
            value={cars}
            onChange={(e) => setCars(e.target.value)}
          />
          <small>{_t("m_fcd0e980")}</small>
        </label>
      )}
      <Switch
        label={_t("m_0b65ec56")}
        note="Bilgileri kontrol etmeden açma; açınca herkes okuyabilir."
        checked={published}
        onChange={(e) => setPublished(e.target.checked)}
      />
      <div className="actions">
        <button className="primary" disabled={busy}>{_t("m_80a231d5")}</button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            act(async () =>
              setHtml(
                (await request("/admin/seo/documents/preview", text)).html,
              ),
            )
          }
        >{_t("m_bc1532c8")}</button>
        <button type="button" onClick={close}>{_t("m_b1691e7e")}</button>
      </div>
      {/* The server escapes the text and allows only its own few tags. */}
      {html !== null && <article dangerouslySetInnerHTML={{ __html: html }} />}
    </form>
  );
}
