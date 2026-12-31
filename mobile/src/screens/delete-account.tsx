import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React, { useState } from "react";
import { DELETE_PHRASE, useApp } from "@/lib/state";
import { Button, Field, Sheet, T } from "@/ui/kit";

/** Accepts any letter case and a keyboard without the Turkish İ. */
const plain = (text: string) => text.trim().replace(/[iıİ]/g, "I").toUpperCase();
export function DeleteAccount() {
  useHCTranslation(["common","deleteaccount"]);

  const { session, busy, deleteAccount } = useApp();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  if (session?.owner) return <T kind="muted">{_t("m_31c657b9")}</T>;
  const close = () => {
    if (busy) return;
    setOpen(false);
    setText("");
  };
  return (
    <>
      <Button kind="danger" title={_t("m_5245b52d")} onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title={_t("m_9ce84a32")} close={close}>
          <T kind="strong">{_t("m_39a1984c")}</T>
          <T>{_t("m_21bee539")}</T>
          <T>{_t("m_6d636d92")}</T>
          <Field label={_t("m_331dd3ed", {p0: DELETE_PHRASE})} value={text} onChangeText={setText} editable={!busy} autoCapitalize="characters" autoCorrect={false} maxLength={30} />
          <Button kind="danger" title={_t("m_c596b16c")} loading={busy} disabled={plain(text) !== plain(DELETE_PHRASE)} onPress={() => void deleteAccount()} />
          <Button title={_t("m_5ad62e9f")} disabled={busy} onPress={close} />
        </Sheet>
      ) : null}
    </>
  );
}
