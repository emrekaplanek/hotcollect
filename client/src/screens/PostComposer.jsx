import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request, readImage, imageUrl } from "../lib";
export default function PostComposer({
  close,
  variant = null,
  space = null,
  list = null,
}) {
  const { act, busy, revision, session } = useApp();
  const categories = useResource("/community/categories", revision);
  const [form, set] = useState({
    kind: "Topic",
    postType: variant ? "Vehicle" : space || list ? "Showcase" : "Update",
    title: "",
    body: "",
    category: "",
    variant,
    space,
    list,
    photoConsent: false,
  });
  const [image, setImage] = useState(null),
    [error, setError] = useState("");
  return (
    <Modal title="Toplulukta paylaş" close={close}>
      <form
        className="community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (
            await act(
              () =>
                request("/community/content", {
                  ...form,
                  category:
                    form.category || "00000000-0000-0000-0000-000000000102",
                  image,
                }),
              image
                ? "Paylaşımın gönderildi; fotoğraf incelendikten sonra yayımlanacak."
                : "Paylaşımın yayımlandı.",
            )
          )
            close();
        }}
      >
        <label>
          Paylaşım türü
          <select
            value={form.postType}
            onChange={(e) => set({ ...form, postType: e.target.value })}
          >
            <option value="Update">Koleksiyon hikâyesi</option>
            <option value="Vehicle">Yeni araç</option>
            <option value="Showcase">Garaj / liste vitrini</option>
            <option value="Question">Soru</option>
            <option value="Guide">Rehber ve deneyim</option>
          </select>
        </label>
        <label>
          Başlık
          <input
            required
            maxLength={120}
            value={form.title}
            onChange={(e) => set({ ...form, title: e.target.value })}
          />
        </label>
        <label>
          Ne paylaşmak istersin?
          <textarea
            required
            maxLength={3000}
            rows={4}
            value={form.body}
            onChange={(e) => set({ ...form, body: e.target.value })}
          />
        </label>
        <Resource state={categories}>
          {(d) => (
            <label>
              Kategori
              <select
                value={form.category}
                onChange={(e) => set({ ...form, category: e.target.value })}
              >
                <option value="">Koleksiyon Vitrini</option>
                {d
                  .filter(
                    (c) => !c.archived && (!c.admin_only || session.admin),
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
        </Resource>
        {(variant || space || list) && (
          <p className="status-badge">
            Seçtiğin {variant ? "araç" : space ? "garaj" : "liste"} bu paylaşıma
            bağlanacak.
          </p>
        )}
        <label>
          Fotoğraf ekle (isteğe bağlı)
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              try {
                setError("");
                setImage(await readImage(e.target.files?.[0]));
                set({ ...form, photoConsent: false });
              } catch (err) {
                setError(err.message);
              }
            }}
          />
        </label>
        {image && (
          <>
            <img
              className="social-upload-preview"
              src={imageUrl(image)}
              alt="Paylaşım fotoğrafı önizlemesi"
            />
            <button
              type="button"
              onClick={() => {
                setImage(null);
                set({ ...form, photoConsent: false });
              }}
            >
              Fotoğrafı kaldır
            </button>
            <label className="check">
              <input
                type="checkbox"
                required
                checked={form.photoConsent}
                onChange={(e) =>
                  set({ ...form, photoConsent: e.target.checked })
                }
              />
              Bu fotoğrafı paylaşma hakkım var ve toplulukta yayımlanmasına izin
              veriyorum.
            </label>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <small>
          {image
            ? "Fotoğraflı paylaşımlar fotoğraf incelendikten sonra yayımlanır."
            : "Paylaşımın hemen yayımlanır."}{" "}
          Uygunsuz ifadeler otomatik engellenir. Özel notların ve alış
          bilgilerin eklenmez.
        </small>
        <div className="actions">
          <button type="button" onClick={close}>
            Vazgeç
          </button>
          <button
            className="primary"
            disabled={busy || (!!image && !form.photoConsent)}
          >
            {image ? "Gönder" : "Paylaş"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
