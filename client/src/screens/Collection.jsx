import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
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
  useHCTranslation(["common","collection"]);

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
        <label>{_t("m_ef704f6d")}<select
            value={i.condition}
            onChange={(e) => change("condition", e.target.value)}
          >
            {[
              ["Unknown", "Bilinmiyor"],
              ["Mint", "Kusursuz"],
              ["Good", _t("m_a29f67d1")],
              ["Worn", _t("m_6c7a4025")],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>{_t("m_4a20ff45")}<select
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
        <label>{_t("m_c7709490")}<input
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
            placeholder={_t("m_d2b3dea0")}
          />
        </label>
        <label>{_t("m_d099302b")}<select
            value={i.currency}
            onChange={(e) => change("currency", e.target.value)}
          >
            {["TRY", "USD", "EUR", "GBP", "JPY"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>{_t("m_8b913b0c")}<input
            type="date"
            value={i.purchaseDate || ""}
            onChange={(e) => change("purchaseDate", e.target.value || null)}
          />
        </label>
      </div>
      <label>{_t("m_f3327c22")}<textarea
          maxLength={4000}
          value={i.notes}
          onChange={(e) => change("notes", e.target.value)}
        />
      </label>
      {children}
      <button className="primary" disabled={busy}>
        {busy ? "Kaydediliyor…" : _t("m_80a231d5")}
      </button>
    </form>
  );
}
export default function Collection() {
  useHCTranslation(["common","collection"]);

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
            label: filters.rarity === "rare" ? _t("m_cb913ee9") : filters.rarity,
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
          <h1>{_t("m_6ec6d0bb")}</h1>
        </div>
        <div className="collection-heading-actions">
          <a className="button" href="#garage-settings">
            <Settings size={18} />{_t("m_81252655")}</a>
          <a className="button primary" href="#catalog">{_t("m_8b1e5828")}</a>
        </div>
      </div>
      <div className="catalog-toolbar">
        <label className="search-field">
          <Search size={20} />
          <input
            aria-label={_t("m_3d6f395a")}
            placeholder={_t("m_1e1cf802")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button onClick={() => setDrawer(true)}>
          <SlidersHorizontal size={18} />{_t("m_8c12fa94")}{activeAttributes > 0 && (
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
          {selectionMode ? _t("m_6c45d292") : _t("m_aeea0c08")}
        </button>
        <div className="segmented">
          <button
            aria-pressed={view === "cards"}
            onClick={() => setView("cards")}
          >{_t("m_a66dde37")}</button>
          <button
            aria-pressed={view === "table"}
            onClick={() => setView("table")}
          >{_t("m_fbe2c98c")}</button>
          <button
            aria-pressed={view === "series"}
            onClick={() => {
              setView("series");
              setSelectionMode(false);
            }}
          >{_t("m_26ca305d")}</button>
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
              aria-label={_t("m_b97d7e4a")}
            >
              {chips.map((chip) => (
                <button
                  key={chip.label}
                  onClick={chip.remove}
                  aria-label={_t("m_270a5631", {p0: chip.label})}
                >
                  <span>{_ui(chip.label)}</span>
                  <X size={16} aria-hidden="true" />
                </button>
              ))}
              <button onClick={clearFilters}>{_t("m_590de38c")}</button>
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
                        />{" "}{_t("m_531a1502")}</label>
                      <span role="status">{_t("m_db61fe12", {p0: selection.length})}</span>
                      <button
                        disabled={!selection.length || busy}
                        onClick={() => setBulk("list")}
                      >{_t("m_6a60916d")}</button>
                      <button
                        disabled={!selection.length || busy}
                        onClick={() => setBulk("edit")}
                      >{_t("m_dbfbd5fb")}</button>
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
                                <span className="sr-only">{_t("m_495ad293", {p0: item.catalog.title})}</span>
                              </label>
                            )}
                            {item.matching_quantity != null &&
                              item.matching_quantity !== item.quantity && (
                                <small>{_t("m_c9aadbe5", {p0: item.matching_quantity, p1: item.quantity})}</small>
                              )}
                            <button
                              className="copies-button"
                              onClick={() => setSelected(item)}
                            >{_t("m_0c678525", {p0: item.quantity})}</button>
                            <button
                              className="icon-button card-share"
                              aria-label={_t("m_54a3c9c4")}
                              title={_t("m_54a3c9c4")}
                              onClick={() => setShare(item.variant_id)}
                            >
                              <Share2 size={18} aria-hidden="true" />
                            </button>
                            <button
                              className="icon-button danger"
                              disabled={busy}
                              aria-label={
                                _t("m_1f44ccc4", {p0: item.catalog.title})
                              }
                              title={_t("m_79c8af26")}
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
                      ? _t("m_1c6ce95a")
                      : _t("m_e2553452")
                  }
                  text={
                    chips.length
                      ? _t("m_18978f44")
                      : _t("m_fd40603c")
                  }
                  action={
                    chips.length ? (
                      <button onClick={clearFilters}>{_t("m_590de38c")}</button>
                    ) : (
                      <a className="button primary" href="#scan">{_t("m_d188e0e9")}</a>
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
        <Modal title={_t("m_243abadb")} close={() => setDrawer(false)}>
          <div className="filter-grid">
            <label>
              <span className="sr-only">{_t("m_267d635b")}</span>
              <select
                value={filters.packaging || ""}
                onChange={(e) => {
                  changeFilter("packaging", e.target.value);
                }}
              >
                <option value="">{_t("m_cafcce09")}</option>
                <option value="Carded">{_t("m_7fd090ac")}</option>
                <option value="Loose">{_t("m_d6cdafa3")}</option>
                <option value="Unknown">{_t("m_38cc4a1b")}</option>
              </select>
            </label>
            <label>
              <span className="sr-only">{_t("m_911e2a77")}</span>
              <select
                value={filters.rarity || ""}
                onChange={(e) => {
                  changeFilter("rarity", e.target.value);
                }}
              >
                <option value="">{_t("m_4e195472")}</option>
                <option value="rare">{_t("m_cb913ee9")}</option>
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
                {_ui(label)}
                <select
                  value={filters[k] || ""}
                  onChange={(e) => changeFilter(k, e.target.value)}
                >
                  <option value="">{_t("m_c887d6f4")}</option>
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
            <label>{_t("m_8285e8fa")}<input
                value={filters.model || ""}
                onChange={(e) => changeFilter("model", e.target.value)}
                placeholder={_t("m_570f483e")}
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
            >{_t("m_6f69e83d")}</button>
          </div>
          <button className="primary full" onClick={() => setDrawer(false)}>{_t("m_de27179e")}</button>
        </Modal>
      )}
      {drop && (
        <Modal title={_t("m_5ebc9ed4")} close={() => setDrop(null)}>
          <p>
            <strong>{drop.catalog.title}</strong>{" "}{_t("m_d94afee4")}{" "}{drop.quantity > 1
              ? _t("m_e0e5aead", {p0: drop.quantity})
              : _t("m_1251774f")}{" "}{_t("m_ff94e09b")}</p>
          <div className="stack">
            <button
              className="danger"
              disabled={busy}
              onClick={async () => {
                if (
                  await act(
                    () =>
                      request("/collection/" + drop.id, undefined, "DELETE"),
                    _t("m_bcd8960e"),
                  )
                )
                  setDrop(null);
              }}
            >{_t("m_35a53c46")}</button>
            <button
              disabled={busy}
              onClick={() => {
                setMoving(drop);
                setDrop(null);
              }}
            >{_t("m_8e8ca5f4")}</button>
          </div>
        </Modal>
      )}
      {moving && (
        <Modal title={_t("m_299369e1")} close={() => setMoving(null)}>
          <p>
            <strong>{moving.catalog.title}</strong>{" "}{_t("m_f51d13e2")}</p>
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
                      _t("m_2ad2e81f", {p0: l.name}),
                    )
                  )
                    setMoving(null);
                }}
              >
                {l.name}
                <span>{_t("m_c259fd0c", {p0: l.count})}</span>
              </button>
            ))}
            <a className="button" href="#lists" onClick={() => setMoving(null)}>{_t("m_67bb59e8")}</a>
          </div>
        </Modal>
      )}
      {selected && <Copies item={selected} close={() => setSelected(null)} />}
    </>
  );
}
function Copies({ item, close }) {
  useHCTranslation(["common","collection"]);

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
                      Unknown: _t("m_38cc4a1b"),
                    }[i.packaging]
                  }
                </strong>
                <p>
                  {
                    {
                      Mint: "Kusursuz",
                      Good: _t("m_a29f67d1"),
                      Worn: _t("m_6c7a4025"),
                      Unknown: _t("m_8c6154f3"),
                    }[i.condition]
                  }{" "}
                  ·{" "}
                  {i.purchase_price !== null
                    ? money(i.purchase_price, i.currency)
                    : _t("m_91e2a792")}
                </p>
                <p>{i.notes}</p>
                <div className="actions">
                  <button onClick={() => setEdit(i)}>{_t("m_4d81c255")}</button>
                  <button className="danger" onClick={() => setRemove(i)}>{_t("m_e4b81da7")}</button>
                  <label className="button">{_t("m_fa36cac9")}<input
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
                            _t("m_bdd95916"),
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
                  _t("m_a417ace1"),
                )
              }
            >{_t("m_8cb3f7b8")}</button>
          </div>
        )}
      </Resource>
      {edit && (
        <Modal title={_t("m_2cf46566")} close={() => setEdit(null)}>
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
                  () => request("/instances/" + edit.id, i, _t("m_ee29ae0e")),
                  _t("m_de52a272"),
                )
              )
                setEdit(null);
            }}
          />
        </Modal>
      )}
      {remove && (
        <Modal
          title={_t("m_96193daa")}
          close={() => setRemove(null)}
        >
          <p>{_t("m_949f4293")}</p>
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
                  _t("m_e64dbe2f"),
                )
              ) {
                setRemove(null);
                close();
              }
            }}
          >{_t("m_e4b81da7")}</button>
        </Modal>
      )}
    </Modal>
  );
}
