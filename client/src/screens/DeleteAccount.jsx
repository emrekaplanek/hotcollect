import React, { useState } from "react";
import { Modal } from "../components";
import { useApp } from "../App";
import { request } from "../lib";

const PHRASE = "HESABIMI SİL";
// Accepts any letter case and a keyboard without the Turkish İ.
const plain = (text) => text.trim().replace(/[iıİ]/g, "I").toUpperCase();

export default function DeleteAccount() {
  const { act, busy, session } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (session.owner)
    return (
      <p className="muted">Kurucu Admin hesabı korunur ve buradan silinemez.</p>
    );
  return (
    <>
      <button className="danger" onClick={() => setOpen(true)}>
        Hesabımı Sil
      </button>
      {open && (
        <Modal title="Hesabını sil" close={() => !busy && setOpen(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
                await request("/account/delete", { confirmation: PHRASE });
                // A full load drops every private response still in memory.
                window.location.replace("/");
              });
            }}
          >
            <p>
              <strong>Bu işlem geri alınamaz.</strong> Koleksiyonun, listelerin,
              garajın, fotoğrafların, taramaların, taleplerin ve Hot Point’lerin
              kalıcı olarak silinir. Tüm cihazlardaki oturumların kapanır.
            </p>
            <p>
              Topluluk gönderilerinin metni ve fotoğrafı silinir; başkalarının
              yanıtları kalır ve gönderi “Silinmiş kullanıcı” olarak görünür.
              Yayımlanan katalog fotoğrafların da kaldırılır.
            </p>
            <label>
              Onaylamak için {PHRASE} yaz
              <input
                autoComplete="off"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </label>
            <div className="actions">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Vazgeç
              </button>
              <button
                className="danger"
                disabled={busy || plain(text) !== plain(PHRASE)}
              >
                {busy ? "Siliniyor…" : "Hesabımı Kalıcı Olarak Sil"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
