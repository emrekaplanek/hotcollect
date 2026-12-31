import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import { request, readImage, imageUrl, details, variantDetails } from "../lib";

export default function PhotoContribution({
  variantId,
  catalog,
  initialImage = null,
  close,
}) {
  useHCTranslation(["common","photocontribution"]);

  const { act, busy, notify } = useApp();
  const [image, setImage] = useState(initialImage);
  const [confirmed, setConfirmed] = useState(false);
  const [consent, setConsent] = useState(false);
  return (
    <Modal title={_t("m_bdf0e38f")} close={close}>
      <p>
        <strong>{catalog?.title}</strong>
        <br />
        {details(catalog?.sku, variantDetails(catalog))}
      </p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!image || !consent || !confirmed)
            return notify(_t("m_3dbeceb7"));
          if (
            await act(
              () =>
                request("/photo-contributions", {
                  variantId,
                  image,
                  consent,
                  variantConfirmed: confirmed,
                }),
              _t("m_f86c9989"),
            )
          )
            close();
        }}
      >
        {image && (
          <img
            className="copy-photo"
            src={imageUrl(image)}
            alt={_t("m_bb40b6c2")}
          />
        )}
        <label>{_t("m_7d53ab4c")}<input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              if (!e.target.files[0]) return;
              setConfirmed(false);
              try {
                setImage(await readImage(e.target.files[0]));
              } catch (err) {
                notify(err.message);
              }
            }}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            required
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />{_t("m_a0867c05")}</label>
        <label className="checkbox">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />{_t("m_4c142c33")}</label>
        <p className="muted">{_t("m_b8024758")}</p>
        <button
          className="primary"
          disabled={busy || !image || !confirmed || !consent}
        >
          {busy ? _t("m_c4320737") : _t("m_0e67156d")}
        </button>
      </form>
    </Modal>
  );
}
