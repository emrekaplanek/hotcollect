import PostComposer from "./PostComposer";
import React, { useEffect, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import {
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { collectionStatChip, packagingLabels } from "../collectionFilters";
import VehicleImage from "../VehicleImage";
import { VehicleCard, Empty, Pager, Modal, usePageSize } from "../components";
import { request, defaultInstance, readImage, money } from "../lib";
import AdSlot from "../AdSlot";
import BulkCollection from "./BulkCollection";
import SavedFilters from "./SavedFilters";
import CollectionSeries from "./CollectionSeries";
// Catalog-style attribute filters, with choices taken from the user's own collection.
const ATTRIBUTE_FILTERS = [
  ["brand", "Marka", "oem"],
  ["year", "Çıkış yılı", "release_year"],
  ["series", "Seri", "series_name"],
  ["color", "Renk", "body_color"],
  ["type", "Araç kategorisi", "segment"],
];
const ATTRIBUTE_KEYS = [...ATTRIBUTE_FILTERS.map(([k]) => k), "model"];
const ATTRIBUTE_LABELS = {
  ...Object.fromEntries(ATTRIBUTE_FILTERS.map(([k, l]) => [k, l])),
  model: "Model",
};

export function InstanceForm({
  initial = defaultInstance,
  submit,
  busy,
  children,
}) {
  const [i, setI] = useState({ ...defaultInstance, ...initial });
  const change = (k, v) => setI((old) => ({ ...old, [k]: v }));
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(i);
      }}
    >
      <div className="form-grid">
        <label>
          Kondisyon
          <select
            value={i.condition}
            onChange={(e) => change("condition", e.target.value)}
          >
            {[
              ["Unknown", "Bilinmiyor"],
              ["Mint", "Kusursuz"],
              ["Good", "İyi"],
              ["Worn", "Yıpranmış"],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ambalaj
          <select
            value={i.packaging}
            onChange={(e) => change("packaging", e.target.value)}
          >
            {[
              ["Unknown", "Bilinmiyor"],
              ["Carded", "Kartonetli"],
              ["Loose", "Kartonetsiz"],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Alış fiyatı
          <input
            type="number"
            min="0"
            max="999999999999"
            step="0.01"
            inputMode="decimal"
            value={i.purchasePrice ?? ""}
            onChange={(e) =>
              change(
                "purchasePrice",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
            placeholder="Bilinmiyorsa boş bırak"
          />
        </label>
        <label>
          Para birimi
          <select
            value={i.currency}
            onChange={(e) => change("currency", e.target.value)}
          >
            {["TRY", "USD", "EUR", "GBP", "JPY"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Satın alma tarihi
          <input
            type="date"
            value={i.purchaseDate || ""}
            onChange={(e) => change("purchaseDate", e.target.value || null)}
          />
        </label>
      </div>
      <label>
        Kişisel not
        <textarea
          maxLength={4000}
          value={i.notes}
          onChange={(e) => change("notes", e.target.value)}
        />
      </label>
      {children}
      <button className="primary" disabled={busy}>
        {busy ? "Kaydediliyor…" : "Kaydet"}
      </button>
    </form>
  );
}
export default function Collection() {
  const { revision, open, chooseList, act, busy, notify, lists } = useApp();
  const initial = new URLSearchParams(location.hash.split("?")[1] || "");
  const [q, setQ] = useState(initial.get("q") || ""),
    [term, setTerm] = useState(initial.get("q") || ""),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = usePageSize(),
    [filters, setFilters] = useState(() =>
      Object.fromEntries(
        [...initial].filter(([k]) =>
          [
            "packaging",
            "rarity",
            "stat",
            "value",
            "missing",
            "scopeYear",
            "scopeSegment",
            ...ATTRIBUTE_KEYS,
          ].includes(k),
        ),
      ),
    ),
    [view, setView] = useState(
      initial.get("view") === "series" ? "series" : "cards",
    ),
    [selected, setSelected] = useState(null),
    [edit, setEdit] = useState(null),
    [drop, setDrop] = useState(null),
    [moving, setMoving] = useState(null),
    [drawer, setDrawer] = useState(false);
  const [share, setShare] = useState(null);
  const [selection, setSelection] = useState([]),
    [bulk, setBulk] = useState(null),
    [selectionMode, setSelectionMode] = useState(false);
  useEffect(() => {
    setSelection([]);
  }, [term, JSON.stringify(filters), page, pageSize, revision]);
  const facets = useResource("/collection/facets", revision);
  const activeAttributes = [...ATTRIBUTE_KEYS, "packaging", "rarity"].filter(
    (k) => filters[k],
  ).length;
  useEffect(() => {
    // Only a changed search resets paging; otherwise an early page click is undone.
    if (q === term) return;
    const t = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const changeFilter = (key, value) => {
    setFilters((old) => {
      const next = { ...old };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
    setPage(1);
  };
  const removeStat = () => {
    setFilters(
      ({ stat, value, missing, scopeYear, scopeSegment, ...rest }) => rest,
    );
    setPage(1);
  };
  const clearFilters = () => {
    setFilters({});
    setQ("");
    setTerm("");
    setPage(1);
  };
  useEffect(() => {
    const p = new URLSearchParams(filters);
    if (term) p.set("q", term);
    if (view === "series") p.set("view", "series");
    const hash = "#collection" + (p.size ? "?" + p : "");
    if (location.hash !== hash)
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search + hash,
      );
  }, [filters, term, view]);
  const chips = [
    ...(filters.packaging
      ? [
          {
            label: packagingLabels[filters.packaging] || filters.packaging,
            remove: () => changeFilter("packaging", ""),
          },
        ]
      : []),
    ...(filters.rarity
      ? [
          {
            label: filters.rarity === "rare" ? "Nadir araçlar" : filters.rarity,
            remove: () => changeFilter("rarity", ""),
          },
        ]
      : []),
    ...ATTRIBUTE_KEYS.filter((k) => filters[k]).map((k) => ({
      label: `${ATTRIBUTE_LABELS[k]}: ${filters[k]}`,
      remove: () => changeFilter(k, ""),
    })),
    ...(filters.stat
      ? [{ label: collectionStatChip(filters), remove: removeStat }]
      : []),
    ...(term
      ? [
          {
            label: "Arama: " + term,
            remove: () => {
              setQ("");
              setTerm("");
              setPage(1);
            },
          },
        ]
      : []),
  ];
  const state = useResource(
    "/collection?" +
      new URLSearchParams({ ...filters, q: term, page, pageSize }),
    revision,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Koleksiyonum</h1>
        </div>
        <div className="collection-heading-actions">
          <a className="button" href="#garage-settings">
            <Settings size={18} />
            Garaj ayarları
          </a>
          <a className="button primary" href="#catalog">
            + Araç Ekle
          </a>
        </div>
      </div>
      <div className="catalog-toolbar">
        <label className="search-field">
          <Search size={20} />
          <input
            aria-label="Koleksiyonumda ara"
            placeholder="Garajında ara…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button onClick={() => setDrawer(true)}>
          <SlidersHorizontal size={18} />
          Filtreler
          {activeAttributes > 0 && (
            <span className="filter-count">{activeAttributes}</span>
          )}
        </button>
        <button
          aria-pressed={selectionMode}
          onClick={() => {
            setSelectionMode((value) => !value);
            setSelection([]);
          }}
        >
          {selectionMode ? "Seçimi kapat" : "Toplu seçim"}
        </button>
        <div className="segmented">
          <button
            aria-pressed={view === "cards"}
            onClick={() => setView("cards")}
          >
            Kart
          </button>
          <button
            aria-pressed={view === "table"}
            onClick={() => setView("table")}
          >
            Liste
          </button>
          <button
            aria-pressed={view === "series"}
            onClick={() => {
              setView("series");
              setSelectionMode(false);
            }}
          >
            Serilerim
          </button>
        </div>
      </div>
      {view === "series" ? (
        <CollectionSeries showEmpty />
      ) : (
        <>
          <SavedFilters
            page="collection"
            query={new URLSearchParams({
              ...filters,
              ...(term ? { q: term } : {}),
            }).toString()}
          />
          {bulk && (
            <BulkCollection
              items={selection}
              mode={bulk}
              close={() => setBulk(null)}
              done={() => {
                setBulk(null);
                setSelection([]);
              }}
            />
          )}
          {chips.length > 0 && (
            <nav
              className="filter-chips collection-filter-chips"
              aria-label="Aktif koleksiyon filtreleri"
            >
              {chips.map((chip) => (
                <button
                  key={chip.label}
                  onClick={chip.remove}
                  aria-label={chip.label + " filtresini kaldır"}
                >
                  <span>{chip.label}</span>
                  <X size={16} aria-hidden="true" />
                </button>
              ))}
              <button onClick={clearFilters}>Tüm filtreleri temizle</button>
            </nav>
          )}
          <Resource state={state}>
            {(d) =>
              d.items.length ? (
                <>
                  {selectionMode && (
                    <div className="bulk-toolbar">
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          checked={selection.length === d.items.length}
                          onChange={(e) =>
                            setSelection(e.target.checked ? d.items : [])
                          }
                        />{" "}
                        Bu sayfadaki çeşitleri seç
                      </label>
                      <span role="status">
                        {selection.length} çeşit seçildi
                      </span>
                      <button
                        disabled={!selection.length || busy}
                        onClick={() => setBulk("list")}
                      >
                        Listeye ekle
                      </button>
                      <button
                        disabled={!selection.length || busy}
                        onClick={() => setBulk("edit")}
                      >
                        Kopyaları düzenle
                      </button>
                    </div>
                  )}
                  <div
                    className={
                      view === "cards" ? "vehicle-grid" : "vehicle-list"
                    }
                  >
                    {d.items.map((item) => (
                      <VehicleCard
                        key={item.id}
                        item={item}
                        open={open}
                        pickList={chooseList}
                        extra={
                          <div className="list-item-actions collection-card-actions">
                            {selectionMode && (
                              <label className="checkbox bulk-check">
                                <input
                                  type="checkbox"
                                  checked={selection.some(
                                    (value) => value.id === item.id,
                                  )}
                                  onChange={(e) =>
                                    setSelection((old) =>
                                      e.target.checked
                                        ? [...old, item]
                                        : old.filter(
                                            (value) => value.id !== item.id,
                                          ),
                                    )
                                  }
                                />{" "}
                                <span className="sr-only">
                                  {item.catalog.title} toplu işlem seçimi
                                </span>
                              </label>
                            )}
                            {item.matching_quantity != null &&
                              item.matching_quantity !== item.quantity && (
                                <small>
                                  Bu filtrede {item.matching_quantity}/
                                  {item.quantity} kopya
                                </small>
                              )}
                            <button
                              className="copies-button"
                              onClick={() => setSelected(item)}
                            >
                              Kopyalar · {item.quantity}
                            </button>
                            <button
                              className="icon-button card-share"
                              aria-label="Toplulukta paylaş"
                              title="Toplulukta paylaş"
                              onClick={() => setShare(item.variant_id)}
                            >
                              <Share2 size={18} aria-hidden="true" />
                            </button>
                            <button
                              className="icon-button danger"
                              disabled={busy}
                              aria-label={
                                item.catalog.title + " koleksiyondan çıkar"
                              }
                              title="Koleksiyondan çıkar"
                              onClick={() => setDrop(item)}
                            >
                              <Trash2 size={18} aria-hidden="true" />
                            </button>
                          </div>
                        }
                      />
                    ))}
                  </div>
                  <AdSlot
                    key={"ad" + page}
                    placement="collection"
                    items={d.items.length}
                  />
                  <Pager
                    page={page}
                    total={d.total}
                    size={pageSize}
                    setPage={setPage}
                    setSize={setPageSize}
                  />
                </>
              ) : (
                <Empty
                  title={
                    chips.length
                      ? "Bu filtrede araç bulunamadı."
                      : "Henüz araç yok."
                  }
                  text={
                    chips.length
                      ? "Filtreyi kaldırarak tüm koleksiyonunu görebilirsin."
                      : "İlk aracını tara veya katalogdan bir çeşit seç."
                  }
                  action={
                    chips.length ? (
                      <button onClick={clearFilters}>
                        Tüm filtreleri temizle
                      </button>
                    ) : (
                      <a className="button primary" href="#scan">
                        İlk Aracını Tara
                      </a>
                    )
                  }
                />
              )
            }
          </Resource>
        </>
      )}
      {share && <PostComposer variant={share} close={() => setShare(null)} />}
      {drawer && (
        <Modal title="Koleksiyonu Filtrele" close={() => setDrawer(false)}>
          <div className="filter-grid">
            <label>
              <span className="sr-only">Ambalaj filtresi</span>
              <select
                value={filters.packaging || ""}
                onChange={(e) => {
                  changeFilter("packaging", e.target.value);
                }}
              >
                <option value="">Tüm ambalajlar</option>
                <option value="Carded">Kartonetli</option>
                <option value="Loose">Kartonetsiz</option>
                <option value="Unknown">Ambalaj bilinmiyor</option>
              </select>
            </label>
            <label>
              <span className="sr-only">Nadirlik filtresi</span>
              <select
                value={filters.rarity || ""}
                onChange={(e) => {
                  changeFilter("rarity", e.target.value);
                }}
              >
                <option value="">Tüm araçlar</option>
                <option value="rare">Nadir araçlar</option>
                <option value="Treasure Hunt">Treasure Hunt</option>
                <option value="Super Treasure Hunt">Super Treasure Hunt</option>
                {facets.data?.rarity
                  ?.map(({ value }) => value)
                  .filter(
                    (v) =>
                      !["Treasure Hunt", "Super Treasure Hunt"].includes(v),
                  )
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            </label>

            {ATTRIBUTE_FILTERS.map(([k, label, field]) => (
              <label key={k}>
                {label}
                <select
                  value={filters[k] || ""}
                  onChange={(e) => changeFilter(k, e.target.value)}
                >
                  <option value="">Tümü</option>
                  {filters[k] &&
                    !facets.data?.[field]?.some(
                      ({ value }) => value === filters[k],
                    ) && <option>{filters[k]}</option>}
                  {facets.data?.[field]?.map(({ value }) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Model
              <input
                value={filters.model || ""}
                onChange={(e) => changeFilter("model", e.target.value)}
                placeholder="Model adı"
              />
            </label>
            <button
              onClick={() => {
                setFilters((old) =>
                  Object.fromEntries(
                    Object.entries(old).filter(
                      ([key]) =>
                        ![...ATTRIBUTE_KEYS, "packaging", "rarity"].includes(
                          key,
                        ),
                    ),
                  ),
                );
                setPage(1);
              }}
            >
              Filtreleri Temizle
            </button>
          </div>
          <button className="primary full" onClick={() => setDrawer(false)}>
            Sonuçları Göster
          </button>
        </Modal>
      )}
      {drop && (
        <Modal title="Koleksiyondan çıkarılsın mı?" close={() => setDrop(null)}>
          <p>
            <strong>{drop.catalog.title}</strong> koleksiyonundan çıkarılacak.
            {drop.quantity > 1
              ? ` ${drop.quantity} fiziksel kopyanın`
              : " Fiziksel kopyanın"}{" "}
            bilgileri ve kişisel kopya fotoğrafları silinir. Katalog ve
            onaylanmış katalog fotoğrafları etkilenmez.
          </p>
          <div className="stack">
            <button
              className="danger"
              disabled={busy}
              onClick={async () => {
                if (
                  await act(
                    () =>
                      request("/collection/" + drop.id, undefined, "DELETE"),
                    "Koleksiyondan çıkarıldı.",
                  )
                )
                  setDrop(null);
              }}
            >
              Koleksiyondan Çıkar
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setMoving(drop);
                setDrop(null);
              }}
            >
              Bunun yerine bir listeye taşı
            </button>
          </div>
        </Modal>
      )}
      {moving && (
        <Modal title="Listeye Taşı" close={() => setMoving(null)}>
          <p>
            <strong>{moving.catalog.title}</strong> seçtiğin listeye taşınır ve
            koleksiyonundan çıkar. Kopya bilgileri silinir; kişisel kopya
            fotoğrafları listeye taşınır.
          </p>
          <div className="stack">
            {lists.map((l) => (
              <button
                key={l.id}
                disabled={busy}
                onClick={async () => {
                  if (
                    await act(
                      () =>
                        request(`/collection/${moving.id}/move`, {
                          targetListId: l.id,
                        }),
                      `${l.name} listesine taşındı.`,
                    )
                  )
                    setMoving(null);
                }}
              >
                {l.name}
                <span>{l.count} araç</span>
              </button>
            ))}
            <a className="button" href="#lists" onClick={() => setMoving(null)}>
              + Yeni Liste Oluştur
            </a>
          </div>
        </Modal>
      )}
      {selected && <Copies item={selected} close={() => setSelected(null)} />}
    </>
  );
}
function Copies({ item, close }) {
  const { revision, act, busy, notify } = useApp();
  const state = useResource(`/collection/${item.id}/instances`, revision),
    [edit, setEdit] = useState(null),
    [remove, setRemove] = useState(null);
  return (
    <Modal title={item.catalog.title + " · Fiziksel Kopyalar"} close={close}>
      <Resource state={state}>
        {(data) => (
          <div className="stack">
            {data.map((i) => (
              <article className="panel" key={i.id}>
                <div className="copy-photo">
                  <VehicleImage
                    detail
                    item={{ ...item, photo_id: i.photo_id }}
                  />
                </div>
                <strong>
                  {
                    {
                      Carded: "Kartonetli",
                      Loose: "Kartonetsiz",
                      Unknown: "Ambalaj bilinmiyor",
                    }[i.packaging]
                  }
                </strong>
                <p>
                  {
                    {
                      Mint: "Kusursuz",
                      Good: "İyi",
                      Worn: "Yıpranmış",
                      Unknown: "Kondisyon bilinmiyor",
                    }[i.condition]
                  }{" "}
                  ·{" "}
                  {i.purchase_price !== null
                    ? money(i.purchase_price, i.currency)
                    : "Alış fiyatı girilmedi"}
                </p>
                <p>{i.notes}</p>
                <div className="actions">
                  <button onClick={() => setEdit(i)}>Düzenle</button>
                  <button className="danger" onClick={() => setRemove(i)}>
                    Kopyayı Çıkar
                  </button>
                  <label className="button">
                    Kişisel Fotoğraf
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files[0];
                        // Cleared so the same photo can be picked again after an error.
                        e.target.value = "";
                        if (!file) return;
                        try {
                          const image = await readImage(file);
                          await act(
                            () =>
                              request("/photos", {
                                variantId: item.variant_id,
                                instanceId: i.id,
                                image,
                              }),
                            "Kişisel fotoğrafın kaydedildi.",
                          );
                        } catch (err) {
                          notify(err.message);
                        }
                      }}
                    />
                  </label>
                </div>
              </article>
            ))}
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act(
                  () =>
                    request("/collection", {
                      variantId: item.variant_id,
                      instance: defaultInstance,
                      addCopy: true,
                    }),
                  "Yeni fiziksel kopya eklendi.",
                )
              }
            >
              + Bir Kopya Daha Ekle
            </button>
          </div>
        )}
      </Resource>
      {edit && (
        <Modal title="Fiziksel Kopyayı Düzenle" close={() => setEdit(null)}>
          <InstanceForm
            initial={{
              ...edit,
              purchasePrice:
                edit.purchase_price === null
                  ? null
                  : Number(edit.purchase_price),
              purchaseDate: edit.purchase_date?.slice(0, 10),
            }}
            busy={busy}
            submit={async (i) => {
              if (
                await act(
                  () => request("/instances/" + edit.id, i, "PUT"),
                  "Kopya güncellendi.",
                )
              )
                setEdit(null);
            }}
          />
        </Modal>
      )}
      {remove && (
        <Modal
          title="Fiziksel kopya çıkarılsın mı?"
          close={() => setRemove(null)}
        >
          <p>
            Yalnızca bu kopya ve ona ait kişisel fotoğraflar kaldırılır. Son
            kopyaysa bu çeşit de koleksiyonundan çıkar.
          </p>
          <button
            className="danger"
            disabled={busy}
            onClick={async () => {
              if (
                await act(
                  () =>
                    request(
                      `/instances/${remove.id}?version=${remove.version}`,
                      undefined,
                      "DELETE",
                    ),
                  "Kopya çıkarıldı.",
                )
              ) {
                setRemove(null);
                close();
              }
            }}
          >
            Kopyayı Çıkar
          </button>
        </Modal>
      )}
    </Modal>
  );
}
