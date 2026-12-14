import React, { useEffect, useState } from "react";
import { useApp, useResource, Resource, Kpi } from "../App";
import { VehicleCard, Empty, Pager, Modal } from "../components";
import { request, defaultInstance, readImage, money } from "../lib";
export function InstanceForm({ initial = defaultInstance, submit, busy }) {
  const [i, setI] = useState({ ...defaultInstance, ...initial });
  const change = (k, v) => setI((old) => ({ ...old, [k]: v }));
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        submit(i);
      }}
    >
      <div className="form-grid">
        <label>
          Kondisyon
          <select
            value={i.condition}
            onChange={(e) => change("condition", e.target.value)}
          >
            {[
              ["Unknown", "Bilinmiyor"],
              ["Mint", "Kusursuz"],
              ["Good", "İyi"],
              ["Worn", "Yıpranmış"],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Ambalaj
          <select
            value={i.packaging}
            onChange={(e) => change("packaging", e.target.value)}
          >
            {[
              ["Unknown", "Bilinmiyor"],
              ["Carded", "Kartonetli"],
              ["Loose", "Kartonetsiz"],
            ].map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Alış fiyatı
          <input
            type="number"
            min="0"
            max="999999999999"
            step="0.01"
            inputMode="decimal"
            value={i.purchasePrice ?? ""}
            onChange={(e) =>
              change(
                "purchasePrice",
                e.target.value === "" ? null : Number(e.target.value),
              )
            }
            placeholder="Bilinmiyorsa boş bırak"
          />
        </label>
        <label>
          Para birimi
          <select
            value={i.currency}
            onChange={(e) => change("currency", e.target.value)}
          >
            {["TRY", "USD", "EUR", "GBP", "JPY"].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Satın alma tarihi
          <input
            type="date"
            value={i.purchaseDate || ""}
            onChange={(e) => change("purchaseDate", e.target.value || null)}
          />
        </label>
      </div>
      <label>
        Kişisel not
        <textarea
          maxLength={4000}
          value={i.notes}
          onChange={(e) => change("notes", e.target.value)}
        />
      </label>
      <button className="primary" disabled={busy}>
        {busy ? "Kaydediliyor…" : "Kaydet"}
      </button>
    </form>
  );
}
export default function Collection() {
  const { revision, open, wish, act, busy, notify } = useApp();
  const [q, setQ] = useState(""),
    [term, setTerm] = useState(""),
    [page, setPage] = useState(1),
    [packaging, setPackaging] = useState(""),
    [view, setView] = useState("cards"),
    [selected, setSelected] = useState(null),
    [edit, setEdit] = useState(null);
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const state = useResource(
      "/collection?" + new URLSearchParams({ q: term, packaging, page }),
      revision,
    ),
    stats = useResource("/statistics", revision);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">SANA AİT BİR DÜNYA</p>
          <h1>Koleksiyonum</h1>
          <p>Varyantların, fiziksel kopyaların, hikâyelerin.</p>
        </div>
        <a className="button primary" href="#catalog">
          + Araç Ekle
        </a>
      </div>
      <div className="kpi-grid">
        <Kpi label="Fiziksel araç" value={stats.data?.totals.physical_count} />
        <Kpi
          label="Benzersiz varyant"
          value={stats.data?.totals.variant_count}
        />
        <Kpi
          label="Tamamlanan seri"
          value={stats.data?.totals.completed_series}
        />
      </div>
      <div className="catalog-toolbar">
        <label className="search-field">
          <input
            aria-label="Koleksiyonumda ara"
            placeholder="Garajında ara…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Ambalaj filtresi</span>
          <select
            value={packaging}
            onChange={(e) => {
              setPackaging(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tüm ambalajlar</option>
            <option value="Carded">Kartonetli</option>
            <option value="Loose">Kartonetsiz</option>
          </select>
        </label>
        <div className="segmented">
          <button
            aria-pressed={view === "cards"}
            onClick={() => setView("cards")}
          >
            Kart
          </button>
          <button
            aria-pressed={view === "table"}
            onClick={() => setView("table")}
          >
            Tablo
          </button>
        </div>
      </div>
      <Resource state={state}>
        {(d) =>
          d.items.length ? (
            <>
              <div
                className={view === "cards" ? "vehicle-grid" : "vehicle-list"}
              >
                {d.items.map((item) => (
                  <VehicleCard
                    key={item.id}
                    item={item}
                    open={open}
                    wishlist={wish}
                    extra={
                      <button onClick={() => setSelected(item)}>
                        Kopyalar · {item.quantity}
                      </button>
                    }
                  />
                ))}
              </div>
              <Pager page={page} total={d.total} setPage={setPage} />
            </>
          ) : (
            <Empty
              action={
                <a className="button primary" href="#scan">
                  İlk Aracını Tara
                </a>
              }
            />
          )
        }
      </Resource>
      {selected && <Copies item={selected} close={() => setSelected(null)} />}
    </>
  );
}
function Copies({ item, close }) {
  const { revision, act, busy, notify } = useApp();
  const state = useResource(`/collection/${item.id}/instances`, revision),
    [edit, setEdit] = useState(null),
    [remove, setRemove] = useState(null);
  return (
    <Modal title={item.catalog.title + " · Fiziksel Kopyalar"} close={close}>
      <Resource state={state}>
        {(data) => (
          <div className="stack">
            {data.map((i) => (
              <article className="panel" key={i.id}>
                {i.photo_id && (
                  <img
                    className="copy-photo"
                    src={"/api/v1/photos/" + i.photo_id}
                    alt="Kişisel araç fotoğrafı"
                  />
                )}
                <strong>
                  {
                    {
                      Carded: "Kartonetli",
                      Loose: "Kartonetsiz",
                      Unknown: "Ambalaj bilinmiyor",
                    }[i.packaging]
                  }
                </strong>
                <p>
                  {
                    {
                      Mint: "Kusursuz",
                      Good: "İyi",
                      Worn: "Yıpranmış",
                      Unknown: "Kondisyon bilinmiyor",
                    }[i.condition]
                  }{" "}
                  ·{" "}
                  {i.purchase_price !== null
                    ? money(i.purchase_price, i.currency)
                    : "Alış fiyatı girilmedi"}
                </p>
                <p>{i.notes}</p>
                <div className="actions">
                  <button onClick={() => setEdit(i)}>Düzenle</button>
                  <button className="danger" onClick={() => setRemove(i)}>
                    Kopyayı Çıkar
                  </button>
                  <label className="button">
                    Kişisel Fotoğraf
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={async (e) => {
                        try {
                          const image = await readImage(e.target.files[0]);
                          await act(
                            () =>
                              request("/photos", {
                                variantId: item.variant_id,
                                instanceId: i.id,
                                image,
                              }),
                            "Kişisel fotoğrafın kaydedildi.",
                          );
                        } catch (err) {
                          notify(err.message);
                        }
                      }}
                    />
                  </label>
                </div>
              </article>
            ))}
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                act(
                  () =>
                    request("/collection", {
                      variantId: item.variant_id,
                      instance: defaultInstance,
                      addCopy: true,
                    }),
                  "Yeni fiziksel kopya eklendi.",
                )
              }
            >
              + Bir Kopya Daha Ekle
            </button>
          </div>
        )}
      </Resource>
      {edit && (
        <Modal title="Fiziksel Kopyayı Düzenle" close={() => setEdit(null)}>
          <InstanceForm
            initial={{
              ...edit,
              purchasePrice:
                edit.purchase_price === null
                  ? null
                  : Number(edit.purchase_price),
              purchaseDate: edit.purchase_date?.slice(0, 10),
            }}
            busy={busy}
            submit={async (i) => {
              if (
                await act(
                  () => request("/instances/" + edit.id, i, "PUT"),
                  "Kopya güncellendi.",
                )
              )
                setEdit(null);
            }}
          />
        </Modal>
      )}
      {remove && (
        <Modal
          title="Fiziksel kopya çıkarılsın mı?"
          close={() => setRemove(null)}
        >
          <p>
            Yalnızca bu kopya ve ona ait kişisel fotoğraflar kaldırılır. Son
            kopyaysa varyant koleksiyonundan çıkar.
          </p>
          <button
            className="danger"
            disabled={busy}
            onClick={async () => {
              if (
                await act(
                  () =>
                    request(
                      `/instances/${remove.id}?version=${remove.version}`,
                      undefined,
                      "DELETE",
                    ),
                  "Kopya çıkarıldı.",
                )
              ) {
                setRemove(null);
                close();
              }
            }}
          >
            Kopyayı Çıkar
          </button>
        </Modal>
      )}
    </Modal>
  );
}
