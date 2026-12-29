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
    return <p role="alert">Bu alan için yönetici yetkisi gerekir.</p>;
  return (
    <>
      {admin && <AdminBack />}
      <div className="page-heading">
        <div>
          <h1>
            {admin ? "Araç ve fotoğraf doğrulama" : "Doğrulama Taleplerim"}
          </h1>
          <p>
            {admin
              ? "Yapay zekâ tahminleri ve katalog eşleşmeleri ayrı incelenir."
              : "Sonuçlandığında bildirim alırsın. Koleksiyonuna sen eklersin."}
          </p>
        </div>
      </div>
      {reviews && (
        <>
          <label className="status-filter">
            Talep durumu
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tüm talepler</option>
              {[
                "Pending",
                "InReview",
                "AdditionalInformationRequired",
                "Approved",
                "Rejected",
                "Resolved",
              ].map((s) => (
                <option key={s} value={s}>
                  {statuses[s]}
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
                              "Tanımlanamayan araç"}
                          </strong>
                          <p>
                            {r.description ||
                              "Kullanıcı adaylardan hiçbirini seçmedi."}
                          </p>
                          <small>
                            {new Date(r.created_at).toLocaleString("tr-TR")}
                          </small>
                        </div>
                        <span className="status-badge">
                          {statuses[r.status]}
                        </span>
                      </button>
                    ))}
                  </div>
                  <div className="pager">
                    <button
                      disabled={page <= 1}
                      onClick={() => setPage(page - 1)}
                    >
                      Önceki
                    </button>
                    <span>{page}</span>
                    <button
                      disabled={d.length < 24}
                      onClick={() => setPage(page + 1)}
                    >
                      Sonraki
                    </button>
                  </div>
                </>
              ) : (
                <Empty
                  title={
                    statusFilter
                      ? "Bu durumda talep yok."
                      : admin
                        ? "Bekleyen talep yok."
                        : "Henüz doğrulama talebin yok."
                  }
                  text={
                    admin
                      ? "Kullanıcıların gönderdiği doğrulama talepleri burada görünür."
                      : "Eşleşmeyen araçların için tarama sonucundan doğrulama talebi oluşturabilirsin."
                  }
                  action={
                    !admin && (
                      <a className="button primary" href="#scan">
                        Araç Tara
                      </a>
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
              <h2>Fotoğraf Şikâyetleri</h2>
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
                    <p className="soft-empty">Şikâyet bulunmuyor.</p>
                  )
                }
              </Resource>
            </section>
          )}
          {can("AuditRead") && (
            <section>
              <h2 ref={auditTop}>İşlem Geçmişi</h2>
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
                              {a.reason || "Gerekçe yok"}
                            </span>
                            <small>
                              {a.admin_name || "Yönetici"} ·{" "}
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
                    <p className="soft-empty">Henüz yönetici işlemi yok.</p>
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
    ? new Date(value).toLocaleString("tr-TR", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "Bilinmiyor";
// Users who have not signed in since names were recorded have no name yet.
const who = (name) => name || "Adı kayıtlı değil";
function ReportCard({ report: r, busy, onCorrect, onRemove }) {
  const live = r.status === "Approved";
  const [zoom, setZoom] = useState(false);
  return (
    <article className="panel report-card">
      {zoom && (
        <Modal
          wide
          title={r.catalog?.title || "Şikâyet edilen fotoğraf"}
          close={() => setZoom(false)}
        >
          <img
            className="report-zoom"
            src={"/api/v1/photos/" + r.photo_id}
            alt="Şikâyet edilen katalog fotoğrafı, büyük boy"
          />
        </Modal>
      )}
      <div className="report-photo">
        {live ? (
          <button
            type="button"
            className="report-photo-open"
            onClick={() => setZoom(true)}
            aria-label="Fotoğrafı büyüt"
            title="Büyütmek için tıkla"
          >
            <img
              src={"/api/v1/photos/" + r.photo_id}
              alt="Şikâyet edilen katalog fotoğrafı"
            />
            <Maximize2 size={16} aria-hidden="true" />
          </button>
        ) : (
          <span>Fotoğraf yayında değil</span>
        )}
      </div>
      <div className="report-body">
        <div className="report-head">
          <h3>{reportReasons[r.reason] || r.reason}</h3>
          <span className="status-badge">{statuses[r.status]}</span>
        </div>
        {r.notes && <p className="report-notes">“{r.notes}”</p>}
        {r.variant_id && (
          <p className="report-vehicle">
            <a href={"#vehicle/" + r.variant_id}>
              {r.catalog?.title || "Araç detayları"}
            </a>
            <a
              className="icon-link"
              href={"/#vehicle/" + r.variant_id}
              target="_blank"
              rel="noopener"
              aria-label="Aracı yeni sekmede aç"
              title="Yeni sekmede aç"
            >
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </p>
        )}
        <dl className="report-meta">
          <div>
            <dt>Fotoğrafı ekleyen</dt>
            <dd>{who(r.photo_owner_name)}</dd>
          </div>
          <div>
            <dt>Eklenme</dt>
            <dd>{when(r.photo_created_at)}</dd>
          </div>
          <div>
            <dt>Onaylayan</dt>
            <dd>
              {r.reviewed_at ? who(r.reviewer_name) : "Henüz incelenmedi"}
            </dd>
          </div>
          <div>
            <dt>Onay</dt>
            <dd>{r.reviewed_at ? when(r.reviewed_at) : "—"}</dd>
          </div>
          <div>
            <dt>Şikâyet eden</dt>
            <dd>{who(r.reporter_name)}</dd>
          </div>
          <div>
            <dt>Şikâyet</dt>
            <dd>{when(r.created_at)}</dd>
          </div>
        </dl>
        <div className="report-actions">
          {live && <button onClick={onCorrect}>Doğru Çeşide Taşı</button>}
          {r.status !== "Removed" && (
            <button className="danger" disabled={busy} onClick={onRemove}>
              Fotoğrafı Kaldır
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
function Review({ id, admin, close }) {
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
    <Modal title="Araç Doğrulama Talebi" close={close} wide>
      <Resource state={state}>
        {({ request: r, history, analyses = [] }) => (
          <>
            <span className="status-badge">{statuses[r.status]}</span>
            <p>{r.description}</p>
            {!r.photos.length && (
              <p className="muted">Saklama süresi dolan fotoğraflar silindi.</p>
            )}
            <div className="comparison">
              {r.photos.map((p, i) => (
                <img
                  key={i}
                  src={imageUrl(p)}
                  alt={"Kullanıcının yüklediği fotoğraf " + (i + 1)}
                />
              ))}
            </div>
            <h3>Yapay zekânın gözlemleri {r.result.ai.isMock && "· Demo"}</h3>
            <AiFeatures features={r.result.ai.features} />
            <h3>Gemini aday önerileri (doğrulanmış katalog değildir)</h3>
            <p>
              {r.result.ai.features.candidateSuggestions?.join(", ") ||
                "Öneri yok."}
            </p>
            <h3>Katalog eşleşmeleri</h3>
            {!r.result.matches?.length && <p>Eşleşen katalog kaydı yok.</p>}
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
                      label: `${m.catalog.title} · ${m.catalog.release_year ?? "Yıl bilinmiyor"} · ${m.catalog.body_color ?? "Renk bilinmiyor"} · ${m.catalog.wheel_types ?? "Jant bilinmiyor"}`,
                    });
                  }}
                >
                  {details(m.catalog.title, variantDetails(m.catalog))}
                  <small>
                    {m.score} puan: {m.reasons.join(", ")}
                  </small>
                </button>
              ))}
            </div>
            <h3>Talep geçmişi</h3>
            {analyses.length > 1 && (
              <details>
                <summary>Önceki analizler ({analyses.length})</summary>
                {analyses.map((a) => (
                  <PreviousAnalysis key={a.id} analysis={a} />
                ))}
              </details>
            )}
            <div className="stack">
              {history.map((h, i) => (
                <div className="panel" key={i}>
                  <strong>{statuses[h.status]}</strong>
                  <p>{h.notes}</p>
                  <small>
                    {new Date(h.created_at).toLocaleString("tr-TR")}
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
              >
                Eşleştirilen Aracı Gör
              </button>
            )}
            {!admin &&
              ["Pending", "InReview", "AdditionalInformationRequired"].includes(
                r.status,
              ) && <Supplement requestData={r} close={close} />}
            {admin && (
              <>
                <h3>Doğru katalog çeşidini bul</h3>
                <form
                  className="actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setSearch(term);
                  }}
                >
                  <input
                    aria-label="Admin katalog araması"
                    value={term}
                    onChange={(e) => setTerm(e.target.value)}
                    placeholder="Model veya ürün kodu"
                  />
                  <button>Ara</button>
                </form>
                {search && catalog.data?.items?.length === 0 && (
                  <p>Bu aramaya uygun araç yok.</p>
                )}
                {search &&
                  catalog.data?.items?.map((i) => (
                    <button
                      className="full"
                      key={i.variant_id}
                      onClick={() =>
                        setVariant({
                          id: i.variant_id,
                          label: `${i.catalog.title} · ${i.catalog.release_year ?? "Yıl bilinmiyor"} · ${i.catalog.body_color ?? "Renk bilinmiyor"} · ${i.catalog.wheel_types ?? "Jant bilinmiyor"}`,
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
                        "Talep güncellendi; kullanıcıya bildirim gönderildi.",
                      )
                    )
                      close();
                  }}
                >
                  <p>
                    Seçilen çeşit:{" "}
                    {variant?.label ||
                      (r.variant_id
                        ? "Daha önce eşleştirilmiş çeşit"
                        : "Seçilmedi")}
                  </p>
                  <RelatedRequests
                    excludeId={id}
                    value={related === undefined ? r.related_id : related}
                    onChange={setRelated}
                  />
                  <label>
                    İşlem
                    <select name="status">
                      <option value="InReview">İncelemeye Al</option>
                      <option value="AdditionalInformationRequired">
                        Ek Fotoğraf / Açıklama İste
                      </option>
                      <option value="Resolved">
                        Çeşitle Eşleştir ve Sonuçlandır
                      </option>
                      <option value="Rejected">Reddet</option>
                    </select>
                  </label>
                  <label>
                    Yönetici açıklaması
                    <textarea name="notes" required maxLength={4000} />
                  </label>
                  <button className="primary" disabled={busy}>
                    Talebi Güncelle
                  </button>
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
  const [show, setShow] = useState(false);
  return (
    <details onToggle={(e) => setShow(e.currentTarget.open)}>
      <summary>
        {new Date(analysis.created_at).toLocaleString("tr-TR")} ·{" "}
        {analysis.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz"}
      </summary>
      {show && <AnalysisPhotos id={analysis.id} />}
    </details>
  );
}
function AnalysisPhotos({ id }) {
  const state = useResource("/recognitions/" + id);
  return (
    <Resource state={state}>
      {(a) => (
        <>
          <div className="comparison">
            {a.photos.map((p, i) => (
              <img
                src={imageUrl(p)}
                alt={"Önceki analiz fotoğrafı " + (i + 1)}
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
  const { act, busy, notify } = useApp();
  const [images, setImages] = useState([]);
  return (
    <details className="panel">
      <summary>Bu Talebe Ek Fotoğraf / Açıklama Gönder</summary>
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
          }, "Ek bilgi aynı talebe eklendi.");
          if (sent) close();
        }}
      >
        <label>
          Ek fotoğraflar (isteğe bağlı)
          <input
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
            <img src={imageUrl(p)} alt={"Ek fotoğraf " + (i + 1)} key={i} />
          ))}
        </div>
        <label>
          Açıklama
          <textarea name="description" required maxLength={4000} />
        </label>
        {images.length > 0 && (
          <label className="checkbox">
            <input type="checkbox" required />
            Ek fotoğrafların Google Gemini'ye gönderilmesine izin veriyorum.
            <ScanNotice />
          </label>
        )}
        <button className="primary" disabled={busy}>
          Aynı Talebe Ekle
        </button>
      </form>
    </details>
  );
}
// Removal asks for an optional reason in the site's own dialog.
function PhotoRemoval({ report, close }) {
  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  return (
    <Modal title="Fotoğrafı Kaldır" close={close}>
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
              "Fotoğraf yayından kaldırıldı.",
            )
          )
            close();
        }}
      >
        <p>
          {report.catalog?.title ? (
            <strong>{report.catalog.title}</strong>
          ) : null}
          {report.catalog?.title ? " · " : ""}Fotoğraf yayından kaldırılır ve
          katalogda artık görünmez.
        </p>
        <label>
          Kaldırma gerekçesi (isteğe bağlı)
          <textarea
            value={reason}
            maxLength={1000}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Örneğin: Görsel bu araca ait değil."
          />
        </label>
        <div className="actions modal-actions">
          <button type="button" onClick={close}>
            Vazgeç
          </button>
          <button className="danger" disabled={busy}>
            Fotoğrafı Kaldır
          </button>
        </div>
      </form>
    </Modal>
  );
}
function PhotoCorrection({ id, close }) {
  const { act, busy } = useApp();
  const [q, setQ] = useState(""),
    [search, setSearch] = useState(""),
    [selected, setSelected] = useState(null);
  const state = useResource(
    search ? "/catalog?pageSize=5&q=" + encodeURIComponent(search) : "/session",
  );
  return (
    <Modal title="Fotoğrafı Doğru Çeşide Taşı" close={close}>
      <p>
        Hedef çeşit için yeniden yapay zekâ kontrolü yapılır. Doğrulanamayan
        fotoğraf yayımlanmaz.
      </p>
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(q);
        }}
      >
        <input
          aria-label="Taşınacak çeşidi ara"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Model veya ürün kodu"
        />
        <button>Ara</button>
      </form>
      {search && (
        <Resource state={state}>
          {(d) => (
            <div className="stack">
              {d.items?.length === 0 && <p>Bu aramaya uygun araç yok.</p>}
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
                        {i.catalog.release_year ?? "Yıl bilinmiyor"} ·{" "}
                        {i.catalog.body_color ?? "Renk bilinmiyor"} ·{" "}
                        {i.catalog.wheel_types ?? "Jant bilinmiyor"}
                      </small>
                    </span>
                  </button>
                  <a
                    className="button icon-button"
                    href={"/#vehicle/" + i.variant_id}
                    target="_blank"
                    rel="noopener"
                    aria-label={i.catalog.title + " yeni sekmede aç"}
                    title="Yeni sekmede aç"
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
                "Düzeltme analizi tamamlandı.",
              )
            )
              close();
          }}
        >
          <p>
            Seçilen:{" "}
            {details(selected.catalog.title, variantDetails(selected.catalog))}
          </p>
          <label>
            Düzeltme gerekçesi
            <textarea required name="reason" maxLength={1000} />
          </label>
          <button className="primary" disabled={busy}>
            Çeşidi Değiştir ve Yeniden Doğrula
          </button>
        </form>
      )}
    </Modal>
  );
}
function RelatedRequests({ excludeId, value, onChange }) {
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
      <legend>İlişkili Talep (isteğe bağlı)</legend>
      <p className="muted">
        Aynı araca ait olabilecek talepleri ilişkilendirebilirsin. Kayıtlar veya
        araç çeşitleri birleştirilmez.
      </p>
      <label>
        İlişkili talep ara
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={160}
          placeholder="Model veya açıklama ara"
        />
      </label>
      <label>
        İlişkilendirilecek talep
        <select
          value={value || ""}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">İlişkilendirme yok</option>
          {value && !options.some((o) => o.id === value) && (
            <option value={value}>Mevcut ilişkili talep</option>
          )}
          {options.map((r) => (
            <option key={r.id} value={r.id}>
              {r.model_name || "Tanımlanamayan araç"} ·{" "}
              {r.description?.slice(0, 60) || "Açıklama yok"} ·{" "}
              {statuses[r.status]} ·{" "}
              {new Date(r.created_at).toLocaleDateString("tr-TR")}
            </option>
          ))}
        </select>
      </label>
      {state.error && <p role="alert">{state.error}</p>}
    </fieldset>
  );
}
