import React, { useEffect, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import SavedFilters from "./SavedFilters";
import { cleanCatalogFilters } from "../collectorTools";
import { VehicleCard, Empty, Pager, Modal, usePageSize } from "../components";
export default function Catalog() {
  const { revision, open, collect, chooseList } = useApp();
  const initial = Object.fromEntries(
    new URLSearchParams(location.hash.split("?")[1] || ""),
  );
  const [q, setQ] = useState(initial.q || ""),
    [term, setTerm] = useState(initial.q || ""),
    [filters, setFilters] = useState(() => cleanCatalogFilters(initial)),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = usePageSize(),
    [drawer, setDrawer] = useState(false),
    [sort, setSort] = useState(initial.sort || "name");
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
    sort,
    page,
    pageSize,
  });
  const state = useResource("/catalog?" + params, revision),
    facets = useResource("/catalog/facets");
  const change = (k, v) => {
    setFilters((f) => cleanCatalogFilters({ ...f, [k]: v }));
    setPage(1);
  };
  const form = (
    <div className="filter-grid">
      {[
        ["brand", "Marka", "oem"],
        ["year", "Çıkış yılı", "release_year"],
        ["series", "Seri", "series_name"],
        ["color", "Renk", "body_color"],
        ["type", "Araç kategorisi", "segment"],
        ["rarity", "Nadirlik", "rarity"],
      ].map(([k, label, field]) => (
        <label key={k}>
          {label}
          <select
            value={filters[k] || ""}
            onChange={(e) => change(k, e.target.value)}
          >
            <option value="">Tümü</option>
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
          onChange={(e) => change("model", e.target.value)}
          placeholder="Model adı"
        />
      </label>
      <label>
        Koleksiyon durumu
        <select
          value={filters.owned || ""}
          onChange={(e) => change("owned", e.target.value)}
        >
          <option value="">Tümü</option>
          <option value="yes">Koleksiyonumda</option>
          <option value="no">Koleksiyonumda değil</option>
        </select>
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={filters.wishlist === "true"}
          onChange={(e) => change("wishlist", e.target.checked ? "true" : "")}
        />
        Almak İstediklerim
      </label>
      <button
        onClick={() => {
          setFilters({});
          setPage(1);
        }}
      >
        Filtreleri Temizle
      </button>
    </div>
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Katalog</h1>
          <p>Aynı modelin renk ve jant çeşitlerini karşılaştır.</p>
        </div>
        <span className="counter">
          {state.data?.total?.toLocaleString("tr-TR") ?? "—"} çeşit
        </span>
      </div>
      <div className="catalog-toolbar">
        <label className="search-field">
          <Search size={20} />
          <input
            aria-label="Katalogda ara"
            placeholder="Model, marka veya ürün kodu ara…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <button onClick={() => setDrawer(true)}>
          <SlidersHorizontal size={18} />
          Filtreler
        </button>
        <label className="sort-field">
          <span className="sr-only">Sıralama</span>
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="name">Model adına göre</option>
            <option value="year">Çıkış yılına göre</option>
            <option value="brand">Markaya göre</option>
          </select>
        </label>
      </div>
      <div className="filter-chips">
        {Object.entries(filters)
          .filter(([k, v]) => v && k !== "q")
          .map(([k, v]) => (
            <button key={k} onClick={() => change(k, "")}>
              {v === "true" ? "İstek listemde" : v}
              <X size={14} />
              <span className="sr-only">Filtreyi kaldır</span>
            </button>
          ))}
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
                {d.items.map((i) => (
                  <VehicleCard
                    key={i.variant_id}
                    item={i}
                    open={open}
                    collect={collect}
                    pickList={chooseList}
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
              title="Bu aramaya uygun araç yok."
              text="Aramanı kısalt veya bazı filtreleri kaldır."
              action={
                <button
                  onClick={() => {
                    setQ("");
                    setFilters({});
                  }}
                >
                  Aramayı Temizle
                </button>
              }
            />
          )
        }
      </Resource>
      {drawer && (
        <Modal title="Kataloğu Filtrele" close={() => setDrawer(false)}>
          {form}
          <button className="primary full" onClick={() => setDrawer(false)}>
            Sonuçları Göster
          </button>
        </Modal>
      )}
    </>
  );
}
