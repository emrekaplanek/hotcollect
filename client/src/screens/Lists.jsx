import { listDisplayName, t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import PostComposer from "./PostComposer";
import React, { lazy, Suspense, useState } from "react";
import { Heart, Plus, Pencil, Trash2 } from "lucide-react";
import { useApp, useResource, Resource, go } from "../App";
import { Empty, VehicleCard, Modal, Pager, usePageSize } from "../components";
import { request, defaultInstance, readImage } from "../lib";
import { InstanceForm } from "./Collection";
const CollectionListPicker = lazy(() => import("./CollectionListPicker"));
export default function Lists({ id }) {
  useHCTranslation(["common","lists"]);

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
          <h1>{id ? listDisplayName(state.data?.list) || _t("m_6703cd33") : _t("m_9d8bad15")}</h1>
          <p>
            {id
              ? state.data?.list?.description
              : _t("m_8aaa3bc2")}
          </p>
        </div>
        {!id && (
          <button
            className="primary"
            onClick={() => setEditor({ name: "", description: "" })}
          >
            <Plus size={18} />{_t("m_ca4873af")}</button>
        )}
      </div>
      {id && (
        <div className="actions">
          <button className="primary" onClick={() => setCollectionPicker(true)}>
            <Plus size={18} />{_t("m_5ef129ed")}</button>
          <button onClick={() => setSharing(true)}>{_t("m_54a3c9c4")}</button>
          <a className="button" href="#catalog">{_t("m_e16266fa")}</a>
        </div>
      )}
      {sharing && <PostComposer list={id} close={() => setSharing(false)} />}
      {collectionPicker && (
        <Suspense fallback={<p role="status">{_t("m_abe5c31d")}</p>}>
          <CollectionListPicker
            listId={id}
            close={() => setCollectionPicker(false)}
          />
        </Suspense>
      )}
      {id && (
        <a href="#lists" className="back-link">{_t("m_48e7c774")}</a>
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
                      {listDisplayName(l)}
                    </a>
                  </h2>
                  <p>{l.description || _t("m_f4ad06fa")}</p>
                  <strong>{_t("m_a70e105d", {p0: l.count})}</strong>
                  <div className="actions">
                    <button
                      className="icon-button"
                      aria-label={_t("m_01a06983", {p0: listDisplayName(l)})}
                      onClick={() => setEditor(l)}
                    >
                      <Pencil size={17} />
                    </button>
                    <button
                      className="icon-button danger"
                      aria-label={listDisplayName(l) + " sil"}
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
                          >{_t("m_9e939ab5")}</button>
                        )}
                        <button
                          disabled={busy || lists.length < 2}
                          aria-label={_t("m_25fa9551", {p0: i.catalog.title})}
                          onClick={() => setMoving(i)}
                        >{_t("m_4b25cc9e")}</button>
                        <button
                          className="icon-button danger"
                          aria-label={_t("m_5f5779cb", {p0: i.catalog.title})}
                          title={_t("m_adf2f4f5")}
                          onClick={() => setRemove({ item: i })}
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                        <label className="button small">{_t("m_21de9371")}<input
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
                                  _t("m_47cad15f"),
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
              title={_t("m_3e156acb")}
              text={_t("m_f51aed59")}
              action={
                <button
                  className="primary"
                  onClick={() => setCollectionPicker(true)}
                >{_t("m_5ef129ed")}</button>
              }
            />
          )
        }
      </Resource>
      {editor && (
        <Modal
          title={editor.id ? _t("m_47434584") : _t("m_ca4873af")}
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
                  _t("m_48bcd400"),
                )
              )
                setEditor(null);
            }}
          >
            <label>{_t("m_ac9842d0")}<input
                required
                maxLength={80}
                value={editor.name}
                onChange={(e) => setEditor({ ...editor, name: e.target.value })}
              />
            </label>
            <label>{_t("m_3ed27d84")}<textarea
                maxLength={1000}
                value={editor.description}
                onChange={(e) =>
                  setEditor({ ...editor, description: e.target.value })
                }
              />
            </label>
            <button className="primary" disabled={busy}>{_t("m_80a231d5")}</button>
          </form>
        </Modal>
      )}
      {remove && (
        <Modal
          title={
            remove.item ? _t("m_cced0354") : _t("m_e8ee7d00")
          }
          close={() => setRemove(null)}
        >
          <p>
            <strong>
              {remove.item ? remove.item.catalog.title : remove.name}
            </strong>{" "}
            {remove.item
              ? _t("m_122f9160")
              : _t("m_548f9edf")}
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
                  remove.item ? _t("m_46bf648e") : _t("m_5de906fa"),
                )
              ) {
                setRemove(null);
                if (!remove.item) go("lists");
              }
            }}
          >
            {remove.item ? _t("m_53ae6695") : _t("m_cce6b72a")}
          </button>
        </Modal>
      )}
      {moving && (
        <Modal title={_t("m_2e988413")} close={() => setMoving(null)}>
          <p>
            <strong>{moving.catalog.title}</strong>{" "}{_t("m_940b6217")}</p>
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
                        _t("m_2ad2e81f", {p0: listDisplayName(l)}),
                      )
                    )
                      setMoving(null);
                  }}
                >
                  {listDisplayName(l)}
                  <span>{_t("m_c259fd0c", {p0: l.count})}</span>
                </button>
              ))}
          </div>
        </Modal>
      )}
      {purchase && (
        <Modal
          title={
            purchase.owned ? _t("m_216682c6") : _t("m_9e939ab5")
          }
          close={() => setPurchase(null)}
        >
          {purchase.owned && (
            <p>{_t("m_6c5e4efb")}</p>
          )}
          <InstanceForm
            initial={defaultInstance}
            busy={busy}
            submit={async (instance) => {
              if (
                await act(
                  () =>
                    request(_t("m_faa79352", {p0: id}), {
                      variantId: purchase.variant_id,
                      instance,
                      addCopy: purchase.owned,
                    }),
                  _t("m_7b7172f3"),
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
