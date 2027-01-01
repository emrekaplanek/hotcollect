import * as WebBrowser from "expo-web-browser";
import React, { useState } from "react";
import { API_URL } from "@/lib/config";
import { useLocale as useHCTranslation } from "@/lib/i18n";
import { getCulture, t as _t } from "@/lib/locale-core";
import { useApp } from "@/lib/state";
import { accountKey, usePreference } from "@/lib/storage";
import { Button, Check2, T } from "@/ui/kit";

/** Remembered per account on this device. The server refuses a new post without the acceptance. */
export function useRules() {
  const { session } = useApp();
  const [accepted, accept, ready] = usePreference(accountKey(session?.publicId, "community-rules"), false);
  // The box stays visible while it is being ticked, and is gone the next time.
  const [asked, setAsked] = useState(false);
  return { accepted, ask: ready && (!accepted || asked), accept: (value: boolean) => (setAsked(true), accept(value)) };
}
export function RulesAcceptance({ rules }: { rules: ReturnType<typeof useRules> }) {
  useHCTranslation(["common"]);

  return (
    <>
      <T kind="small">{_t("rules.summary")}</T>
      <Button kind="link" title={_t("rules.read")} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/${getCulture() === "tr-TR" ? "tr" : "en"}/app#terms`)} />
      {rules.ask ? <Check2 label={_t("rules.accept")} value={rules.accepted} onChange={rules.accept} /> : null}
    </>
  );
}
