import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import AdminBack from "./AdminBack";
import React, { useEffect, useRef, useState } from "react";
import PhotoContributions from "./PhotoContributions";
import AdminCatalog from "./AdminCatalog";
import { useApp, useResource, Resource } from "../App";
import { ExternalLink, Maximize2 } from "lucide-react";
import { Empty, Modal, Pager } from "../components";
import AdminCatalogChanges from "./AdminCatalogChanges";
import VehicleImage from "../VehicleImage";
import {
  request,
  statuses,
  imageUrl,
  readImage,
  details,
  variantDetails,
} from "../lib";
import AiFeatures, { ScanNotice } from "./AiFeatures";
const AUDIT_PAGE = 20;
const auditActions = {
  "verification.review": "Doğrulama talebi incelendi",
  "photo.review": "Fotoğraf katkısı incelendi",
  "photo.remove": "Fotoğraf kaldırıldı",
  "photo.correct": "Fotoğraf başka çeşide taşındı",
  "catalog.model.create": "Araç modeli oluşturuldu",
  "catalog.variant.create": "Kataloğa çeşit eklendi",
  "problem.resolve": "Teknik sorun bildirimi sonuçlandırıldı",
  "missing-vehicle.review": "Eksik araç bildirimi sonuçlandırıldı",
  "scan.view": "Üye taraması görüntülendi",
  "catalog.change.review": "Bilgi düzeltme önerisi incelendi",
  "photo.correct.request": "Fotoğraf taşıma işlemi başlatıldı",
  "photo.correct.result": "Fotoğraf taşıma işlemi sonuçlandı",
};
const reportReasons = {
  Inappropriate: "Uygunsuz içerik",
  PersonalData: "Kişisel veri",
  WrongVehicle: "Yanlış araç",
  LowQuality: "Düşük kalite",
  Copyright: "Telif hakkı",
  Other: "Diğer",
};
export default function Requests({ admin = false }) {
  useHCTranslation(["common","requests"]);

  const { session, revision, busy } = useApp();
  const can = (permission) =>
    admin && (session.owner || session.permissions?.includes(permission));
  const reviews = !admin || can("ModerationReview");
  const [correction, setCorrection] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [selected, setSelected] = useState(null),
    [page, setPage] = useState(1),
    [statusFilter, setStatusFilter] = useState("");
  // Sections the account may not open are neither requested nor shown.
  const state = useResource(
      reviews
        ? (admin ? "/admin" : "") +
            "/verifications?page=" +
            page +
            "&status=" +
            statusFilter
        : "/session",
      revision,
    ),
    reports = useResource(
      can("ModerationReview") ? "/admin/photo-reports" : "/session",
      revision,
    ),
    [auditPage, setAuditPage] = useState(1),
    auditTop = useRef(null),
    audit = useResource(
      can("AuditRead")
        ? `/admin/audit?page=${auditPage}&pageSize=${AUDIT_PAGE}`
        : "/session",
      revision,
    );
  if (admin && !session.admin)
    return <p role="alert">{_t("m_46b85ff9")}</p>;
  return (
    <>
      {admin && <AdminBack />}
      <div className="page-heading">
        <div>
          <h1>
            {admin ? _t("m_2c492f77") : _t("m_96df701a")}
          </h1>
          <p>
            {admin
              ? _t("m_12b8df3c")
              : _t("m_5962bc97")}
          </p>
        </div>
      </div>
      {reviews && (
        <>
          <label className="status-filter">{_t("m_d82b5135")}<select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">{_t("m_2b1d504f")}</option>
              {[
                "Pending",
                "InReview",
                "AdditionalInformationRequired",
                "Approved",
                "Rejected",
                "Resolved",
              ].map((s) => (
                <option key={s} value={s}>
                  {_ui(statuses[s])}
                </option>
              ))}
            </select>
          </label>
          <Resource state={state}>
            {(d) =>
              d.length ? (
                <>
                  <div className="stack">
                    {d.map((r) => (
                      <button
                        className="request-card"
                        key={r.id}
                        onClick={() => setSelected(r.id)}
                      >
                        <div>
                          <strong>
                            {r.result?.ai?.features?.modelName ||
                              _t("m_ee7d4d75")}
                          </strong>
                          <p>
                            {r.description ||
                              _t("m_d904efa7")}
                          </p>
                          <small>
                            {new Date(r.created_at).toLocaleString(getCulture())}
                          </small>
                        </div>
                        <span className="status-badge">
                          {_ui(statuses[r.status])}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="pager">
                    <button
                      disabled={page <= 1}
                      onClick={() => setPage(page - 1)}
                    >{_t("m_2037d289")}</button>
                    <span>{page}</span>
                    <button
                      disabled={d.length < 24}
                      onClick={() => setPage(page + 1)}
                    >{_t("m_c2bc7132")}</button>
                  </div>
                </>
              ) : (
                <Empty
                  title={
                    statusFilter
                      ? _t("m_acb0e713")
                      : admin
                        ? _t("m_86ed213f")
                        : _t("m_04bce26e")
                  }
                  text={
                    admin
                      ? _t("m_dc743da2")
                      : _t("m_6a8d9e7d")
                  }
                  action={
                    !admin && (
                      <a className="button primary" href="#scan">{_t("m_9f0fbc9c")}</a>
                    )
                  }
                />
              )
            }
          </Resource>
        </>
      )}
      {removing && (
        <PhotoRemoval report={removing} close={() => setRemoving(null)} />
      )}
      {correction && (
        <PhotoCorrection id={correction} close={() => setCorrection(null)} />
      )}
      {selected && (
        <Review id={selected} admin={admin} close={() => setSelected(null)} />
      )}
      {admin && (
        <>
          {can("ModerationReview") && <PhotoContributions />}
          {can("CatalogManage") && (
            <>
              <AdminCatalogChanges />
              <AdminCatalog />
            </>
          )}
          {can("ModerationReview") && (
            <section>
              <h2>{_t("m_c29923f1")}</h2>
              <Resource state={reports}>
                {(d) =>
                  d.length ? (
                    <div className="report-grid">
                      {d.map((r) => (
                        <ReportCard
                          key={r.id}
                          report={r}
                          busy={busy}
                          onCorrect={() => setCorrection(r.photo_id)}
                          onRemove={() => setRemoving(r)}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="soft-empty">{_t("m_ff54aea7")}</p>
                  )
                }
              </Resource>
            </section>
          )}
          {can("AuditRead") && (
            <section>
              <h2 ref={auditTop}>{_t("m_03f38e15")}</h2>
              <Resource state={audit}>
                {(d) =>
                  d.items?.length ? (
                    <>
                      <ul className="audit-list">
                        {d.items.map((a) => (
                          <li key={a.id}>
                            <strong>
                              {auditActions[a.action] || a.action}
                            </strong>
                            <span className="audit-reason">
                              {a.reason || _t("m_ea0e7270")}
                            </span>
                            <small>
                              {a.admin_name || _t("m_36211850")} ·{" "}
                              {when(a.created_at)}
                            </small>
                          </li>
                        ))}
                      </ul>
                      <Pager
                        page={d.page}
                        total={Number(d.total)}
                        size={d.pageSize}
                        setPage={setAuditPage}
                        anchor={auditTop}
                      />
                    </>
                  ) : (
                    <p className="soft-empty">{_t("m_aafd4201")}</p>
                  )
                }
              </Resource>
            </section>
          )}
        </>
      )}
    </>
  );
}
const when = (value) =>
  value
    ? new Date(value).toLocaleString(getCulture(), {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Bilinmiyor";
// Users who have not signed in since names were recorded have no name yet.
const who = (name) => name || _t("m_e2fd264f");
function ReportCard({ report: r, busy, onCorrect, onRemove }) {
  useHCTranslation(["common","requests"]);

  const live = r.status === "Approved";
  const [zoom, setZoom] = useState(false);
  return (
    <article className="panel report-card">
      {zoom && (
        <Modal
          wide
          title={r.catalog?.title || _t("m_108615a4")}
          close={() => setZoom(false)}
        >
          <img
            className="report-zoom"
            src={"/api/v1/photos/" + r.photo_id}
            alt={_t("m_4f5df8b2")}
          />
        </Modal>
      )}
      <div className="report-photo">
        {live ? (
          <button
            type="button"
            className="report-photo-open"
            onClick={() => setZoom(true)}
            aria-label={_t("m_440319cd")}
            title={_t("m_6fa6dad7")}
          >
            <img
              src={"/api/v1/photos/" + r.photo_id}
              alt={_t("m_db4ae4e0")}
            />
            <Maximize2 size={16} aria-hidden="true" />
          </button>
        ) : (
          <span>{_t("m_d63bf4fd")}</span>
        )}
      </div>
      <div className="report-body">
        <div className="report-head">
          <h3>{reportReasons[r.reason] || r.reason}</h3>
          <span className="status-badge">{_ui(statuses[r.status])}</span>
        </div>
        {r.notes && <p className="report-notes">“{r.notes}”</p>}
        {r.variant_id && (
          <p className="report-vehicle">
            <a href={"#vehicle/" + r.variant_id}>
              {r.catalog?.title || _t("m_6a532143")}
            </a>
            <a
              className="icon-link"
              href={"/#vehicle/" + r.variant_id}
              target="_blank"
              rel="noopener"
              aria-label={_t("m_db3b0130")}
              title={_t("m_e88b51d2")}
            >
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </p>
        )}
        <dl className="report-meta">
          <div>
            <dt>{_t("m_bb629531")}</dt>
            <dd>{who(r.photo_owner_name)}</dd>
          </div>
          <div>
            <dt>{_t("m_ba0ef97e")}</dt>
            <dd>{when(r.photo_created_at)}</dd>
          </div>
          <div>
            <dt>{_t("m_1a8d1693")}</dt>
            <dd>
              {r.reviewed_at ? who(r.reviewer_name) : _t("m_963343e5")}
            </dd>
          </div>
          <div>
            <dt>{_t("m_19b08c4e")}</dt>
            <dd>{r.reviewed_at ? when(r.reviewed_at) : "—"}</dd>
          </div>
          <div>
            <dt>{_t("m_4a043549")}</dt>
            <dd>{who(r.reporter_name)}</dd>
          </div>
          <div>
            <dt>{_t("m_9bc99ae9")}</dt>
            <dd>{when(r.created_at)}</dd>
          </div>
        </dl>
        <div className="report-actions">
          {live && <button onClick={onCorrect}>{_t("m_f127a45a")}</button>}
          {r.status !== "Removed" && (
            <button className="danger" disabled={busy} onClick={onRemove}>{_t("m_587d2593")}</button>
          )}
        </div>
      </div>
    </article>
  );
}
function Review({ id, admin, close }) {
  useHCTranslation(["common","requests"]);

  const { revision, act, busy, open } = useApp();
  const state = useResource(
    (admin ? "/admin" : "") + "/verifications/" + id,
    revision,
  );
  const [term, setTerm] = useState(""),
    [search, setSearch] = useState(""),
    [variant, setVariant] = useState(null),
    [related, setRelated] = useState(undefined);
  const catalog = useResource(
    search ? "/catalog?pageSize=5&q=" + encodeURIComponent(search) : "/session",
  );
  return (
    <Modal title={_t("m_65fc1739")} close={close} wide>
      <Resource state={state}>
        {({ request: r, history, analyses = [] }) => (
          <>
            <span className="status-badge">{_ui(statuses[r.status])}</span>
            <p>{r.description}</p>
            {!r.photos.length && (
              <p className="muted">{_t("m_880403da")}</p>
            )}
            <div className="comparison">
              {r.photos.map((p, i) => (
                <img
                  key={i}
                  src={imageUrl(p)}
                  alt={_t("m_45c97aac", {p0: i + 1})}
                />
              ))}
            </div>
            <h3>{_t("m_f2b48889")}{" "}{r.result.ai.isMock && _t("m_bff03685")}</h3>
            <AiFeatures features={r.result.ai.features} />
            <h3>{_t("m_dca89caa")}</h3>
            <p>
              {r.result.ai.features.candidateSuggestions?.join(", ") ||
                _t("m_19878bd6")}
            </p>
            <h3>{_t("m_40a5fd74")}</h3>
            {!r.result.matches?.length && <p>{_t("m_ee1cdea0")}</p>}
            <div className="stack">
              {r.result.matches?.map((m) => (
                <button
                  key={m.variantId}
                  onClick={() => {
                    if (!admin) {
                      close();
                      open({ variant_id: m.variantId });
                      return;
                    }
                    setVariant({
                      id: m.variantId,
                      label: `${m.catalog.title} · ${m.catalog.release_year ?? _t("m_f621e557")} · ${m.catalog.body_color ?? _t("m_448613cd")} · ${m.catalog.wheel_types ?? _t("m_4a7daa12")}`,
                    });
                  }}
                >
                  {details(m.catalog.title, variantDetails(m.catalog))}
                  <small>
                    {m.score}{" "}{_t("m_a0243bc9")}{" "}{m.reasons.join(", ")}
                  </small>
                </button>
              ))}
            </div>
            <h3>{_t("m_3cdd01ac")}</h3>
            {analyses.length > 1 && (
              <details>
                <summary>{_t("m_d9aa4a14", {p0: analyses.length})}</summary>
                {analyses.map((a) => (
                  <PreviousAnalysis key={a.id} analysis={a} />
                ))}
              </details>
            )}
            <div className="stack">
              {history.map((h, i) => (
                <div className="panel" key={i}>
                  <strong>{_ui(statuses[h.status])}</strong>
                  <p>{h.notes}</p>
                  <small>
                    {new Date(h.created_at).toLocaleString(getCulture())}
                  </small>
                </div>
              ))}
            </div>
            {r.variant_id && (
              <button
                className="primary"
                onClick={() => {
                  close();
                  open(r);
                }}
              >{_t("m_ec2e39e3")}</button>
            )}
            {!admin &&
              ["Pending", "InReview", "AdditionalInformationRequired"].includes(
                r.status,
              ) && <Supplement requestData={r} close={close} />}
            {admin && (
              <>
                <h3>{_t("m_7a280fb8")}</h3>
                <form
                  className="actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setSearch(term);
                  }}
                >
                  <input
                    aria-label={_t("m_d33eb60b")}
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder={_t("m_79222eec")}
                  />
                  <button>{_t("m_9efb58a1")}</button>
                </form>
                {search && catalog.data?.items?.length === 0 && (
                  <p>{_t("m_f10b8afe")}</p>
                )}
                {search &&
                  catalog.data?.items?.map((i) => (
                    <button
                      className="full"
                      key={i.variant_id}
                      onClick={() =>
                        setVariant({
                          id: i.variant_id,
                          label: `${i.catalog.title} · ${i.catalog.release_year ?? _t("m_f621e557")} · ${i.catalog.body_color ?? _t("m_448613cd")} · ${i.catalog.wheel_types ?? _t("m_4a7daa12")}`,
                        })
                      }
                    >
                      {details(
                        i.catalog.title,
                        i.catalog.sku,
                        variantDetails(i.catalog),
                      )}
                    </button>
                  ))}
                <form
                  className="form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    if (
                      await act(
                        () =>
                          request(
                            "/admin/verifications/" + id,
                            {
                              status: f.get("status"),
                              notes: f.get("notes"),
                              variantId: variant?.id || r.variant_id,
                              version: r.version,
                              relatedId:
                                related === undefined ? r.related_id : related,
                            },
                            "PUT",
                          ),
                        _t("m_184cb90b"),
                      )
                    )
                      close();
                  }}
                >
                  <p>{_t("m_8ce16b32")}{" "}
                    {variant?.label ||
                      (r.variant_id
                        ? _t("m_297e3022")
                        : _t("m_36142516"))}
                  </p>
                  <RelatedRequests
                    excludeId={id}
                    value={related === undefined ? r.related_id : related}
                    onChange={setRelated}
                  />
                  <label>{_t("m_2727fa6a")}<select name="status">
                      <option value="InReview">{_t("m_0657f811")}</option>
                      <option value="AdditionalInformationRequired">{_t("m_73b02d2b")}</option>
                      <option value="Resolved">{_t("m_372dd3ba")}</option>
                      <option value="Rejected">{_t("m_03619c19")}</option>
                    </select>
                  </label>
                  <label>{_t("m_be1a07bd")}<textarea name="notes" required maxLength={4000} />
                  </label>
                  <button className="primary" disabled={busy}>{_t("m_6b8867b2")}</button>
                </form>
              </>
            )}
          </>
        )}
      </Resource>
    </Modal>
  );
}

function PreviousAnalysis({ analysis }) {
  useHCTranslation(["common","requests"]);

  const [show, setShow] = useState(false);
  return (
    <details onToggle={(e) => setShow(e.currentTarget.open)}>
      <summary>
        {new Date(analysis.created_at).toLocaleString(getCulture())} ·{" "}
        {analysis.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz"}
      </summary>
      {show && <AnalysisPhotos id={analysis.id} />}
    </details>
  );
}
function AnalysisPhotos({ id }) {
  useHCTranslation(["common","requests"]);

  const state = useResource("/recognitions/" + id);
  return (
    <Resource state={state}>
      {(a) => (
        <>
          <div className="comparison">
            {a.photos.map((p, i) => (
              <img
                src={imageUrl(p)}
                alt={_t("m_42fe33a3", {p0: i + 1})}
                key={i}
              />
            ))}
          </div>
          <AiFeatures features={a.result?.ai?.features} />
        </>
      )}
    </Resource>
  );
}
function Supplement({ requestData: r, close }) {
  useHCTranslation(["common","requests"]);

  const { act, busy, notify } = useApp();
  const [images, setImages] = useState([]);
  return (
    <details className="panel">
      <summary>{_t("m_f3105a47")}</summary>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const description = f.get("description");
          const sent = await act(async () => {
            let analysisId = r.analysis_id;
            if (images.length) {
              const a = await request("/recognitions", {
                scanType: r.scan_type,
                images,
                aiConsent: true,
              });
              analysisId = a.id;
            }
            await request(`/verifications/${r.id}/supplements`, {
              analysisId,
              description,
              version: r.version,
            });
          }, _t("m_809ea99c"));
          if (sent) close();
        }}
      >
        <label>{_t("m_4675ede7")}<input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={async (e) => {
              try {
                const selected = await Promise.all(
                  [...e.target.files].slice(0, 4).map(readImage),
                );
                setImages(selected);
              } catch (err) {
                notify(err.message);
              }
            }}
          />
        </label>
        <div className="comparison">
          {images.map((p, i) => (
            <img src={imageUrl(p)} alt={_t("m_5fcf2fc5", {p0: i + 1})} key={i} />
          ))}
        </div>
        <label>{_t("m_3ed27d84")}<textarea name="description" required maxLength={4000} />
        </label>
        {images.length > 0 && (
          <label className="checkbox">
            <input type="checkbox" required />{_t("m_ca12b93a")}<ScanNotice />
          </label>
        )}
        <button className="primary" disabled={busy}>{_t("m_ee708392")}</button>
      </form>
    </details>
  );
}
// Removal asks for an optional reason in the site's own dialog.
function PhotoRemoval({ report, close }) {
  useHCTranslation(["common","requests"]);

  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  return (
    <Modal title={_t("m_587d2593")} close={close}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await act(
              () =>
                request(
                  "/admin/photos/" + report.photo_id,
                  { reason: reason.trim() || null },
                  "DELETE",
                ),
              _t("m_ee643863"),
            )
          )
            close();
        }}
      >
        <p>
          {report.catalog?.title ? (
            <strong>{report.catalog.title}</strong>
          ) : null}
          {report.catalog?.title ? " · " : ""}{_t("m_e7b123cc")}</p>
        <label>{_t("m_e862995f")}<textarea
            value={reason}
            maxLength={1000}
            onChange={(e) => setReason(e.target.value)}
            placeholder={_t("m_a06c58d1")}
          />
        </label>
        <div className="actions modal-actions">
          <button type="button" onClick={close}>{_t("m_5ad62e9f")}</button>
          <button className="danger" disabled={busy}>{_t("m_587d2593")}</button>
        </div>
      </form>
    </Modal>
  );
}
function PhotoCorrection({ id, close }) {
  useHCTranslation(["common","requests"]);

  const { act, busy } = useApp();
  const [q, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState(null);
  const state = useResource(
    search ? "/catalog?pageSize=5&q=" + encodeURIComponent(search) : "/session",
  );
  return (
    <Modal title={_t("m_4ccd6229")} close={close}>
      <p>{_t("m_30b7deda")}</p>
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q);
        }}
      >
        <input
          aria-label={_t("m_9c6bcf45")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={_t("m_79222eec")}
        />
        <button>{_t("m_9efb58a1")}</button>
      </form>
      {search && (
        <Resource state={state}>
          {(d) => (
            <div className="stack">
              {d.items?.length === 0 && <p>{_t("m_f10b8afe")}</p>}
              {d.items?.map((i) => (
                <div
                  className={
                    "correction-option" +
                    (selected?.variant_id === i.variant_id ? " selected" : "")
                  }
                  key={i.variant_id}
                >
                  <button
                    className="correction-pick"
                    onClick={() => setSelected(i)}
                    aria-pressed={selected?.variant_id === i.variant_id}
                  >
                    <span className="correction-thumb">
                      <VehicleImage item={i} />
                    </span>
                    <span>
                      <strong>{i.catalog.title}</strong>
                      <small>
                        {i.catalog.release_year ?? _t("m_f621e557")} ·{" "}
                        {i.catalog.body_color ?? _t("m_448613cd")} ·{" "}
                        {i.catalog.wheel_types ?? _t("m_4a7daa12")}
                      </small>
                    </span>
                  </button>
                  <a
                    className="button icon-button"
                    href={"/#vehicle/" + i.variant_id}
                    target="_blank"
                    rel="noopener"
                    aria-label={_t("m_1fb8b798", {p0: i.catalog.title})}
                    title={_t("m_e88b51d2")}
                  >
                    <ExternalLink size={17} aria-hidden="true" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </Resource>
      )}
      {selected && (
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (
              await act(
                () =>
                  request(
                    "/admin/photos/" + id + "/variant",
                    { variantId: selected.variant_id, reason: f.get("reason") },
                    "PUT",
                  ),
                _t("m_86958044"),
              )
            )
              close();
          }}
        >
          <p>{_t("m_84e9ad0a")}{" "}
            {details(selected.catalog.title, variantDetails(selected.catalog))}
          </p>
          <label>{_t("m_3d305018")}<textarea required name="reason" maxLength={1000} />
          </label>
          <button className="primary" disabled={busy}>{_t("m_b6096f34")}</button>
        </form>
      )}
    </Modal>
  );
}
function RelatedRequests({ excludeId, value, onChange }) {
  useHCTranslation(["common","requests"]);

  const [q, setQ] = useState(""),
    [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(q), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const state = useResource(
    "/admin/verifications/options?q=" + encodeURIComponent(term),
  );
  const options = (state.data || []).filter((r) => r.id !== excludeId);
  return (
    <fieldset>
      <legend>{_t("m_c64bedff")}</legend>
      <p className="muted">{_t("m_00b168cb")}</p>
      <label>{_t("m_b10935f0")}<input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={160}
          placeholder={_t("m_69adba7c")}
        />
      </label>
      <label>{_t("m_d47dc81e")}<select
          value={value || ""}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">{_t("m_9adf68a0")}</option>
          {value && !options.some((o) => o.id === value) && (
            <option value={value}>{_t("m_1bff66ad")}</option>
          )}
          {options.map((r) => (
            <option key={r.id} value={r.id}>
              {r.model_name || _t("m_ee7d4d75")} ·{" "}
              {r.description?.slice(0, 60) || _t("m_94936bd1")} ·{" "}
              {_ui(statuses[r.status])} ·{" "}
              {new Date(r.created_at).toLocaleDateString(getCulture())}
            </option>
          ))}
        </select>
      </label>
      {state.error && <p role="alert">{state.error}</p>}
    </fieldset>
  );
}
