import { getCulture, t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import * as WebBrowser from "expo-web-browser";
import React from "react";
import { useAdPrivacy } from "@/lib/ads";
import { API_URL } from "@/lib/config";
import { Button, Row } from "@/ui/kit";

const pages = [["privacy", "Gizlilik politikası"], ["kvkk", "KVKK aydınlatma metni"], ["terms", "Kullanım koşulları"], ["cookies", "Çerez politikası"]];
/** The texts live on the web, so a correction reaches every installed app at once. */
export function LegalLinks() {
  useHCTranslation(["common","legal"]);

  const adPrivacy = useAdPrivacy();
  return (
    <Row wrap>
      {pages.map(([page, title]) => <Button key={page} kind="link" title={_ui(title)} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/${getCulture()==="tr-TR"?"tr":"en"}/app#${page}`)} />)}
      {adPrivacy ? <Button kind="link" title={_t("m_b2bce0f7")} onPress={adPrivacy} /> : null}
    </Row>
  );
}
