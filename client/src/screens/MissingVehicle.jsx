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
  const { session } = useApp();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  if (!session?.authenticated) return null;
  const title = sent ? "Bildirimin gönderildi" : "Koleksiyonda eksik, bildir";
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
          {sent ? title : "Hemen bildir"}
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
          hint="Katalogda yoksa bize gönder"
          disabled={sent}
          onClick={() => setOpen(true)}
        />
        {form}
      </>
    );
  return (
    <div className="missing-offer">
      <p>Araç katalogda hiç yoksa bize fotoğrafıyla bildirebilirsin.</p>
      <button disabled={sent} onClick={() => setOpen(true)}>
        <PackageSearch size={18} aria-hidden="true" />
        {title}
      </button>
      {form}
    </div>
  );
}

function ReportForm({ images, packaging, query, code, ai, close, done }) {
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
    <Modal title="Eksik Aracı Bildir" close={close}>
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
              "Bildirimin yönetime iletildi. Sonucu Bildirimler sayfanda görürsün.",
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
                  alt={"Bildireceğin araç fotoğrafı " + (i + 1)}
                />
                <button
                  type="button"
                  className="icon-button"
                  aria-label={"Fotoğraf " + (i + 1) + " kaldır"}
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
            {photos.length ? "Başka fotoğraf ekle" : "Aracın fotoğrafı"} (en
            fazla {MAX_PHOTOS})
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
        <label>
          Araç adı
          <input
            maxLength={160}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Örn. Fiat 500 Topolino"
          />
        </label>
        {aiName && name === aiName && (
          <small>Adı yapay zekâ önerdi. Yanlışsa düzelt.</small>
        )}
        <label>
          Ürün kodu (biliyorsan)
          <input
            maxLength={40}
            value={sku}
            onChange={(e) => setSku(e.target.value)}
            placeholder="Örn. CFH97"
          />
        </label>
        <label>
          Not (isteğe bağlı)
          <textarea
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Renk, seri veya başka bir ayrıntı"
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={review}
            onChange={(e) => setReview(e.target.checked)}
          />
          <span>
            Fotoğrafımı yöneticilerin incelemesine ve gerekirse Google Gemini ile
            değerlendirmesine izin veriyorum. Fotoğrafta kişi, plaka veya özel
            bilgi yok.
            {session.aiTrial && (
              <>
                {" "}
                Deneme sürümünde Google'ın ücretsiz hizmeti kullanılır: Google
                fotoğrafı ürünlerini geliştirmek için kullanabilir ve çalışanları
                inceleyebilir. 18 yaşından büyüğüm.
              </>
            )}
          </span>
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={share}
            onChange={(e) => setShare(e.target.checked)}
          />
          <span>
            Fotoğraf bana ait; araç eklenirse katalogda herkese gösterilebilir. İznimi Profil’den geri çekebilirim.
          </span>
        </label>
        {!(review && share) && (
          <small>Göndermek için iki izni de işaretle.</small>
        )}
        <div className="modal-actions">
          <button type="button" onClick={close}>
            Vazgeç
          </button>
          <button className="primary" disabled={busy || !ready}>
            {busy ? "Gönderiliyor…" : "Bildir"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
