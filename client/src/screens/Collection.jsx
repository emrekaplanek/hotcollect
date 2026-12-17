import React, { useEffect, useState } from "react";
import { useApp, useResource, Resource, Kpi } from "../App";
import { Trash2, X } from "lucide-react";
import { collectionStatChip, packagingLabels } from "../collectionFilters";
import VehicleImage from "../VehicleImage";
import { VehicleCard, Empty, Pager, Modal, usePageSize } from "../components";
import { request, defaultInstance, readImage, money } from "../lib";
export function InstanceForm({ initial = defaultInstance, submit, busy }) {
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
          ].includes(k),
        ),
      ),
    ),
    [view, setView] = useState("cards"),
    [selected, setSelected] = useState(null),
    [edit, setEdit] = useState(null),
    [drop, setDrop] = useState(null),
    [moving, setMoving] = useState(null);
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
    const hash = "#collection" + (p.size ? "?" + p : "");
    if (location.hash !== hash)
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search + hash,
      );
  }, [filters, term]);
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
    ),
    stats = useResource("/statistics", revision);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Koleksiyonum</h1>
        </div>
        <a className="button primary" href="#catalog">
          + Araç Ekle
        </a>
      </div>
      <div className="kpi-grid">
        <Kpi label="Fiziksel araç" value={stats.data?.totals.physical_count} />
        <Kpi label="Çeşit sayısı" value={stats.data?.totals.variant_count} />
        <Kpi
          label="Tamamlanan seri"
          value={stats.data?.totals.completed_series}
        />
      </div>
      <div className="catalog-toolbar">
        <label className="search-field">
          <input
            aria-label="Koleksiyonumda ara"
            placeholder="Garajında ara…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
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
          </select>
        </label>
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
            Tablo
          </button>
        </div>
      </div>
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
              <div
                className={view === "cards" ? "vehicle-grid" : "vehicle-list"}
              >
                {d.items.map((item) => (
                  <VehicleCard
                    key={item.id}
                    item={item}
                    open={open}
                    pickList={chooseList}
                    extra={
                      <div className="list-item-actions">
                        {item.matching_quantity != null &&
                          item.matching_quantity !== item.quantity && (
                            <small>
                              Bu filtrede {item.matching_quantity}/
                              {item.quantity} kopya
                            </small>
                          )}
                        <button onClick={() => setSelected(item)}>
                          Kopyalar · {item.quantity}
                        </button>
                        <button
                          disabled={busy}
                          aria-label={item.catalog.title + " listeye taşı"}
                          onClick={() => setMoving(item)}
                        >
                          Listeye Taşı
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
                  <button onClick={clearFilters}>Tüm filtreleri temizle</button>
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
                        try {
                          const image = await readImage(e.target.files[0]);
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
