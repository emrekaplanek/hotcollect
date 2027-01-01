import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { Modal } from "../components";
import { useApp } from "../App";
import { request } from "../lib";

const PHRASE = "HESABIMI SİL";
// Accepts any letter case and a keyboard without the Turkish İ.
const plain = (text) => text.trim().replace(/[iıİ]/g, "I").toUpperCase();

export default function DeleteAccount() {
  useHCTranslation(["common","deleteaccount"]);

  const { act, busy, session } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (session.owner)
    return (
      <p className="muted">{_t("m_31c657b9")}</p>
    );
  return (
    <>
      <button className="danger" onClick={() => setOpen(true)}>{_t("m_5245b52d")}</button>
      {open && (
        <Modal title={_t("m_9ce84a32")} close={() => !busy && setOpen(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                await request("/account/delete", { confirmation: PHRASE });
                // A full load drops every private response still in memory.
                window.location.replace("/");
              });
            }}
          >
            <p>
              <strong>{_t("m_39a1984c")}</strong>{" "}{_t("m_21bee539")}</p>
            <p>{_t("m_6d636d92")}</p>
            <label>{_t("m_13a290eb")}{" "}{PHRASE}{" "}{_t("m_5fa9ddaf")}<input
                autoComplete="off"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <div className="actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
              >{_t("m_5ad62e9f")}</button>
              <button
                className="danger"
                disabled={busy || plain(text) !== plain(PHRASE)}
              >
                {busy ? "Siliniyor…" : _t("m_c596b16c")}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
