import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import { request } from "../lib";

export default function BulkCollection({ items, mode, close, done }) {
  useHCTranslation(["common","bulkcollection"]);

  const { lists, act, busy } = useApp();
  const [target, setTarget] = useState(""),
    [condition, setCondition] = useState(""),
    [packaging, setPackaging] = useState(""),
    [copies, setCopies] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (mode !== "edit") return;
    const controller = new AbortController();
    // Keep simultaneous requests bounded even when a page contains 200 variants.
    (async () => {
      const result = [];
      for (let start = 0; start < items.length; start += 5) {
        const groups = await Promise.all(
          items.slice(start, start + 5).map(async (item) => {
            const rows = await request(
              `/collection/${item.id}/instances`,
              undefined,
              undefined,
              controller.signal,
            );
            return rows.map((row) => ({ ...row, title: item.catalog.title }));
          }),
        );
        result.push(...groups.flat());
        if (result.length > 200)
          throw new Error(
            _t("m_1df924dd"),
          );
      }
      if (!controller.signal.aborted) setCopies(result);
    })().catch((e) => {
      if (e.name !== "AbortError") setError(e.message);
    });
    return () => controller.abort();
  }, [mode]);
  return (
    <Modal
      title={
        mode === "list"
          ? _t("m_a8e62d52")
          : _t("m_9ba12532")
      }
      close={close}
    >
      <p>
        <strong>{_t("m_97433874", {p0: items.length})}</strong>{" "}
        {mode === "edit"
          ? _t("m_a37899f6")
          : _t("m_bbd94f64")}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const success = await act(
            () =>
              mode === "list"
                ? request(`/lists/${target}/items/bulk`, {
                    variantIds: items.map((item) => item.variant_id),
                  })
                : request(
                    "/instances/bulk",
                    {
                      instances: copies.map((copy) => ({
                        id: copy.id,
                        version: copy.version,
                      })),
                      condition: condition || null,
                      packaging: packaging || null,
                    },
                    "PUT",
                  ),
            mode === "list"
              ? _t("m_54fbd4bb")
              : _t("m_da840fe9"),
          );
          if (success) done();
        }}
      >
        {mode === "list" ? (
          <label>{_t("m_c69d2f1e")}<select
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">{_t("m_ab6bc315")}</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            {!copies && !error && (
              <p role="status">{_t("m_1d31bbc9")}</p>
            )}
            {copies && (
              <>
                <p>
                  <strong>{_t("m_9add2e76", {p0: copies.length})}</strong>{" "}{_t("m_d8d15b4a")}</p>
                <details>
                  <summary>{_t("m_c79a72a6", {p0: copies.length})}</summary>
                  <ul>
                    {copies.map((copy) => (
                      <li key={copy.id}>
                        {copy.title} ·{" "}
                        {
                          {
                            Carded: "Kartonetli",
                            Loose: "Kartonetsiz",
                            Unknown: _t("m_38cc4a1b"),
                          }[copy.packaging]
                        }{" "}
                        ·{" "}
                        {
                          {
                            Mint: "Kusursuz",
                            Good: _t("m_a29f67d1"),
                            Worn: _t("m_6c7a4025"),
                            Unknown: _t("m_8c6154f3"),
                          }[copy.condition]
                        }
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            )}
            <label>{_t("m_ef704f6d")}<select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
              >
                <option value="">{_t("m_66c701c4")}</option>
                <option value="Unknown">{_t("m_f70dcee9")}</option>
                <option value="Mint">{_t("m_bf513535")}</option>
                <option value="Good">{_t("m_a29f67d1")}</option>
                <option value="Worn">{_t("m_6c7a4025")}</option>
              </select>
            </label>
            <label>{_t("m_4a20ff45")}<select
                value={packaging}
                onChange={(e) => setPackaging(e.target.value)}
              >
                <option value="">{_t("m_66c701c4")}</option>
                <option value="Unknown">{_t("m_f70dcee9")}</option>
                <option value="Carded">{_t("m_7fd090ac")}</option>
                <option value="Loose">{_t("m_d6cdafa3")}</option>
              </select>
            </label>
          </>
        )}
        <button
          className="primary"
          disabled={
            busy ||
            !!error ||
            (mode === "list"
              ? !target
              : !copies?.length || (!condition && !packaging))
          }
        >
          {busy
            ? "Kaydediliyor…"
            : mode === "list"
              ? _t("m_6a60916d")
              : _t("m_5fde5170")}
        </button>
      </form>
    </Modal>
  );
}
