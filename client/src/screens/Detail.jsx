import { t as _t, ui as _ui, metadata } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  Camera,
  Car,
  Check,
  PencilLine,
  Plus,
  ArrowUpRight,
} from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import AdSlot from "../AdSlot";
import VehicleGallery from "./VehicleGallery";
import { ColorDot, Modal } from "../components";
import {
  request,
  addCollectionWithGarages,
  defaultInstance,
  LAST_CATALOG,
  VEHICLE_RETURN,
} from "../lib";
import { InstanceForm } from "./Collection";
import { GarageQuickPick } from "./AccountMenu";
import PhotoContribution from "./PhotoContribution";
import CatalogChangeRequest from "./CatalogChangeRequest";
import { SPEC_GROUPS } from "../catalogFields";
import SeriesRelated, { seriesHref, seriesScope } from "./SeriesRelated";
// "In my collection" badge on the title row; the tooltip explains it and links to the copies.
function OwnedBadge({ item }) {
  useHCTranslation(["common","detail"]);

  const copies = Number(item.owned_copies) || 0;
  const text =
    copies > 0
      ? _t("m_31a5fda2", {p0: copies})
      : _t("m_96305168");
  return (
    <a
      className="owned-badge"
      href={"#collection?q=" + encodeURIComponent(item.catalog.title || "")}
      aria-describedby="owned-badge-tip"
    >
      <Check size={15} aria-hidden="true" />{_t("m_49d48704")}{copies > 1 ? ` · ${copies}` : ""}
      <span role="tooltip" id="owned-badge-tip">
        {text}
      </span>
    </a>
  );
}
export default function Detail({ id }) {
  useHCTranslation(["common","detail"]);

  const {
      session,
      revision,
      chooseList,
      act,
      notify,
      busy,
      comparisonIds,
      toggleComparison,
    } = useApp(),
    state = useResource("/catalog/" + id, revision);
  const [add, setAdd] = useState(false),
    [addSpaces, setAddSpaces] = useState([]),
    [contribute, setContribute] = useState(false),
    [report, setReport] = useState(false),
    [suggest, setSuggest] = useState(false);
  // Own garages, loaded only while the "Koleksiyonuma Ekle" modal is open.
  const spaces = useResource(
    add && session?.authenticated ? "/community/spaces?page=1" : "/session",
    revision,
  );
  function openAdd() {
    setAddSpaces([]);
    setAdd(true);
  }
  return (
    <Resource state={state}>
      {(item) => {
        const c = item.catalog;
        return (
          <>
            {(() => {
              let back = null;
              try {
                back = JSON.parse(sessionStorage.getItem(VEHICLE_RETURN));
              } catch {}
              const hasReturn =
                back?.variant?.toLowerCase() === String(id).toLowerCase();
              return (
                <a
                  href={
                    hasReturn
                      ? back.href
                      : sessionStorage.getItem(LAST_CATALOG) || "#catalog"
                  }
                  className="back-link"
                >
                  <ArrowLeft size={16} aria-hidden="true" />{" "}
                  {hasReturn ? back.kind === "series" ? _t("seriesNavigation.back") : back.label : _t("m_99d0011f")}
                </a>
              );
            })()}
            <div className="detail-layout">
              <div className="detail-media">
                <VehicleGallery
                  key={item.variant_id}
                  item={item}
                  onReport={setReport}
                />
                <div className="detail-helpers">
                  <aside className="detail-contribute">
                    <Camera size={20} aria-hidden="true" />
                    <div>
                      <strong>{_t("m_5f362d78")}</strong>
                      {item.contribution_reserved ? (
                        <p>{_t("m_71c405de")}</p>
                      ) : (
                        <>
                          <p>{_t("m_cc891d28")}</p>
                          <button onClick={() => setContribute(true)}>{_t("m_63bb99c8")}</button>
                        </>
                      )}
                    </div>
                  </aside>
                  <aside className="detail-contribute">
                    <PencilLine size={20} aria-hidden="true" />
                    <div>
                      <strong>{_t("m_8a56ff18")}</strong>
                      {item.change_pending ? (
                        <p>{_t("m_6cae179e")}</p>
                      ) : (
                        <>
                          <p>{_t("m_188ea19e")}</p>
                          <button onClick={() => setSuggest(true)}>{_t("m_481c2ba6")}</button>
                        </>
                      )}
                    </div>
                  </aside>
                </div>
              </div>
              <section className="detail-info">
                <p className="detail-origin">
                  {[c.oem, c.release_year].filter(Boolean).join(", ") ||
                    _t("m_b0bc6732")}
                </p>
                <div className="detail-title">
                  <h1>{c.title}</h1>
                  {item.owned && <OwnedBadge item={item} />}
                </div>
                <div className="detail-chips">
                  {typeof c.series_name === "string" && c.series_name.trim() && <a className="detail-series-link" href={seriesHref(c)} aria-label={_t("seriesNavigation.visit", {series: c.series_name})}>{c.series_name}<ArrowUpRight size={15} aria-hidden="true"/></a>}
                  {c.body_color && (
                    <span className="vehicle-color">
                      <ColorDot name={c.body_color} />
                      {c.body_color}
                    </span>
                  )}
                  {c.scale && <span>{c.scale}</span>}
                  {c.rarity && <span className="chip-gold">{c.rarity}</span>}
                </div>
                <div className="detail-actions">
                  <button className="primary" onClick={openAdd}>
                    <Car size={18} aria-hidden="true" />
                    {item.owned
                      ? _t("m_096a9934")
                      : _t("m_e3300f5d")}
                  </button>
                  <button onClick={() => chooseList(item)}>
                    <Plus size={18} aria-hidden="true" />{_t("m_b530f451")}</button>
                  <button
                    className="icon-button compare-toggle"
                    aria-pressed={comparisonIds.includes(id)}
                    onClick={() => toggleComparison(id)}
                    aria-label={_t("m_2bcef55a")}
                    title={
                      comparisonIds.includes(id)
                        ? _t("m_f8658355")
                        : _t("m_fdff6b0d")
                    }
                  >
                    <ArrowLeftRight size={18} aria-hidden="true" />
                  </button>
                </div>
                <p>
                  <a
                    href={`/tr/cars/v/v-${id.replaceAll("-", "").slice(0, 10)}`}
                  >{_t("m_2f8f1eff")}</a>
                </p>
                <div className="spec-panel">
                  {SPEC_GROUPS.map(([title, Icon, fields], g) => (
                    <section
                      className={"spec-group" + (g === 0 ? " spec-wide" : "")}
                      key={title}
                    >
                      <h2>
                        <Icon size={15} aria-hidden="true" />
                        {_ui(title)}
                      </h2>
                      <dl className="specs">
                        {fields
                          .filter(([, k]) => Object.hasOwn(c, k))
                          .map(([label, k]) => (
                            <div key={k}>
                              <dt>{_ui(label)}</dt>
                              <dd
                                className={
                                  c[k] == null || c[k] === "" ? "unknown" : ""
                                }
                              >
                                {c[k] === null
                                  ? _ui("Bilinmiyor")
                                  : c[k] === ""
                                    ? _t("m_b0c9b193")
                                    : metadata(k.includes("color")?"color":k==="segment"?"vehicle-type":"",c[k])}
                              </dd>
                            </div>
                          ))}
                      </dl>
                    </section>
                  ))}
                </div>
              </section>
            </div>
            <AdSlot placement="detail" />
            {session.authenticated && typeof c.series_name === "string" && c.series_name.trim() && <SeriesRelated key={seriesScope(c).toString()} catalog={c} currentId={item.variant_id}/>}
            {add && (
              <Modal
                title={
                  item.owned ? _t("m_2b7a92f5") : _t("m_e3300f5d")
                }
                close={() => setAdd(false)}
              >
                <InstanceForm
                  initial={defaultInstance}
                  submit={async (instance) => {
                    const chosen = addSpaces;
                    if (
                      await act(async () => {
                        notify(
                          await addCollectionWithGarages(
                            { variantId: id, instance, addCopy: item.owned },
                            chosen,
                          ),
                        );
                      })
                    )
                      setAdd(false);
                  }}
                  busy={busy}
                >
                  <GarageQuickPick
                    spaces={spaces.data?.items}
                    selected={addSpaces}
                    setSelected={setAddSpaces}
                  />
                </InstanceForm>
              </Modal>
            )}
            {suggest && (
              <CatalogChangeRequest
                variantId={id}
                catalog={c}
                close={() => setSuggest(false)}
              />
            )}
            {contribute && (
              <PhotoContribution
                catalog={c}
                variantId={id}
                close={() => setContribute(false)}
              />
            )}
            {report && (
              <Modal
                title={_t("m_272af07b")}
                close={() => setReport(false)}
              >
                <form
                  className="form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    if (
                      await act(
                        () =>
                          request(`/photos/${report}/reports`, {
                            reason: f.get("reason"),
                            notes: f.get("notes"),
                          }),
                        _t("m_95067f4e"),
                      )
                    )
                      setReport(false);
                  }}
                >
                  <label>{_t("m_c312191b")}<select name="reason">
                      {[
                        ["Inappropriate", _t("m_c981b292")],
                        ["PersonalData", _t("m_7eaf8c29")],
                        ["WrongVehicle", _t("m_9343a3c0")],
                        ["LowQuality", _t("m_177992c5")],
                        ["Copyright", _t("m_05a7ccd9")],
                        ["Other", _t("m_b28e5860")],
                      ].map(([v, t]) => (
                        <option value={v} key={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>{_t("m_3ed27d84")}<textarea name="notes" maxLength={1000} />
                  </label>
                  <button className="primary" disabled={busy}>{_t("m_206f7b30")}</button>
                </form>
              </Modal>
            )}
          </>
        );
      }}
    </Resource>
  );
}
