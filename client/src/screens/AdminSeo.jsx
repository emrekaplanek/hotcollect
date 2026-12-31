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
  const { revision } = useApp();
  const state = useResource("/admin/seo", revision);
  const report = useResource("/admin/seo/report", revision);
  return (
    <Page
      title="Google ve açık sayfalar"
      text="Giriş yapmadan okunabilen sayfalar, Google'da görünme ve rehberler."
    >
      <Resource state={report}>
        {(r) => (
          <>
            <section className="panel">
              <h2>{r.open ? "Google'a açık" : "Google'a kapalı"}</h2>
              {r.reasons.length > 0 && (
                <ul>
                  {r.reasons.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              )}
              <p>
                Site haritasında {r.sitemap.toLocaleString("tr-TR")} sayfa var.
                {!r.vehicles &&
                  " Katalog verisinin kullanım izni işaretlenmediği için araç sayfaları bunun dışında."}
              </p>
              <p>
                <a href="/tr/">Türkçe sayfaları aç</a> ·{" "}
                <a href="/en/">İngilizce sayfaları aç</a>
              </p>
            </section>
            <section className="panel">
              <h2>Ayarlar</h2>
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
              <h2>Katalogdaki eksikler</h2>
              <ul>
                {r.issues.map((x) => (
                  <li key={x.label}>
                    {x.label}: {x.count.toLocaleString("tr-TR")}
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
      "Google ve diğer arama motorları kalıcı alan adındaki sayfaları listeleyebilecek. Listeden silinmek günler sürebilir.",
    next.vehicles &&
      !old.vehicles &&
      "Katalogdan üretilen bütün sayfalar arama motorlarına sunulacak. Katalog verisini yayınlama hakkı netleşti mi?",
    next.memberPhotos &&
      !old.memberPhotos &&
      "Üyelerin katalog için onay verdiği fotoğraflar giriş yapmadan görülebilecek.",
    !next.pages &&
      old.pages &&
      "Giriş gerektirmeyen bütün sayfalar kapanacak; paylaşılmış bağlantıları çalışmayacak.",
  ].filter(Boolean);

function Fields({ field, toggle, set, value, report }) {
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
        <legend>Genel</legend>
        {toggle(
          "pages",
          "Açık sayfalar yayında",
          "Araç, yıl, seri ve rehber sayfaları giriş yapmadan açılır.",
        )}
        {toggle(
          "indexing",
          "Google'da listelensin",
          "Yalnız canlı ortamda ve kalıcı alan adında etki eder.",
        )}
        {toggle(
          "vehicles",
          "Katalog verisinin kullanım izni netleşti",
          "İşaretlenene kadar araçlardan üretilen sayfalar Google'a kapalı kalır.",
        )}
        {toggle(
          "memberPhotos",
          "Üye fotoğrafları açık sayfalarda görünsün",
          "Yalnız onaylanan ve sahibinin izin verdiği fotoğraflar. Veri kaynağının fotoğrafları hiç gösterilmez.",
        )}
        {toggle(
          "widgets",
          "Araç ve koleksiyon kartları başka sitelere eklenebilsin",
        )}
        {field("verification", "Search Console doğrulama kodu", {
          maxLength: 100,
          note: "HTML etiketi yönteminde content değerini yaz.",
        })}
      </fieldset>
      <details>
        <summary>Sayfa başlıkları ve açıklamaları</summary>
        <label>
          Sayfa türü
          <select value={kind} onChange={(e) => setKind(e.target.value)}>
            {report.templates.map((t) => {
              const [name, lang] = t.key.split(".");
              return (
                <option key={t.key} value={t.key}>
                  {KINDS[name] || name} ·{" "}
                  {lang === "tr" ? "Türkçe" : "İngilizce"}
                </option>
              );
            })}
          </select>
        </label>
        <label>
          Başlık
          <input
            maxLength={200}
            placeholder={template.title}
            value={value.templates[kind]?.title || ""}
            onChange={(e) => text("title", e.target.value)}
          />
        </label>
        <label>
          Açıklama
          <textarea
            maxLength={400}
            rows={3}
            placeholder={template.description}
            value={value.templates[kind]?.description || ""}
            onChange={(e) => text("description", e.target.value)}
          />
        </label>
        <small>
          Boş bırakırsan hazır metin kullanılır. Kullanabileceğin alanlar:{" "}
          {template.fields.map((f) => `{${f}}`).join(", ")}
        </small>
      </details>
      <details>
        <summary>Tek bir sayfayı değiştir ({value.overrides.length})</summary>
        {value.overrides.map((o, i) => (
          <fieldset key={i}>
            <legend>{o.path || "Yeni sayfa"}</legend>
            <label>
              Sayfa adresi
              <input
                required
                placeholder="/tr/years/2026"
                value={o.path}
                onChange={(e) => change(i, { path: e.target.value.trim() })}
              />
            </label>
            <label>
              Başlık
              <input
                maxLength={200}
                value={o.title}
                onChange={(e) => change(i, { title: e.target.value })}
              />
            </label>
            <label>
              Açıklama
              <input
                maxLength={400}
                value={o.description}
                onChange={(e) => change(i, { description: e.target.value })}
              />
            </label>
            <Switch
              label="Google'a kapat"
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
            >
              Kaldır
            </button>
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
        >
          Sayfa ekle
        </button>
      </details>
      <details>
        <summary>Aynı olan adlar ({value.aliases.length})</summary>
        <p>
          Katalogda iki ayrı yazımla duran adları tek sayfada toplar. Eski adres
          yenisine yönlenir; katalog kaydı değişmez.
        </p>
        {value.aliases.map((a, i) => (
          <p key={a.kind + a.from}>
            {ALIASES[a.kind]}: {a.from} → {a.to}{" "}
            <button
              type="button"
              aria-label={`${a.from} eşleştirmesini kaldır`}
              onClick={() =>
                set(
                  "aliases",
                  value.aliases.filter((_, k) => k !== i),
                )
              }
            >
              Kaldır
            </button>
          </p>
        ))}
        {suggestions.length > 0 && <h3>Aynı olabilecekler</h3>}
        {suggestions.slice(0, 20).map((s) => (
          <p key={s.kind + s.from}>
            {ALIASES[s.kind]}: {s.fromName} → {s.toName}{" "}
            <button
              type="button"
              aria-label={`${s.fromName} ile ${s.toName} aynı`}
              onClick={() =>
                set("aliases", [
                  ...value.aliases,
                  { kind: s.kind, from: s.from, to: s.to },
                ])
              }
            >
              Aynı
            </button>
          </p>
        ))}
      </details>
    </>
  );
}

function Preview() {
  const { act, busy } = useApp();
  const [path, setPath] = useState("/tr/years/2026");
  const [result, setResult] = useState(null);
  return (
    <section className="panel">
      <h2>Bir sayfanın Google görünümü</h2>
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
        <label>
          Sayfa adresi
          <input value={path} onChange={(e) => setPath(e.target.value)} />
        </label>
        <button disabled={busy}>Göster</button>
      </form>
      {result &&
        (result.redirect ? (
          <p>Bu adres {result.redirect} adresine yönleniyor.</p>
        ) : (
          <div role="status">
            <h3>{result.title}</h3>
            <p>{result.description}</p>
            <p>
              Başlık {result.title.length}, açıklama {result.description.length}{" "}
              karakter. Asıl adres: {result.canonical}
            </p>
            <p>{result.listed ? "Google'a açık." : "Google'a kapalı:"}</p>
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
  const { revision } = useApp();
  const state = useResource("/admin/seo/documents", revision);
  const [open, setOpen] = useState(null);
  return (
    <section className="panel">
      <h2>Rehberler ve seçilmiş listeler</h2>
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
                      {d.kind === "guide" ? "Rehber" : "Liste"} ·{" "}
                      {d.published ? "Yayında" : "Taslak"}
                    </small>
                    <button type="button" onClick={() => setOpen({ id: d.id })}>
                      Düzenle
                    </button>
                  </li>
                ))}
              </ul>
              <div className="actions">
                {[
                  ["guide", "Yeni rehber"],
                  ["collection", "Yeni liste"],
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
                    {label}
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
          published ? "Kaydedildi ve yayında." : "Taslak kaydedildi.",
        );
      }}
    >
      <label>
        Dil
        <select
          value={lang}
          onChange={(e) => {
            setLang(e.target.value);
            setHtml(null);
          }}
        >
          <option value="tr">Türkçe</option>
          <option value="en">İngilizce</option>
        </select>
      </label>
      <label>
        Başlık
        <input
          maxLength={160}
          value={text.title}
          onChange={(e) => change("title", e.target.value)}
        />
      </label>
      <label>
        Adres adı
        <input
          maxLength={90}
          value={text.slug}
          onChange={(e) => change("slug", e.target.value)}
        />
        <small>
          Küçük harf, rakam ve tire. Yayından sonra değiştirirsen eski bağlantı
          çalışmaz.
        </small>
      </label>
      <label>
        Kısa açıklama
        <input
          maxLength={300}
          value={text.description}
          onChange={(e) => change("description", e.target.value)}
        />
      </label>
      <label>
        Metin
        <textarea
          rows={16}
          maxLength={30000}
          value={text.body}
          onChange={(e) => change("body", e.target.value)}
        />
        <small>
          ## ara başlık, - liste maddesi, **kalın**, [yazı](/tr/years/2026)
          bağlantı.
        </small>
      </label>
      {doc.kind === "collection" && (
        <label>
          Araçlar
          <textarea
            rows={6}
            value={cars}
            onChange={(e) => setCars(e.target.value)}
          />
          <small>Her satıra bir araç. /tr/cars/ sonrasındaki adı yaz.</small>
        </label>
      )}
      <Switch
        label="Yayında"
        note="Bilgileri kontrol etmeden açma; açınca herkes okuyabilir."
        checked={published}
        onChange={(e) => setPublished(e.target.checked)}
      />
      <div className="actions">
        <button className="primary" disabled={busy}>
          Kaydet
        </button>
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
        >
          Metni önizle
        </button>
        <button type="button" onClick={close}>
          Listeye dön
        </button>
      </div>
      {/* The server escapes the text and allows only its own few tags. */}
      {html !== null && <article dangerouslySetInnerHTML={{ __html: html }} />}
    </form>
  );
}
