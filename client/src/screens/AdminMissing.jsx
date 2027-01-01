import {createPortal} from "react-dom";
import VehicleImage from "../VehicleImage";
import VehicleGallery from "./VehicleGallery";
import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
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
  new Date(value).toLocaleString(getCulture(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
const photoUrl = (id, photo) => `/api/v1${BASE}/${id}/photos/${photo}`;
const nameOf = (r) => details(r.model_name, r.sku) || _t("m_9c1a70da");

export default function AdminMissing({ id }) {
  useHCTranslation(["common","adminmissing"]);

  const { session } = useApp();
  if (
    !session.admin ||
    !(session.owner || session.permissions?.includes("CatalogManage"))
  )
    return <p role="alert">{_t("m_c863fd3d")}</p>;
  return id ? <Report key={id} id={id} /> : <Reports />;
}

function Reports() {
  useHCTranslation(["common","adminmissing"]);

  const { revision } = useApp();
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const top = useRef(null);
  const state = useResource(`${BASE}?status=${status}&page=${page}`, revision);
  return (
    <>
      <AdminBack />
      <div className="page-heading">
        <h1 ref={top}>{_t("m_76fa4895")}</h1>
      </div>
      <label className="status-filter">{_t("m_27c7e486")}<select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="Open">{_t("m_4d534b42")}</option>
          <option value="Closed">{_t("m_28cd264d")}</option>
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
                        r.reporter_name || _t("m_e2fd264f"),
                        packagings[r.packaging],
                        when(r.created_at),
                      )}
                    </small>
                    {r.status !== "Open" && (
                      <small>
                        {details(
                          outcomes[r.status],
                          r.reviewer_name || _t("m_36211850"),
                          when(r.reviewed_at),
                        )}
                      </small>
                    )}
                    <div className="change-actions">
                      <a className="button" href={"#admin-missing/" + r.id}>
                        {r.status === "Open" ? _t("m_e78a3414") : _t("m_d038116c")}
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
                ? _t("m_27e60553")
                : _t("m_5d5fe208")}
            </p>
          )
        }
      </Resource>
    </>
  );
}

function Report({ id }) {
  useHCTranslation(["common","adminmissing"]);

  const { revision } = useApp();
  const state = useResource(BASE + "/" + id, revision);
  return (
    <>
      <a className="button admin-back" href="#admin-missing">
        <ArrowLeft size={18} aria-hidden="true" />{_t("m_76fa4895")}</a>
      <Resource state={state}>
        {(r) => (
          <>
            <div className="page-heading">
              <h1>{nameOf(r)}</h1>
            </div>
            <section className="panel missing-facts">
              <small>
                {details(
                  r.reporter_name || _t("m_e2fd264f"),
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
                    {details(r.reviewer_name || _t("m_36211850"), when(r.reviewed_at))}
                  </p>
                  {r.reason && <p className="problem-text">{r.reason}</p>}
                  {r.variant_id && (
                    <a href={"#vehicle/" + r.variant_id}>{_t("m_a6491e7f")}</a>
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
  useHCTranslation(["common","adminmissing"]);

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
      _t("m_d0f01b55"),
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
        _t("m_bee00a45"),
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
        <h2>{_t("m_676d4940")}</h2>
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
                    alt={_t("m_c660744e", {p0: i + 1})}
                  />
                </a>
                <figcaption>
                  <small>
                    {p.from_member ? _t("m_19fccd05") : _t("m_99fdef4d")}
                    {" "}{cover ? _t("m_cbbd954e") : ""}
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
                    />{_t("m_5a19d8ac")}</label>
                  {!allowed && (
                    <small>{_t("m_11034f12")}</small>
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
                        <Star size={15} aria-hidden="true" />{_t("m_4096a22d")}</button>
                    )}
                    {!p.from_member && (
                      <button
                        className="icon-button danger"
                        aria-label={_t("m_04cf1860", {p0: i + 1})}
                        disabled={busy}
                        onClick={() =>
                          act(
                            () =>
                              request(
                                `${BASE}/${id}/photos/${p.id}`,
                                undefined,
                                "DELETE",
                              ),
                            _t("m_f4bd0e61"),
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
          <label>{_t("m_a639437e")}<input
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
        <h2>{_t("m_a439ba90")}</h2>
        <p className="muted">{_t("m_f0f2622e")}{" "}{session.aiTrial &&
            _t("m_363bde3a")}
        </p>
        <div className="actions">
          <button
            className="primary"
            disabled={busy || evaluating}
            onClick={evaluate}
          >
            <Sparkles size={18} aria-hidden="true" />
            {evaluating
              ? _t("m_8cc87ffa")
              : suggestion
                ? _t("m_33b125d5")
                : _t("m_e25e6adf")}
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
              <ExternalLink size={16} aria-hidden="true" />{_t("m_bc0a9592")}</a>
          )}
        </div>
        {suggestion && (
          <div role="status">
            {suggestion.isMock ? (
              <p className="warning">{_t("m_5a612893")}</p>
            ) : (
              <p>
                {Object.keys(suggestion.fields).length
                  ? _t("m_f269315f", {p0: Object.keys(suggestion.fields).length})
                  : _t("m_fba22dba")}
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
        <h2>{_t("m_fe0a1181")}</h2>
        <p className="muted">{_t("m_a569bcc2")}</p>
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
                  {_ui(label)}
                  {current && (
                    <em>
                      {hint.basis === "photo"
                        ? _t("m_095cb5a7")
                        : _t("m_cd11b314")}
                    </em>
                  )}
                </span>
                <input
                  aria-label={_ui(label)}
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
                  <small>{_t("m_de0978fc")}{" "}{String(hint.value)}{" "}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => change(key, String(hint.value))}
                    >{_t("m_892b263e")}</button>
                  </small>
                )}
              </label>
            );
          })}
        </div>
        <label>{_t("m_645ee2fd")}<input
            type="url"
            pattern="https://.*"
            maxLength={2000}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder={_t("m_7ca7277e")}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />{_t("m_2021c774")}</label>
        {published.length > 0 ? (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={photosConfirmed}
              onChange={(e) => setPhotosConfirmed(e.target.checked)}
            />{_t("m_69f51d80")}{" "}{published.length}{" "}{_t("m_06f1bcfa")}</label>
        ) : (
          <p className="muted">{_t("m_4abbc820")}</p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            disabled={busy}
            onClick={() => setDecision("Rejected")}
          >{_t("m_03619c19")}</button>
          <button className="primary" disabled={busy || !ready}>{_t("m_e7f9555b")}</button>
        </div>
      </form>

      {(decision || match) && (
        <Modal
          title={
            match
              ? _t("m_8942cc97")
              : decision === "Approved"
                ? _t("m_f1d4930a")
                : _t("m_f49f6a6c")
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
                    _t("m_1734ec72"),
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
                      _t("m_a241a9ea"),
                    )
                  : await review({ decision, reason }, _t("m_1e489645"));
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
            <label>{_t("m_ae9ed508")}{" "}{decision === "Rejected" ? "" : _t("m_4edd86b4")}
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
              >{_t("m_5ad62e9f")}</button>
              <button className="primary" disabled={busy}>
                {match
                  ? _t("m_e2c6f696")
                  : decision === "Approved"
                    ? _t("m_8af4fbea")
                    : _t("m_03619c19")}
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
  useHCTranslation(["common","adminmissing"]);

  const [preview,setPreview]=useState(null);
  const photos=useResource(preview ? "/catalog/"+preview.variant_id : null);
  const [term, setTerm] = useState(sku || title);
  const state = useResource(
    term.trim()
      ? "/catalog?pageSize=10&q=" + encodeURIComponent(term.trim())
      : "/session",
  );
  return (
    <section className="panel">
      <h2>{_t("m_0adc333c")}</h2>
      <div className="actions">
        {[sku, title]
          .filter((x, i, all) => x?.trim() && all.indexOf(x) === i)
          .map((x) => (
            <button key={x} aria-pressed={term === x} onClick={() => setTerm(x)}>{_t("m_dee0d8c4", {p0: x})}</button>
          ))}
      </div>
      <Resource state={state}>
        {(d) =>
          d.items?.length ? (
            <ul className="missing-similar">
              {d.items.map((v) => (
                <li key={v.variant_id}>
                  <button type="button" className="similar-photo" aria-label={_t("feedback.viewPhotos",{name:v.catalog.title})} onClick={()=>setPreview(v)}><VehicleImage item={v}/></button>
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
                  <button onClick={() => choose(v)}>{_t("m_f45a2573")}</button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="soft-empty">
              {term.trim()
                ? _t("m_8a9d8460", {p0: term.trim()})
                : _t("m_bf0e6d1c")}
            </p>
          )
        }
      </Resource>
      {preview && createPortal(<Modal title={preview.catalog.title} close={()=>setPreview(null)}><Resource state={photos}>{item=><VehicleGallery item={item}/>}</Resource></Modal>,document.body)}
    </section>
  );
}
