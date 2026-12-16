import React, { useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import { request, readImage, imageUrl } from "../lib";

export default function PhotoContribution({
  variantId,
  catalog,
  initialImage = null,
  close,
}) {
  const { act, busy, notify } = useApp();
  const [image, setImage] = useState(initialImage);
  const [confirmed, setConfirmed] = useState(false);
  const [consent, setConsent] = useState(false);
  return (
    <Modal title="Katalog Fotoğrafı Katkısı" close={close}>
      <p>
        <strong>{catalog?.title}</strong> · {catalog?.sku} ·{" "}
        {catalog?.release_year} · {catalog?.body_color} · {catalog?.wheel_types}
      </p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!image || !consent || !confirmed)
            return notify("Fotoğrafı ve onaylarını kontrol et.");
          if (
            await act(
              () =>
                request("/photo-contributions", {
                  variantId,
                  image,
                  consent,
                  variantConfirmed: confirmed,
                }),
              "Fotoğraf admin onayına gönderildi.",
            )
          )
            close();
        }}
      >
        {image && (
          <img
            className="copy-photo"
            src={imageUrl(image)}
            alt="Katkı için seçtiğin fotoğraf"
          />
        )}
        <label>
          Fotoğraf seç / değiştir
          <input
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
          />
          Fotoğraftaki aracın seçtiğim araç olduğunu doğruluyorum.
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
          />
          Fotoğraf bana ait; HotCollect kataloğunda herkes tarafından
          kullanılmasına izin veriyorum. İznimi Profil’den geri çekebilirim.
        </label>
        <p className="muted">
          Bu araç için ilk onaylanan katkın 1 Hot Point kazandırır.
        </p>
        <button
          className="primary"
          disabled={busy || !image || !confirmed || !consent}
        >
          {busy ? "Gönderiliyor…" : "Admin onayına gönder"}
        </button>
      </form>
    </Modal>
  );
}
