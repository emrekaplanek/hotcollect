import PostComposer from "./PostComposer";
import React, { lazy, Suspense, useState } from "react";
import { Heart, Plus, Pencil, Trash2 } from "lucide-react";
import { useApp, useResource, Resource, go } from "../App";
import { Empty, VehicleCard, Modal, Pager, usePageSize } from "../components";
import { request, defaultInstance, readImage } from "../lib";
import { InstanceForm } from "./Collection";
const CollectionListPicker = lazy(() => import("./CollectionListPicker"));
export default function Lists({ id }) {
  const { revision, lists, open, chooseList, act, busy, notify } = useApp();
  const [sharing, setSharing] = useState(false);
  const [editor, setEditor] = useState(null),
    [collectionPicker, setCollectionPicker] = useState(false),
    [remove, setRemove] = useState(null),
    [purchase, setPurchase] = useState(null),
    [moving, setMoving] = useState(null),
    [page, setPage] = useState(1),
    [pageSize, setPageSize] = usePageSize();
  const state = useResource(
    id ? `/lists/${id}/items?page=${page}&pageSize=${pageSize}` : "/lists",
    revision,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{id ? state.data?.list?.name || "Listem" : "Listelerim"}</h1>
          <p>
            {id
              ? state.data?.list?.description
              : "Hayalindeki araçlardan takas için ayırdıklarına."}
          </p>
        </div>
        {!id && (
          <button
            className="primary"
            onClick={() => setEditor({ name: "", description: "" })}
          >
            <Plus size={18} />
            Yeni Liste Oluştur
          </button>
        )}
      </div>
      {id && (
        <div className="actions">
          <button className="primary" onClick={() => setCollectionPicker(true)}>
            <Plus size={18} />
            Koleksiyonumdan Ekle
          </button>
          <button onClick={() => setSharing(true)}>Toplulukta paylaş</button>
          <a className="button" href="#catalog">
            Katalogdan Ekle
          </a>
        </div>
      )}
      {sharing && <PostComposer list={id} close={() => setSharing(false)} />}
      {collectionPicker && (
        <Suspense fallback={<p role="status">Koleksiyon yükleniyor…</p>}>
          <CollectionListPicker
            listId={id}
            close={() => setCollectionPicker(false)}
          />
        </Suspense>
      )}
      {id && (
        <a href="#lists" className="back-link">
          ← Tüm Listelerim
        </a>
      )}
      <Resource state={state}>
        {(d) =>
          !id ? (
            <div className="series-grid">
              {d.map((l) => (
                <article className="list-card" key={l.id}>
                  <Heart />
                  <h2>
                    {/* The link's ::after covers the card, so the whole card opens the list. */}
                    <a className="list-card-link" href={"#lists/" + l.id}>
                      {l.name}
                    </a>
                  </h2>
                  <p>{l.description || "Kendi seçkini oluştur."}</p>
                  <strong>{l.count} çeşit</strong>
                  <div className="actions">
                    <button
                      className="icon-button"
                      aria-label={l.name + " düzenle"}
                      onClick={() => setEditor(l)}
                    >
                      <Pencil size={17} />
                    </button>
                    <button
                      className="icon-button danger"
                      aria-label={l.name + " sil"}
                      onClick={() => setRemove(l)}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : d.items.length ? (
            <>
              <div className="vehicle-grid">
                {d.items.map((i) => (
                  <VehicleCard
                    key={i.variant_id}
                    item={i}
                    open={open}
                    pickList={chooseList}
                    extra={
                      <div className="list-item-actions">
                        {d.list.kind === "wishlist" && (
                          <button
                            disabled={busy}
                            onClick={() => setPurchase(i)}
                          >
                            Satın Aldım
                          </button>
                        )}
                        <button
                          disabled={busy || lists.length < 2}
                          aria-label={i.catalog.title + " başka listeye taşı"}
                          onClick={() => setMoving(i)}
                        >
                          Taşı
                        </button>
                        <button
                          className="icon-button danger"
                          aria-label={i.catalog.title + " listeden çıkar"}
                          title="Listeden çıkar"
                          onClick={() => setRemove({ item: i })}
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                        <label className="button small">
                          Fotoğraf
                          <input
                            className="sr-only"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={async (e) => {
                              const file = e.target.files[0];
                              e.target.value = "";
                              if (!file) return;
                              try {
                                const image = await readImage(file);
                                await act(
                                  () =>
                                    request("/photos", {
                                      variantId: i.variant_id,
                                      listId: id,
                                      image,
                                    }),
                                  "Kişisel liste fotoğrafı eklendi.",
                                );
                              } catch (err) {
                                notify(err.message);
                              }
                            }}
                          />
                        </label>
                      </div>
                    }
                  />
                ))}
              </div>
              <Pager
                page={page}
                total={d.total}
                size={pageSize}
                setPage={setPage}
                setSize={setPageSize}
              />
            </>
          ) : (
            <Empty
              title="Bu seçki seni bekliyor."
              text="Koleksiyonundan veya katalogdan araç ekleyerek başla."
              action={
                <button
                  className="primary"
                  onClick={() => setCollectionPicker(true)}
                >
                  Koleksiyonumdan Ekle
                </button>
              }
            />
          )
        }
      </Resource>
      {editor && (
        <Modal
          title={editor.id ? "Listeyi Düzenle" : "Yeni Liste Oluştur"}
          close={() => setEditor(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(
                      editor.id ? "/lists/" + editor.id : "/lists",
                      { name: editor.name, description: editor.description },
                      editor.id ? "PUT" : "POST",
                    ),
                  "Liste kaydedildi.",
                )
              )
                setEditor(null);
            }}
          >
            <label>
              Liste adı
              <input
                required
                maxLength={80}
                value={editor.name}
                onChange={(e) => setEditor({ ...editor, name: e.target.value })}
              />
            </label>
            <label>
              Açıklama
              <textarea
                maxLength={1000}
                value={editor.description}
                onChange={(e) =>
                  setEditor({ ...editor, description: e.target.value })
                }
              />
            </label>
            <button className="primary" disabled={busy}>
              Kaydet
            </button>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal
          title={
            remove.item ? "Araç listeden çıkarılsın mı?" : "Liste silinsin mi?"
          }
          close={() => setRemove(null)}
        >
          <p>
            <strong>
              {remove.item ? remove.item.catalog.title : remove.name}
            </strong>{" "}
            {remove.item
              ? "bu listeden çıkarılacak. Koleksiyonun ve katalog etkilenmez."
              : "listesi kalıcı olarak silinecek. İçindeki araçlar yalnız bu listeden çıkar; koleksiyonun ve katalog etkilenmez."}
          </p>
          <button
            className="danger"
            disabled={busy}
            onClick={async () => {
              if (
                await act(
                  () =>
                    request(
                      remove.item
                        ? `/lists/${id}/items/${remove.item.variant_id}`
                        : "/lists/" + remove.id,
                      undefined,
                      "DELETE",
                    ),
                  remove.item ? "Araç listeden çıkarıldı." : "Liste silindi.",
                )
              ) {
                setRemove(null);
                if (!remove.item) go("lists");
              }
            }}
          >
            {remove.item ? "Listeden Çıkar" : "Listeyi Sil"}
          </button>
        </Modal>
      )}
      {moving && (
        <Modal title="Başka Listeye Taşı" close={() => setMoving(null)}>
          <p>
            <strong>{moving.catalog.title}</strong> bu listeden çıkarılıp
            seçtiğin listeye taşınır. Kişisel liste fotoğrafları da taşınır.
          </p>
          <div className="stack">
            {lists
              .filter((l) => l.id !== id)
              .map((l) => (
                <button
                  key={l.id}
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await act(
                        () =>
                          request(
                            `/lists/${id}/items/${moving.variant_id}/move`,
                            { targetListId: l.id },
                          ),
                        `${l.name} listesine taşındı.`,
                      )
                    )
                      setMoving(null);
                  }}
                >
                  {l.name}
                  <span>{l.count} araç</span>
                </button>
              ))}
          </div>
        </Modal>
      )}
      {purchase && (
        <Modal
          title={
            purchase.owned ? "Yeni Kopyayla Koleksiyona Aktar" : "Satın Aldım"
          }
          close={() => setPurchase(null)}
        >
          {purchase.owned && (
            <p>
              Bu çeşit zaten koleksiyonunda. Yeni bir fiziksel kopya eklenir.
            </p>
          )}
          <InstanceForm
            initial={defaultInstance}
            busy={busy}
            submit={async (instance) => {
              if (
                await act(
                  () =>
                    request(`/lists/${id}/purchase`, {
                      variantId: purchase.variant_id,
                      instance,
                      addCopy: purchase.owned,
                    }),
                  "Koleksiyona eklendi ve istek listesinden çıkarıldı.",
                )
              )
                setPurchase(null);
            }}
          />
        </Modal>
      )}
    </>
  );
}
