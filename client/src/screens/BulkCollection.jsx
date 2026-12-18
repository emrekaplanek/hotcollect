import React, { useEffect, useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import { request } from "../lib";

export default function BulkCollection({ items, mode, close, done }) {
  const { lists, act, busy } = useApp();
  const [target, setTarget] = useState(""),
    [condition, setCondition] = useState(""),
    [packaging, setPackaging] = useState(""),
    [copies, setCopies] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    if (mode !== "edit") return;
    const controller = new AbortController();
    // Keep simultaneous requests bounded even when a page contains 200 variants.
    (async () => {
      const result = [];
      for (let start = 0; start < items.length; start += 5) {
        const groups = await Promise.all(
          items.slice(start, start + 5).map(async (item) => {
            const rows = await request(
              `/collection/${item.id}/instances`,
              undefined,
              undefined,
              controller.signal,
            );
            return rows.map((row) => ({ ...row, title: item.catalog.title }));
          }),
        );
        result.push(...groups.flat());
        if (result.length > 200)
          throw new Error(
            "En fazla 200 fiziksel kopyayı birlikte düzenleyebilirsin. Daha az çeşit seç.",
          );
      }
      if (!controller.signal.aborted) setCopies(result);
    })().catch((e) => {
      if (e.name !== "AbortError") setError(e.message);
    });
    return () => controller.abort();
  }, [mode]);
  return (
    <Modal
      title={
        mode === "list"
          ? "Seçilenleri listeye ekle"
          : "Fiziksel kopyaları birlikte düzenle"
      }
      close={close}
    >
      <p>
        <strong>{items.length} çeşit seçildi.</strong>{" "}
        {mode === "edit"
          ? "Bu çeşitlerin tüm fiziksel kopyaları aşağıdadır. Mevcut filtre yalnız çeşitleri seçer; düzenleme tüm kopyalara uygulanır."
          : "Araçlar koleksiyonunda kalır. Listede zaten bulunanlar tekrar eklenmez."}
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          const success = await act(
            () =>
              mode === "list"
                ? request(`/lists/${target}/items/bulk`, {
                    variantIds: items.map((item) => item.variant_id),
                  })
                : request(
                    "/instances/bulk",
                    {
                      instances: copies.map((copy) => ({
                        id: copy.id,
                        version: copy.version,
                      })),
                      condition: condition || null,
                      packaging: packaging || null,
                    },
                    "PUT",
                  ),
            mode === "list"
              ? "Seçilen araçlar listeye eklendi."
              : "Seçilen fiziksel kopyalar güncellendi.",
          );
          if (success) done();
        }}
      >
        {mode === "list" ? (
          <label>
            Hedef liste
            <select
              required
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              <option value="">Liste seç</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            {!copies && !error && (
              <p role="status">Fiziksel kopyalar okunuyor…</p>
            )}
            {copies && (
              <>
                <p>
                  <strong>{copies.length} fiziksel kopya güncellenecek.</strong>{" "}
                  Değiştirme seçeneği mevcut değeri korur.
                </p>
                <details>
                  <summary>Kopyaları incele ({copies.length})</summary>
                  <ul>
                    {copies.map((copy) => (
                      <li key={copy.id}>
                        {copy.title} ·{" "}
                        {
                          {
                            Carded: "Kartonetli",
                            Loose: "Kartonetsiz",
                            Unknown: "Ambalaj bilinmiyor",
                          }[copy.packaging]
                        }{" "}
                        ·{" "}
                        {
                          {
                            Mint: "Kusursuz",
                            Good: "İyi",
                            Worn: "Yıpranmış",
                            Unknown: "Kondisyon bilinmiyor",
                          }[copy.condition]
                        }
                      </li>
                    ))}
                  </ul>
                </details>
              </>
            )}
            <label>
              Kondisyon
              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
              >
                <option value="">Değiştirme</option>
                <option value="Unknown">Bilinmiyor</option>
                <option value="Mint">Kusursuz</option>
                <option value="Good">İyi</option>
                <option value="Worn">Yıpranmış</option>
              </select>
            </label>
            <label>
              Ambalaj
              <select
                value={packaging}
                onChange={(e) => setPackaging(e.target.value)}
              >
                <option value="">Değiştirme</option>
                <option value="Unknown">Bilinmiyor</option>
                <option value="Carded">Kartonetli</option>
                <option value="Loose">Kartonetsiz</option>
              </select>
            </label>
          </>
        )}
        <button
          className="primary"
          disabled={
            busy ||
            !!error ||
            (mode === "list"
              ? !target
              : !copies?.length || (!condition && !packaging))
          }
        >
          {busy
            ? "Kaydediliyor…"
            : mode === "list"
              ? "Listeye ekle"
              : "Değişiklikleri uygula"}
        </button>
      </form>
    </Modal>
  );
}
