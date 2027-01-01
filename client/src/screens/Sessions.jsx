import { getCulture } from '../locale.js';
import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from "react";
import { useApp, useResource, Resource } from "../App";
import { request } from "../lib";
const when = (value) =>
  new Date(value).toLocaleString(getCulture(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
export default function Sessions() {
  useHCTranslation(["common","sessions"]);

  const { act, busy, revision } = useApp();
  const sessions = useResource("/sessions", revision);
  return (
    <section aria-labelledby="sessions-title">
      <h2 id="sessions-title">{_t("m_03465520")}</h2>
      <p>{_t("m_a5fa46eb")}</p>
      <Resource state={sessions}>
        {(list) =>
          list.length ? (
            <div className="stack">
              {list.map((s) => {
                const name =
                  s.device ||
                  (s.kind === "mobile" ? _t("m_c15d2b33") : _t("m_83cc94e5"));
                return (
                  <article className="panel actions" key={s.id}>
                    <div>
                      <strong>{name}</strong>
                      {s.current && (
                        <>
                          {" "}
                          <span className="status-badge">{_t("m_de520893")}</span>
                        </>
                      )}
                      <p className="muted">{_t("m_66cd2b19")}{" "}{when(s.created_at)}{" "}{_t("m_e9a9129b")}{" "}
                        {when(s.last_used_at)}
                      </p>
                    </div>
                    {!s.current && (
                      <button
                        className="danger"
                        disabled={busy}
                        aria-label={_t("m_1aa1c99a", {p0: name})}
                        onClick={() =>
                          act(
                            () =>
                              request("/sessions/" + s.id, undefined, "DELETE"),
                            _t("m_58107e5a"),
                          )
                        }
                      >{_t("m_38953314")}</button>
                    )}
                  </article>
                );
              })}
              {list.some((s) => !s.current) && (
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        _t("m_af62e19d"),
                      )
                    )
                      act(
                        () => request("/sessions/revoke-others", {}),
                        _t("m_1d3ae4c8"),
                      );
                  }}
                >{_t("m_e965313c")}</button>
              )}
            </div>
          ) : (
            <p className="soft-empty">{_t("m_fae0afeb")}</p>
          )
        }
      </Resource>
    </section>
  );
}
