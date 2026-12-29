import React, { useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Sparkles, Star, Trash2 } from "lucide-react";
import { useApp, useResource, Resource, go } from "../App";
import { Modal, Pager } from "../components";
import { details, readImage, request, shrinkImage, variantDetails } from "../lib";
import AdminBack from "./AdminBack";
import { EDITABLE_FIELDS } from "../catalogFields";
import "../catalogChanges.css";
import "../missingVehicle.css";

const BASE = "/admin/catalog/missing-vehicles";
const MAX_PHOTOS = 8;
const packagings = { Carded: "Kartonetli", Loose: "Kartonetsiz" };
const clients = { web: "Web", ios: "iOS", android: "Android" };
const outcomes = {
  Open: "İnceleme bekliyor",
  Approved: "Kataloğa eklendi",
  Matched: "Katalogdaki araçla eşleştirildi",
  Rejected: "Reddedildi",
};
const when = (value) =>
  new Date(value).toLocaleString("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const photoUrl = (id, photo) => `/api/v1${BASE}/${id}/photos/${photo}`;
const nameOf = (r) => details(r.model_name, r.sku) || "Adı yazılmamış araç";

export default function AdminMissing({ id }) {
  const { session } = useApp();
  if (
    !session.admin ||
    !(session.owner || session.permissions?.includes("CatalogManage"))
  )
    return <p role="alert">Bu alan için katalog yönetme yetkisi gerekir.</p>;
  return id ? <Report key={id} id={id} /> : <Reports />;
}

function Reports() {
  const { revision } = useApp();
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const top = useRef(null);
  const state = useResource(`${BASE}?status=${status}&page=${page}`, revision);
  return (
    <>
      <AdminBack />
      <div className="page-heading">
        <h1 ref={top}>Eksik araç bildirimleri</h1>
      </div>
      <label className="status-filter">
        Durum
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="Open">Bekleyen</option>
          <option value="Closed">Sonuçlanan</option>
        </select>
      </label>
      <Resource state={state}>
        {(d) =>
          d.items?.length ? (
            <>
              <div className="change-grid">
                {d.items.map((r) => (
                  <article className="panel change-card" key={r.id}>
                    {r.photo_id && (
                      <img
                        className="missing-cover"
                        src={photoUrl(r.id, r.photo_id)}
                        alt=""
                        loading="lazy"
                      />
                    )}
                    <strong>{nameOf(r)}</strong>
                    <small>
                      {details(
                        r.reporter_name || "Adı kayıtlı değil",
                        packagings[r.packaging],
                        when(r.created_at),
                      )}
                    </small>
                    {r.status !== "Open" && (
                      <small>
                        {details(
                          outcomes[r.status],
                          r.reviewer_name || "Yönetici",
                          when(r.reviewed_at),
                        )}
                      </small>
                    )}
                    <div className="change-actions">
                      <a className="button" href={"#admin-missing/" + r.id}>
                        {r.status === "Open" ? "İncele" : "Göster"}
                      </a>
                    </div>
                  </article>
                ))}
              </div>
              <Pager
                page={d.page}
                total={Number(d.total)}
                size={d.pageSize}
                setPage={setPage}
                anchor={top}
              />
            </>
          ) : (
            <p className="soft-empty">
              {status === "Open"
                ? "Bekleyen bildirim yok."
                : "Sonuçlanan bildirim yok."}
            </p>
          )
        }
      </Resource>
    </>
  );
}

function Report({ id }) {
  const { revision } = useApp();
  const state = useResource(BASE + "/" + id, revision);
  return (
    <>
      <a className="button admin-back" href="#admin-missing">
        <ArrowLeft size={18} aria-hidden="true" />
        Eksik araç bildirimleri
      </a>
      <Resource state={state}>
        {(r) => (
          <>
            <div className="page-heading">
              <h1>{nameOf(r)}</h1>
            </div>
            <section className="panel missing-facts">
              <small>
                {details(
                  r.reporter_name || "Adı kayıtlı değil",
                  packagings[r.packaging],
                  [clients[r.client], r.app_version].filter(Boolean).join(" "),
                  when(r.created_at),
                )}
              </small>
              {r.note && <p className="problem-text">{r.note}</p>}
              {r.status !== "Open" && (
                <>
                  <p>
                    <strong>{outcomes[r.status]}</strong>{" "}
                    {details(r.reviewer_name || "Yönetici", when(r.reviewed_at))}
                  </p>
                  {r.reason && <p className="problem-text">{r.reason}</p>}
                  {r.variant_id && (
                    <a href={"#vehicle/" + r.variant_id}>Katalog kaydını aç</a>
                  )}
                </>
              )}
            </section>
            {r.status === "Open" && <Review report={r} />}
          </>
        )}
      </Resource>
    </>
  );
}

// What the form starts with: Gemini's saved proposal over the member's own words.
function startingValues(report) {
  const values = Object.fromEntries(EDITABLE_FIELDS.map(([, key]) => [key, ""]));
  values.title = report.model_name;
  values.sku = report.sku;
  return { ...values, ...proposed(report.suggestion) };
}
const proposed = (suggestion) =>
  Object.fromEntries(
    Object.entries(suggestion?.fields || {}).map(([key, f]) => [
      key,
      String(f.value),
    ]),
  );

function Review({ report }) {
  const { session, act, busy, notify } = useApp();
  const id = report.id;
  const [values, setValues] = useState(() => startingValues(report));
  const [touched, setTouched] = useState(new Set());
  const [suggestion, setSuggestion] = useState(report.suggestion);
  const [evaluating, setEvaluating] = useState(false);
  // Published photos in order; the first one is the cover.
  const [chosen, setChosen] = useState([]);
  const [source, setSource] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [photosConfirmed, setPhotosConfirmed] = useState(false);
  const [decision, setDecision] = useState(null);
  const [match, setMatch] = useState(null);
  const photos = report.photos;
  const published = chosen.filter((p) => photos.some((x) => x.id === p));
  const change = (key, value) => {
    setValues((old) => ({ ...old, [key]: value }));
    setTouched((old) => new Set(old).add(key));
    setConfirmed(false);
  };
  async function evaluate() {
    setEvaluating(true);
    const result = await act(
      () => request(`${BASE}/${id}/evaluate`, {}),
      "Gemini önerisi hazır. Kaydetmeden önce kontrol et.",
    );
    setEvaluating(false);
    if (!result) return;
    setSuggestion(result);
    setConfirmed(false);
    // What the administrator typed stays; a proposal never overwrites it.
    const fresh = Object.entries(proposed(result)).filter(
      ([key]) => !touched.has(key),
    );
    setValues((old) => ({ ...old, ...Object.fromEntries(fresh) }));
  }
  async function addPhotos(files) {
    for (const file of files) {
      let image;
      try {
        image = await shrinkImage(await readImage(file));
      } catch (error) {
        notify(error.message);
        continue;
      }
      const added = await act(
        () => request(`${BASE}/${id}/photos`, { image }),
        "Fotoğraf eklendi.",
      );
      if (!added) return;
      setChosen((old) => [...old, added.id]);
      setPhotosConfirmed(false);
    }
  }
  const review = (body, message) =>
    act(() => request(`${BASE}/${id}/review`, body, "PUT"), message);
  const catalog = Object.fromEntries(
    EDITABLE_FIELDS.map(([, key]) => {
      const text = values[key].trim();
      return [key, text === "" ? null : key === "release_year" ? Number(text) : text];
    }),
  );
  const ready =
    values.title.trim() &&
    confirmed &&
    (!published.length || photosConfirmed);
  const search = details(values.title, values.sku).replace(" · ", " ");
  return (
    <>
      <section className="panel">
        <h2>Fotoğraflar</h2>
        <div className="missing-photos large">
          {photos.map((p, i) => {
            const allowed = !p.from_member || report.share_consent;
            const on = published.includes(p.id);
            const cover = published[0] === p.id;
            return (
              <figure key={p.id}>
                <a href={photoUrl(id, p.id)} target="_blank" rel="noreferrer">
                  <img
                    src={photoUrl(id, p.id)}
                    alt={"Bildirim fotoğrafı " + (i + 1)}
                  />
                </a>
                <figcaption>
                  <small>
                    {p.from_member ? "Üyenin fotoğrafı" : "Yönetim ekledi"}
                    {cover ? " · Kapak" : ""}
                  </small>
                  <label className="checkbox">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={!allowed}
                      onChange={() => {
                        setChosen(
                          on
                            ? published.filter((x) => x !== p.id)
                            : [...published, p.id],
                        );
                        setPhotosConfirmed(false);
                      }}
                    />
                    Katalogda göster
                  </label>
                  {!allowed && (
                    <small>Üye yayımlama izni vermedi; yalnız incelenebilir.</small>
                  )}
                  <div className="change-actions">
                    {on && !cover && (
                      <button
                        onClick={() =>
                          setChosen([
                            p.id,
                            ...published.filter((x) => x !== p.id),
                          ])
                        }
                      >
                        <Star size={15} aria-hidden="true" /> Kapak yap
                      </button>
                    )}
                    {!p.from_member && (
                      <button
                        className="icon-button danger"
                        aria-label={"Fotoğraf " + (i + 1) + " sil"}
                        disabled={busy}
                        onClick={() =>
                          act(
                            () =>
                              request(
                                `${BASE}/${id}/photos/${p.id}`,
                                undefined,
                                "DELETE",
                              ),
                            "Fotoğraf silindi.",
                          )
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </figcaption>
              </figure>
            );
          })}
        </div>
        {photos.length < MAX_PHOTOS && (
          <label>
            Ek fotoğraf ekle
            <input
              type="file"
              multiple
              disabled={busy}
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                const files = [...e.target.files].slice(
                  0,
                  MAX_PHOTOS - photos.length,
                );
                e.target.value = "";
                addPhotos(files);
              }}
            />
          </label>
        )}
      </section>

      <section className="panel">
        <h2>Gemini önerisi</h2>
        <p className="muted">
          Fotoğraflar yalnız bu düğmeye bastığında Gemini'ye gönderilir. Sonuç bir
          öneridir; sen onaylamadan kataloğa hiçbir şey eklenmez.
          {session.aiTrial &&
            " Ücretsiz hizmette Google fotoğrafları ürünlerini geliştirmek için kullanabilir."}
        </p>
        <div className="actions">
          <button
            className="primary"
            disabled={busy || evaluating}
            onClick={evaluate}
          >
            <Sparkles size={18} aria-hidden="true" />
            {evaluating
              ? "Gemini değerlendiriyor…"
              : suggestion
                ? "Gemini ile yeniden değerlendir"
                : "Gemini ile değerlendir"}
          </button>
          {search && (
            <a
              className="button"
              target="_blank"
              rel="noreferrer"
              href={
                "https://www.google.com/search?q=" +
                encodeURIComponent("Hot Wheels " + search)
              }
            >
              <ExternalLink size={16} aria-hidden="true" /> Google'da ara
            </a>
          )}
        </div>
        {suggestion && (
          <div role="status">
            {suggestion.isMock ? (
              <p className="warning">
                Demo sonucu: Fotoğraf Gemini ile değerlendirilmedi.
              </p>
            ) : (
              <p>
                {Object.keys(suggestion.fields).length
                  ? `${Object.keys(suggestion.fields).length} bilgi önerildi ve aşağıdaki forma yazıldı.`
                  : "Gemini bu fotoğraflardan bilgi çıkaramadı."}
              </p>
            )}
            {suggestion.notes?.length > 0 && !suggestion.isMock && (
              <ul>
                {suggestion.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <Similar title={values.title} sku={values.sku} choose={setMatch} />

      <form
        className="panel form"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) setDecision("Approved");
        }}
      >
        <h2>Katalog bilgileri</h2>
        <p className="muted">
          Bilmediğin alanı boş bırak; katalogda “Bilinmiyor” görünür.
        </p>
        <div className="change-fields">
          {EDITABLE_FIELDS.map(([label, key]) => {
            const hint = suggestion?.fields?.[key];
            const current = hint && String(hint.value) === values[key];
            return (
              <label
                className={"change-field" + (values[key] ? "" : " unknown")}
                key={key}
              >
                <span className="change-label">
                  {label}
                  {current && (
                    <em>
                      {hint.basis === "photo"
                        ? "Fotoğrafta görüldü"
                        : "Tahmin, kontrol et"}
                    </em>
                  )}
                </span>
                <input
                  aria-label={label}
                  required={key === "title"}
                  maxLength={500}
                  {...(key === "release_year" && {
                    type: "number",
                    min: 1968,
                    max: 2100,
                  })}
                  value={values[key]}
                  onChange={(e) => change(key, e.target.value)}
                />
                {hint && !current && (
                  <small>
                    Gemini: {String(hint.value)}{" "}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => change(key, String(hint.value))}
                    >
                      Kullan
                    </button>
                  </small>
                )}
              </label>
            );
          })}
        </div>
        <label>
          Kaynak bağlantısı (isteğe bağlı)
          <input
            type="url"
            pattern="https://.*"
            maxLength={2000}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="https://"
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          Bilgileri kontrol ettim; bu araç katalogda yok.
        </label>
        {published.length > 0 ? (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={photosConfirmed}
              onChange={(e) => setPhotosConfirmed(e.target.checked)}
            />
            Seçtiğim {published.length} fotoğraf bu araca ait, yayımlanabilir ve
            kişisel bilgi içermiyor.
          </label>
        ) : (
          <p className="muted">
            Fotoğraf seçilmedi; araç katalogda temsili görselle görünür.
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => setDecision("Rejected")}
          >
            Reddet
          </button>
          <button className="primary" disabled={busy || !ready}>
            Onayla ve kataloğa ekle
          </button>
        </div>
      </form>

      {(decision || match) && (
        <Modal
          title={
            match
              ? "Bu Araçla Eşleştir"
              : decision === "Approved"
                ? "Kataloğa Ekle"
                : "Bildirimi Reddet"
          }
          close={() => {
            setDecision(null);
            setMatch(null);
          }}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const done = match
                ? await review(
                    { decision: "Matched", variantId: match.variant_id, reason },
                    "Bildirim katalogdaki araçla eşleştirildi.",
                  )
                : decision === "Approved"
                  ? await review(
                      {
                        decision,
                        reason,
                        catalog,
                        sourceUrl: source,
                        photos: published,
                        confirmed,
                        photosConfirmed,
                      },
                      "Araç kataloğa eklendi.",
                    )
                  : await review({ decision, reason }, "Bildirim reddedildi.");
              if (!done) return;
              setDecision(null);
              setMatch(null);
              go(done.variantId ? "vehicle/" + done.variantId : "admin-missing");
            }}
          >
            <p>
              <strong>
                {match
                  ? match.catalog.title
                  : decision === "Approved"
                    ? values.title
                    : nameOf(report)}
              </strong>
              {match && (
                <>
                  <br />
                  {details(match.catalog.sku, variantDetails(match.catalog))}
                </>
              )}
            </p>
            <label>
              Kullanıcıya açıklama
              {decision === "Rejected" ? "" : " (isteğe bağlı)"}
              <textarea
                rows={3}
                maxLength={1000}
                required={decision === "Rejected"}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                onClick={() => {
                  setDecision(null);
                  setMatch(null);
                }}
              >
                Vazgeç
              </button>
              <button className="primary" disabled={busy}>
                {match
                  ? "Eşleştir"
                  : decision === "Approved"
                    ? "Kataloğa ekle"
                    : "Reddet"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

// Cars already in the catalog that look like the reported one, so nothing is added twice.
function Similar({ title, sku, choose }) {
  const [term, setTerm] = useState(sku || title);
  const state = useResource(
    term.trim()
      ? "/catalog?pageSize=10&q=" + encodeURIComponent(term.trim())
      : "/session",
  );
  return (
    <section className="panel">
      <h2>Katalogdaki benzer kayıtlar</h2>
      <div className="actions">
        {[sku, title]
          .filter((x, i, all) => x?.trim() && all.indexOf(x) === i)
          .map((x) => (
            <button key={x} aria-pressed={term === x} onClick={() => setTerm(x)}>
              “{x}” ara
            </button>
          ))}
      </div>
      <Resource state={state}>
        {(d) =>
          d.items?.length ? (
            <ul className="missing-similar">
              {d.items.map((v) => (
                <li key={v.variant_id}>
                  <a
                    href={"#vehicle/" + v.variant_id}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <strong>{v.catalog.title}</strong>
                    <small>
                      {details(
                        v.catalog.sku,
                        v.catalog.series_name,
                        variantDetails(v.catalog),
                      )}
                    </small>
                  </a>
                  <button onClick={() => choose(v)}>Bu araç</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="soft-empty">
              {term.trim()
                ? `“${term.trim()}” için katalogda kayıt yok.`
                : "Aramak için araç adı veya ürün kodu gir."}
            </p>
          )
        }
      </Resource>
    </section>
  );
}
