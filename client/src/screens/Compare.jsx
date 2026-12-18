import React, { useEffect, useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import VehicleImage from "../VehicleImage";
import { request } from "../lib";
import { comparisonFields, fieldValue, differs } from "../collectorTools";

export default function Compare({ ids, close }) {
  const { collect, removeComparison } = useApp();
  const [items, setItems] = useState([]),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [onlyDifferent, setOnlyDifferent] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    Promise.all(
      ids.map((id) =>
        request(`/catalog/${id}`, undefined, undefined, controller.signal),
      ),
    )
      .then(setItems)
      .catch((e) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [ids.join(",")]);
  return (
    <Modal title="Varyant karşılaştırma" close={close} wide>
      <p>
        Fotoğraf, yıl, ürün kodu, renk ve jantı birlikte kontrol et. Seçimler
        araçları birleştirmez.
      </p>
      {ids.length < 2 && (
        <p role="status">
          Karşılaştırmak için katalogdan en az bir araç daha seç.
        </p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Araç bilgileri yükleniyor…</p>
      ) : (
        !error && (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={onlyDifferent}
                onChange={(e) => setOnlyDifferent(e.target.checked)}
              />{" "}
              Yalnız farklı alanlar
            </label>
            <p className="muted">
              Tabloyu yana kaydırarak diğer araçları görebilirsin.
            </p>
            <div
              className="comparison-scroll"
              role="region"
              aria-label="Araç karşılaştırma tablosu"
              tabIndex={0}
            >
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th scope="col">Özellik</th>
                    {items.map((item) => (
                      <th scope="col" key={item.variant_id}>
                        <VehicleImage item={item} />
                        <a href={`#vehicle/${item.variant_id}`} onClick={close}>
                          {item.catalog.title}
                        </a>
                        <button
                          onClick={() => removeComparison(item.variant_id)}
                          aria-label={`${item.catalog.title} karşılaştırmadan çıkar`}
                        >
                          Çıkar
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparisonFields
                    .filter(([, key]) => !onlyDifferent || differs(items, key))
                    .map(([label, key]) => (
                      <tr
                        key={key}
                        className={
                          differs(items, key) ? "comparison-different" : ""
                        }
                      >
                        <th scope="row">{label}</th>
                        {items.map((item) => (
                          <td key={item.variant_id}>
                            {fieldValue(item.catalog, key)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  <tr>
                    <th scope="row">Koleksiyon</th>
                    {items.map((item) => (
                      <td key={item.variant_id}>
                        {item.owned
                          ? `${item.owned_copies} fiziksel kopya`
                          : "Koleksiyonunda değil"}
                        <button
                          onClick={() => {
                            close();
                            collect(item);
                          }}
                        >
                          {" "}
                          {item.owned ? "Kopya ekle" : "Koleksiyona ekle"}
                        </button>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </Modal>
  );
}
