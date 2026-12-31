import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowLeftRight,
  Camera,
  Car,
  Check,
  PencilLine,
  Plus,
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
// "In my collection" badge on the title row; the tooltip explains it and links to the copies.
function OwnedBadge({ item }) {
  const copies = Number(item.owned_copies) || 0;
  const text =
    copies > 0
      ? `Bu çeşitten koleksiyonunda ${copies} fiziksel kopya var. Kopyalarını görmek için tıkla.`
      : "Bu çeşit koleksiyonunda. Görmek için tıkla.";
  return (
    <a
      className="owned-badge"
      href={"#collection?q=" + encodeURIComponent(item.catalog.title || "")}
      aria-describedby="owned-badge-tip"
    >
      <Check size={15} aria-hidden="true" />
      Koleksiyonumda{copies > 1 ? ` · ${copies}` : ""}
      <span role="tooltip" id="owned-badge-tip">
        {text}
      </span>
    </a>
  );
}
export default function Detail({ id }) {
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
              const fromGarage =
                back?.variant?.toLowerCase() === String(id).toLowerCase();
              return (
                <a
                  href={
                    fromGarage
                      ? back.href
                      : sessionStorage.getItem(LAST_CATALOG) || "#catalog"
                  }
                  className="back-link"
                >
                  <ArrowLeft size={16} aria-hidden="true" />{" "}
                  {fromGarage ? back.label : "Kataloğa dön"}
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
                      <strong>Bu aracın fotoğrafı sende var mı?</strong>
                      {item.contribution_reserved ? (
                        <p>
                          Bu araç için admin onayı bekleyen bir fotoğraf katkısı
                          var.
                        </p>
                      ) : (
                        <>
                          <p>
                            Fotoğrafın admin onayından sonra katalogda görünür.
                          </p>
                          <button onClick={() => setContribute(true)}>
                            Kendi Fotoğrafımla Kataloğa Katkıda Bulun
                          </button>
                        </>
                      )}
                    </div>
                  </aside>
                  <aside className="detail-contribute">
                    <PencilLine size={20} aria-hidden="true" />
                    <div>
                      <strong>Bilgilerde eksik ya da hata mı var?</strong>
                      {item.change_pending ? (
                        <p>
                          Bu araç için gönderdiğin düzeltme önerisi admin
                          onayında.
                        </p>
                      ) : (
                        <>
                          <p>
                            Bilinmeyen ya da yanlış alanlar için düzeltme öner.
                            Admin onayından sonra katalogda güncellenir.
                          </p>
                          <button onClick={() => setSuggest(true)}>
                            Bilgi Düzeltme Öner
                          </button>
                        </>
                      )}
                    </div>
                  </aside>
                </div>
              </div>
              <section className="detail-info">
                <p className="detail-origin">
                  {[c.oem, c.release_year].filter(Boolean).join(", ") ||
                    "Marka ve yıl bilinmiyor"}
                </p>
                <div className="detail-title">
                  <h1>{c.title}</h1>
                  {item.owned && <OwnedBadge item={item} />}
                </div>
                <div className="detail-chips">
                  {c.series_name && <span>{c.series_name}</span>}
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
                      ? "Yeni Fiziksel Kopya Ekle"
                      : "Koleksiyonuma Ekle"}
                  </button>
                  <button onClick={() => chooseList(item)}>
                    <Plus size={18} aria-hidden="true" />
                    Listeme Ekle
                  </button>
                  <button
                    className="icon-button compare-toggle"
                    aria-pressed={comparisonIds.includes(id)}
                    onClick={() => toggleComparison(id)}
                    aria-label="Karşılaştırma seçimi"
                    title={
                      comparisonIds.includes(id)
                        ? "Karşılaştırmadan çıkar"
                        : "Karşılaştırmaya ekle"
                    }
                  >
                    <ArrowLeftRight size={18} aria-hidden="true" />
                  </button>
                </div>
                <p>
                  <a
                    href={`/tr/cars/v/v-${id.replaceAll("-", "").slice(0, 10)}`}
                  >
                    Üye olmadan açılan sayfası
                  </a>
                </p>
                <div className="spec-panel">
                  {SPEC_GROUPS.map(([title, Icon, fields], g) => (
                    <section
                      className={"spec-group" + (g === 0 ? " spec-wide" : "")}
                      key={title}
                    >
                      <h2>
                        <Icon size={15} aria-hidden="true" />
                        {title}
                      </h2>
                      <dl className="specs">
                        {fields
                          .filter(([, k]) => Object.hasOwn(c, k))
                          .map(([label, k]) => (
                            <div key={k}>
                              <dt>{label}</dt>
                              <dd
                                className={
                                  c[k] == null || c[k] === "" ? "unknown" : ""
                                }
                              >
                                {c[k] === null
                                  ? "Bilinmiyor"
                                  : c[k] === ""
                                    ? "Boş"
                                    : c[k]}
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
            {add && (
              <Modal
                title={
                  item.owned ? "Yeni Fiziksel Kopya" : "Koleksiyonuma Ekle"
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
                title="Fotoğrafı Şikâyet Et"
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
                        "Şikâyetin kaydedildi.",
                      )
                    )
                      setReport(false);
                  }}
                >
                  <label>
                    Neden
                    <select name="reason">
                      {[
                        ["Inappropriate", "Uygunsuz içerik"],
                        ["PersonalData", "Kişisel veri"],
                        ["WrongVehicle", "Yanlış araç"],
                        ["LowQuality", "Düşük kalite"],
                        ["Copyright", "Telif hakkı"],
                        ["Other", "Diğer"],
                      ].map(([v, t]) => (
                        <option value={v} key={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Açıklama
                    <textarea name="notes" maxLength={1000} />
                  </label>
                  <button className="primary" disabled={busy}>
                    Şikâyeti Gönder
                  </button>
                </form>
              </Modal>
            )}
          </>
        );
      }}
    </Resource>
  );
}
