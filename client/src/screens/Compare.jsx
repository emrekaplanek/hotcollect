import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import VehicleImage from "../VehicleImage";
import { request } from "../lib";
import { comparisonFields, fieldValue, differs } from "../collectorTools";

export default function Compare({ ids, close }) {
  useHCTranslation(["common","compare"]);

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
    <Modal title={_t("m_af60ba25")} close={close} wide>
      <p>{_t("m_7abdd3ba")}</p>
      {ids.length < 2 && (
        <p role="status">{_t("m_8e9d26dd")}</p>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">{_t("m_1659db57")}</p>
      ) : (
        !error && (
          <>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={onlyDifferent}
                onChange={(e) => setOnlyDifferent(e.target.checked)}
              />{" "}{_t("m_d1b01a46")}</label>
            <p className="muted">{_t("m_58cc8e79")}</p>
            <div
              className="comparison-scroll"
              role="region"
              aria-label={_t("m_28c2ae43")}
              tabIndex={0}
            >
              <table className="comparison-table">
                <thead>
                  <tr>
                    <th scope="col">{_t("m_8a07ea8c")}</th>
                    {items.map((item) => (
                      <th scope="col" key={item.variant_id}>
                        <VehicleImage item={item} />
                        <a href={`#vehicle/${item.variant_id}`} onClick={close}>
                          {item.catalog.title}
                        </a>
                        <button
                          onClick={() => removeComparison(item.variant_id)}
                          aria-label={_t("m_c9713f23", {p0: item.catalog.title})}
                        >{_t("m_24548309")}</button>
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
                        <th scope="row">{_ui(label)}</th>
                        {items.map((item) => (
                          <td key={item.variant_id}>
                            {fieldValue(item.catalog, key)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  <tr>
                    <th scope="row">{_t("m_e4a461a9")}</th>
                    {items.map((item) => (
                      <td key={item.variant_id}>
                        {item.owned
                          ? `${item.owned_copies} fiziksel kopya`
                          : _t("m_c10bcb1c")}
                        <button
                          onClick={() => {
                            close();
                            collect(item);
                          }}
                        >
                          {" "}
                          {item.owned ? _t("m_125aea36") : _t("m_ccc726f7")}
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
