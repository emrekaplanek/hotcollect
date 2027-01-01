import { getCulture } from '../locale.js';
import { t as _t, ui as _ui, metadata } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import "../catalogFilters.css";
import { useApp, useResource, Resource } from "../App";
import AdSlot from "../AdSlot";
import SavedFilters from "./SavedFilters";
import MissingVehicle from "./MissingVehicle";
import { cleanCatalogFilters } from "../collectorTools";
import { LAST_CATALOG, VEHICLE_RETURN } from "../lib";
import { VehicleCard, Empty, Pager, Modal, usePageSize } from "../components";
// Facet filters hold several values joined with "|"; the API matches any of them.
const SEP = "|",
  MULTI = ["brand", "year", "series", "color", "type", "rarity"];
const newSeed = () => Math.random().toString(36).slice(2, 10);
const splitValues = (v) => (v ? String(v).split(SEP).filter(Boolean) : []);

// Dropdown with a search box and checkboxes, so one facet can take several values.
function MultiSelect({ label, options, selected, onChange, kind }) {
  useHCTranslation(["common","catalog"]);

  const [open, setOpen] = useState(false),
    [find, setFind] = useState(""),
    box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => !box.current?.contains(e.target) && setOpen(false);
    addEventListener("pointerdown", away);
    return () => removeEventListener("pointerdown", away);
  }, [open]);
  const toggle = (v) =>
    onChange(
      selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v],
    );
  const shown = options.filter((o) =>
    String(metadata(kind,o)).toLocaleLowerCase(getCulture()).includes(find.toLocaleLowerCase(getCulture())),
  );
  return (
    <div className="multi-select" ref={box}>
      <button
        type="button"
        className={
          selected.length ? "multi-trigger has-value" : "multi-trigger"
        }
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={_ui(label)}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
      >
        <span>
          {selected.length === 0
            ? _t("m_c887d6f4")
            : selected.length === 1
              ? metadata(kind,selected[0])
              : _t("m_d6c24fb8", {p0: selected.length})}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          className="multi-menu"
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        >
          {options.length > 8 && (
            <input
              autoFocus
              placeholder={_t("m_0328035f", {p0: label})}
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          )}
          <div
            className="multi-options"
            role="listbox"
            aria-multiselectable="true"
          >
            {shown.map((o) => (
              <label key={o} className="multi-option">
                <input
                  type="checkbox"
                  checked={selected.includes(o)}
                  onChange={() => toggle(o)}
                />
                <span>{metadata(kind,o)}</span>
              </label>
            ))}
            {!shown.length && <p className="multi-empty">{_t("m_f031050e")}</p>}
          </div>
          {selected.length > 0 && (
            <button
              type="button"
              className="multi-clear"
              onClick={() => onChange([])}
            >{_t("m_31631448", {p0: selected.length})}</button>
          )}
        </div>
      )}
    </div>
  );
}

export default function Catalog() {
  useHCTranslation(["common","catalog"]);

  const { revision, open, collect, chooseList } = useApp();
  const initial = Object.fromEntries(
    new URLSearchParams(location.hash.split("?")[1] || ""),
  );
  const [q, setQ] = useState(initial.q || ""),
    [term, setTerm] = useState(initial.q || ""),
    [filters, setFilters] = useState(() => cleanCatalogFilters(initial)),
    [page, setPage] = useState(() => Math.max(1, Number(initial.page) || 1)),
    [pageSize, setPageSize] = usePageSize(),
    [drawer, setDrawer] = useState(false),
    [sort, setSort] = useState(initial.sort || "random"),
    // A new shuffle each time the catalog opens; kept in the address so paging and
    // coming back from a vehicle show the same order.
    [seed, setSeed] = useState(() => initial.seed || newSeed());
  useEffect(() => {
    // Only a changed search resets paging; otherwise an early page click is undone.
    if (q === term) return;
    const t = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const params = new URLSearchParams({
    ...cleanCatalogFilters(filters),
    q: term,
    ...(!term.trim() &&
    !Object.values(cleanCatalogFilters(filters)).some(Boolean)
      ? { withImage: true }
      : {}),
    sort,
    ...(sort === "random" ? { seed } : {}),
    page,
    pageSize,
  });
  // Keep the search, filters, sort and page in the address (without a new history
  // entry), so going back from a vehicle restores the same catalog view.
  useEffect(() => {
    const view = new URLSearchParams(cleanCatalogFilters(filters));
    if (term) view.set("q", term);
    if (sort !== "random") view.set("sort", sort);
    else view.set("seed", seed);
    if (page > 1) view.set("page", page);
    const hash = "#catalog" + (view.size ? "?" + view : "");
    if (location.hash.startsWith("#catalog") && location.hash !== hash)
      history.replaceState(history.state, "", hash);
    sessionStorage.setItem(LAST_CATALOG, hash);
    sessionStorage.removeItem(VEHICLE_RETURN);
  }, [filters, term, sort, seed, page]);
  // The sidebar's plain "Katalog" link opens a clean catalog.
  useEffect(() => {
    const reset = () => {
      if (location.hash !== "#catalog") return;
      setFilters({});
      setQ("");
      setTerm("");
      setSort("random");
      setSeed(newSeed());
      setPage(1);
    };
    addEventListener("hashchange", reset);
    return () => removeEventListener("hashchange", reset);
  }, []);
  const state = useResource("/catalog?" + params, revision),
    facets = useResource("/catalog/facets");
  const change = (k, v) => {
    setFilters((f) => cleanCatalogFilters({ ...f, [k]: v }));
    setPage(1);
  };
  const activeFilters = Object.entries(filters).filter(
    ([k, v]) => v && k !== "q",
  ).length;
  const form = (
    <div className="filter-grid">
      {[
        ["brand", _t("m_99709e73"), "oem"],
        ["year", _t("m_9bb56d53"), "release_year"],
        ["series", _t("m_fdac3b34"), "series_name"],
        ["color", _t("m_702c7783"), "body_color"],
        ["type", _t("m_9afcd532"), "segment"],
        ["rarity", "Nadirlik", "rarity"],
      ].map(([k, label, field]) => (
        <div className="filter-field" key={k}>
          <span>{_ui(label)}</span>
          <MultiSelect
            label={_ui(label)}
            kind={k==="color"?"color":k==="type"?"vehicle-type":""}
            options={(
              facets.data?.[field]?.map(({ value }) => String(value)) || []
            ).sort((a, b) =>
              field === "release_year" ? Number(b) - Number(a) : 0,
            )}
            selected={splitValues(filters[k])}
            onChange={(values) => change(k, values.join(SEP))}
          />
        </div>
      ))}
      <label>{_t("m_8285e8fa")}<input
          value={filters.model || ""}
          onChange={(e) => change("model", e.target.value)}
          placeholder={_t("m_570f483e")}
        />
      </label>
      <label>{_t("m_00e820d3")}<select
          value={filters.owned || ""}
          onChange={(e) => change("owned", e.target.value)}
        >
          <option value="">{_t("m_c887d6f4")}</option>
          <option value="yes">{_t("m_49d48704")}</option>
          <option value="no">{_t("m_6854694d")}</option>
        </select>
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={filters.wishlist === "true"}
          onChange={(e) => change("wishlist", e.target.checked ? "true" : "")}
        />{_t("m_6a4ea07a")}</label>
      <button
        onClick={() => {
          setFilters({});
          setPage(1);
        }}
      >{_t("m_6f69e83d")}</button>
    </div>
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{_t("m_d5d43710")}</h1>
          <p>{_t("m_c82742ba")}</p>
        </div>
        <span className="counter">
          {state.data?.total?.toLocaleString(getCulture()) ?? "—"}{" "}{_t("m_734ab8af")}</span>
      </div>
      <div className="catalog-toolbar">
        <label className="search-field">
          <Search size={20} />
          <input
            aria-label={_t("m_8d62f6e1")}
            placeholder={_t("m_adefd0d4")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button onClick={() => setDrawer(true)}>
          <SlidersHorizontal size={18} />{_t("m_8c12fa94")}{activeFilters > 0 && (
            <span className="filter-count">{activeFilters}</span>
          )}
        </button>
        <label className="sort-field">
          <span className="sr-only">{_t("m_3daaae35")}</span>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="random">{_t("m_8ecc25d5")}</option>
            <option value="name">{_t("m_44395e65")}</option>
            <option value="year">{_t("m_73b33d26")}</option>
            <option value="brand">{_t("m_df64469f")}</option>
          </select>
        </label>
      </div>
      <div className="filter-chips">
        {Object.entries(filters)
          .filter(([k, v]) => v && k !== "q")
          .flatMap(([k, v]) =>
            (MULTI.includes(k) ? splitValues(v) : [v]).map((one) => (
              <button
                key={k + one}
                onClick={() =>
                  change(
                    k,
                    MULTI.includes(k)
                      ? splitValues(v)
                          .filter((x) => x !== one)
                          .join(SEP)
                      : "",
                  )
                }
              >
                {one === "true"
                  ? _t("m_d342ffb5")
                  : one === "yes"
                    ? _t("m_49d48704")
                    : one === "no"
                      ? _t("m_6854694d")
                      : one}
                <X size={14} />
                <span className="sr-only">{_t("m_4db02efa")}</span>
              </button>
            )),
          )}
      </div>

      <SavedFilters
        page="catalog"
        query={new URLSearchParams({ ...filters, q: term, sort }).toString()}
      />
      <Resource state={state}>
        {(d) =>
          d.items.length ? (
            <>
              <div className="vehicle-grid">
                {d.items.map((i, index) => (
                  <React.Fragment key={i.variant_id}>
                    {index === 12 && (
                      <AdSlot
                        key={"feed" + page}
                        placement="feed"
                        items={d.items.length}
                      />
                    )}
                    <VehicleCard
                      item={i}
                      open={open}
                      collect={collect}
                      pickList={chooseList}
                    />
                  </React.Fragment>
                ))}
              </div>
              <AdSlot key={page} placement="catalog" items={d.items.length} />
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
              title={_t("m_f10b8afe")}
              text={_t("m_6946a988")}
              action={
                <>
                  <button
                    onClick={() => {
                      setQ("");
                      setTerm("");
                      setFilters({});
                      setPage(1);
                    }}
                  >{_t("m_8dce712b")}</button>
                  {term && <MissingVehicle query={term} />}
                </>
              }
            />
          )
        }
      </Resource>
      {drawer && (
        <Modal title={_t("m_81edf93e")} close={() => setDrawer(false)}>
          {form}
          <button className="primary full" onClick={() => setDrawer(false)}>{_t("m_de27179e")}</button>
        </Modal>
      )}
    </>
  );
}
