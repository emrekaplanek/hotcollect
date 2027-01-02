import React from "react";
import { Camera, Image as ImageIcon, Crop, Trash2 } from "lucide-react";
import { t } from "../locale";
import { useLocale } from "../i18n";
import { imageUrl } from "../lib";
import ScanArtwork from "../ScanArtwork";

export default function LoosePhotoSlots({
  images,
  disabled,
  take,
  gallery,
  edit,
  remove,
}) {
  useLocale("common");
  const slots = [
    "Front",
    "Base",
    ...images
      .filter((p) => p.slot !== "Front" && p.slot !== "Base")
      .map((p) => p.slot),
  ];
  return (
    <section className="loose-photo-section">
      <h3>{t("feedback.twoPhotos")}</h3>
      <p className="muted">{t("feedback.photoHint")}</p>
      <div className="loose-photo-slots">
        {slots.map((slot, n) => {
          const index = images.findIndex((p) => p.slot === slot),
            photo = images[index];
          const label =
            n < 2
              ? t(
                  slot === "Base"
                    ? "feedback.basePhoto"
                    : "feedback.frontPhoto",
                )
              : t("m_046ccb5b", { p0: index + 1 });
          return (
            <article className="loose-photo-slot" key={slot} data-slot={slot}>
              <h3>{label}</h3>
              <div className="loose-photo-frame">
                {photo ? (
                  <img
                    src={imageUrl(photo)}
                    alt={t("m_39da4e65", { p0: index + 1 })}
                  />
                ) : (
                  <ScanArtwork type={slot === "Base" ? "Base" : "Loose"} />
                )}
              </div>
              {photo && (
                <div className="actions">
                  <button
                    className="icon-button"
                    disabled={disabled}
                    aria-label={t("m_4d399fb9", { p0: index + 1 })}
                    onClick={() => edit(index)}
                  >
                    <Crop size={17} />
                  </button>
                  <button
                    className="icon-button danger"
                    disabled={disabled}
                    aria-label={t("m_73dc981a", { p0: index + 1 })}
                    onClick={() => remove(index)}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              )}
              {n < 2 && (
                <div className="loose-photo-inputs">
                  <button
                    disabled={disabled || (!photo && images.length >= 3)}
                    aria-label={t(
                      photo ? "feedback.replaceAngle" : "feedback.addAngle",
                      { angle: label },
                    )}
                    onClick={() => take(slot)}
                  >
                    <Camera size={17} />
                    <span>{t("m_d114cc60")}</span>
                  </button>
                  <button
                    disabled={disabled || (!photo && images.length >= 3)}
                    onClick={() => gallery(slot)}
                  >
                    <ImageIcon size={17} />
                    <span>{t("m_74c4f5d3")}</span>
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
