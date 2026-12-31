import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request, details, variantDetails } from "../lib";
export default function PhotoContributions() {
  useHCTranslation(["common","photocontributions"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1),
    [selected, setSelected] = useState(null),
    [decision, setDecision] = useState("Approved");
  const state = useResource(
    "/admin/photo-contributions?page=" + page,
    revision,
  );
  return (
    <section>
      <h2>{_t("m_d1786f8b")}</h2>
      <Resource state={state}>
        {(rows) => (
          <>
            {!rows.length && (
              <p className="soft-empty">{_t("m_f9a40fc0")}</p>
            )}
            <div className="stack">
              {rows.map((p) => (
                <article className="panel" key={p.id}>
                  <h3>{p.catalog.title}</h3>
                  <p>{details(p.catalog.sku, variantDetails(p.catalog))}</p>
                  <button
                    onClick={() => {
                      setDecision("Approved");
                      setSelected(p);
                    }}
                  >{_t("m_c78a3448")}</button>
                </article>
              ))}
            </div>
            <div className="pager">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>{_t("m_2037d289")}</button>
              <span>{page}</span>
              <button
                disabled={rows.length < 24}
                onClick={() => setPage(page + 1)}
              >{_t("m_c2bc7132")}</button>
            </div>
          </>
        )}
      </Resource>
      {selected && (
        <Modal
          title={_t("m_bd9b01cd")}
          close={() => setSelected(null)}
        >
          <h3>{selected.catalog.title}</h3>
          <p>
            {details(
              selected.catalog.sku,
              selected.catalog.series_name,
              variantDetails(selected.catalog),
              selected.catalog.rarity,
            )}
          </p>
          <a href={"#vehicle/" + selected.variant_id}>{_t("m_e7242299")}</a>
          <img
            className="copy-photo"
            src={"/api/v1/photos/" + selected.id}
            alt={_t("m_3d429a30")}
          />
          <a
            href={"/api/v1/photos/" + selected.id}
            target="_blank"
            rel="noreferrer"
          >{_t("m_54b8a20a")}</a>
          <p>{_t("m_49bdef58")}</p>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              if (
                await act(
                  () =>
                    request(
                      "/admin/photo-contributions/" + selected.id + "/review",
                      {
                        decision: data.get("decision"),
                        reason: data.get("reason"),
                        confirmed: data.get("confirmed") === "on",
                      },
                      "PUT",
                    ),
                  _t("m_f21635f3"),
                )
              )
                setSelected(null);
            }}
          >
            <label>{_t("m_4a10c68e")}<select
                name="decision"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option value="Approved">{_t("m_45a9feee")}</option>
                <option value="Rejected">{_t("m_03619c19")}</option>
              </select>
            </label>
            <label className="checkbox">
              <input type="checkbox" name="confirmed" />{_t("m_f810a4e5")}</label>
            <label>
              {decision === "Rejected"
                ? _t("m_4ffc1431")
                : _t("m_4b51c6bb")}
              <textarea
                name="reason"
                required={decision === "Rejected"}
                maxLength={1000}
              />
            </label>
            <p className="muted">{_t("m_d6e02803")}</p>
            <button className="primary" disabled={busy}>{_t("m_85c3c8d3")}</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
