import React, { useState } from "react";
import { DELETE_PHRASE, useApp } from "@/lib/state";
import { Button, Field, Sheet, T } from "@/ui/kit";

/** Accepts any letter case and a keyboard without the Turkish İ. */
const plain = (text: string) => text.trim().replace(/[iıİ]/g, "I").toUpperCase();
export function DeleteAccount() {
  const { session, busy, deleteAccount } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (session?.owner) return <T kind="muted">Kurucu Admin hesabı korunur ve buradan silinemez.</T>;
  const close = () => {
    if (busy) return;
    setOpen(false);
    setText("");
  };
  return (
    <>
      <Button kind="danger" title="Hesabımı Sil" onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title="Hesabını sil" close={close}>
          <T kind="strong">Bu işlem geri alınamaz.</T>
          <T>Koleksiyonun, listelerin, garajın, fotoğrafların, taramaların, taleplerin ve Hot Point’lerin kalıcı olarak silinir. Tüm cihazlardaki oturumların kapanır.</T>
          <T>Topluluk gönderilerinin metni ve fotoğrafı silinir; başkalarının yanıtları kalır ve gönderi “Silinmiş kullanıcı” olarak görünür. Yayımlanan katalog fotoğrafların da kaldırılır.</T>
          <Field label={`Onaylamak için ${DELETE_PHRASE} yaz`} value={text} onChangeText={setText} editable={!busy} autoCapitalize="characters" autoCorrect={false} maxLength={30} />
          <Button kind="danger" title="Hesabımı Kalıcı Olarak Sil" loading={busy} disabled={plain(text) !== plain(DELETE_PHRASE)} onPress={() => void deleteAccount()} />
          <Button title="Vazgeç" disabled={busy} onPress={close} />
        </Sheet>
      ) : null}
    </>
  );
}
