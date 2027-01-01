import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { PackageSearch, X } from "lucide-react";
import { useApp } from "../App";
import { Modal } from "../components";
import { imageUrl, isProductCode, readImage, request, shrinkImage } from "../lib";
import { ScanOption } from "./ScanOptions";
import "../missingVehicle.css";

const MAX_PHOTOS = 3;

// "This car is missing from the catalog": photos and a name go to the admin panel. Nothing is asked from Gemini here.
// `ai` is what the member's own AI scan already read; every value stays editable.
export default function MissingVehicle({
  images = [],
  packaging = "Unknown",
  query = "",
  code = "",
  ai = null,
  look = "",
}) {
  useHCTranslation(["common","missingvehicle"]);

  const { session } = useApp();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  if (!session?.authenticated) return null;
  const title = sent ? _t("m_2ac4d528") : _t("m_c1be8639");
  const form = open && (
    <ReportForm
      {...{ images, packaging, query, code, ai }}
      close={() => setOpen(false)}
      done={() => {
        setSent(true);
        setOpen(false);
      }}
    />
  );
  // Beside the other choices of a scan result, or alone under an empty search.
  // Right in the message that AI knows the car but the catalog does not.
  if (look === "now")
    return (
      <>
        <button
          className="primary"
          disabled={sent}
          onClick={() => setOpen(true)}
        >
          <PackageSearch size={22} aria-hidden="true" />
          {sent ? title : _t("m_82cabdc4")}
        </button>
        {form}
      </>
    );
  if (look === "tile")
    return (
      <>
        <ScanOption
          icon={PackageSearch}
          title={title}
          hint={_t("m_ecc81b32")}
          disabled={sent}
          onClick={() => setOpen(true)}
        />
        {form}
      </>
    );
  return (
    <div className="missing-offer">
      <p>{_t("m_57558835")}</p>
      <button disabled={sent} onClick={() => setOpen(true)}>
        <PackageSearch size={18} aria-hidden="true" />
        {title}
      </button>
      {form}
    </div>
  );
}

function ReportForm({ images, packaging, query, code, ai, close, done }) {
  useHCTranslation(["common","missingvehicle"]);

  const { session, act, busy, notify } = useApp();
  const typed = query.trim();
  const typedCode = isProductCode(typed);
  const aiName = (ai?.modelName || "").slice(0, 160);
  const [photos, setPhotos] = useState(images.slice(0, MAX_PHOTOS));
  const [name, setName] = useState(typed && !typedCode ? typed : aiName);
  const [sku, setSku] = useState(
    (typedCode ? typed : ai?.productCode || code || "")
      .slice(0, 40)
      .toUpperCase(),
  );
  const [note, setNote] = useState("");
  const [review, setReview] = useState(false);
  const [share, setShare] = useState(false);
  const ready = photos.length > 0 && review && share && (name.trim() || sku.trim());
  return (
    <Modal title={_t("m_be1a395e")} close={close}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ready) return;
          if (
            await act(
              async () =>
                request("/missing-vehicles", {
                  images: await Promise.all(photos.map(shrinkImage)),
                  packaging,
                  modelName: name,
                  sku,
                  note,
                  reviewConsent: review,
                  shareConsent: share,
                  client: "web",
                }),
              _t("m_b6e041b6"),
            )
          )
            done();
        }}
      >
        {photos.length > 0 && (
          <div className="missing-photos">
            {photos.map((image, i) => (
              <figure key={i}>
                <img
                  src={imageUrl(image)}
                  alt={_t("m_904bc548", {p0: i + 1})}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={_t("m_73dc981a", {p0: i + 1})}
                  onClick={() => setPhotos(photos.filter((_, n) => n !== i))}
                >
                  <X size={16} />
                </button>
              </figure>
            ))}
          </div>
        )}
        {photos.length < MAX_PHOTOS && (
          <label>
            {photos.length ? _t("m_185da2aa") : _t("m_52612fea")}{" "}{_t("m_df0f3fe2")}{" "}{MAX_PHOTOS})
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={async (e) => {
                const file = e.target.files[0];
                e.target.value = "";
                if (!file) return;
                try {
                  const image = await readImage(file);
                  setPhotos((old) => [...old, image].slice(0, MAX_PHOTOS));
                } catch (error) {
                  notify(error.message);
                }
              }}
            />
          </label>
        )}
        <label>{_t("m_7d045f16")}<input
            maxLength={160}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={_t("m_ce8897c8")}
          />
        </label>
        {aiName && name === aiName && (
          <small>{_t("m_dcaf84f8")}</small>
        )}
        <label>{_t("m_3a0eb76f")}<input
            maxLength={40}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            placeholder={_t("m_2abbc97e")}
          />
        </label>
        <label>{_t("m_4b51c6bb")}<textarea
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={_t("m_71c6a34e")}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={review}
            onChange={(e) => setReview(e.target.checked)}
          />
          <span>{_t("m_08c6c46e")}{session.aiTrial && (
              <>
                {" "}{_t("m_5e57c599")}</>
            )}
          </span>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={share}
            onChange={(e) => setShare(e.target.checked)}
          />
          <span>{_t("m_6e28eab3")}</span>
        </label>
        {!(review && share) && (
          <small>{_t("m_3b0848a0")}</small>
        )}
        <div className="modal-actions">
          <button type="button" onClick={close}>{_t("m_5ad62e9f")}</button>
          <button className="primary" disabled={busy || !ready}>
            {busy ? _t("m_c4320737") : "Bildir"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
