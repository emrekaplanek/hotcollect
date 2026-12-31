import * as WebBrowser from "expo-web-browser";
import React from "react";
import { useAdPrivacy } from "@/lib/ads";
import { API_URL } from "@/lib/config";
import { Button, Row } from "@/ui/kit";

const pages = [["privacy", "Gizlilik politikası"], ["kvkk", "KVKK aydınlatma metni"], ["terms", "Kullanım koşulları"], ["cookies", "Çerez politikası"]];
/** The texts live on the web, so a correction reaches every installed app at once. */
export function LegalLinks() {
  const adPrivacy = useAdPrivacy();
  return (
    <Row wrap>
      {pages.map(([page, title]) => <Button key={page} kind="link" title={title} onPress={() => void WebBrowser.openBrowserAsync(`${API_URL}/#${page}`)} />)}
      {adPrivacy ? <Button kind="link" title="Reklam izni tercihlerim" onPress={adPrivacy} /> : null}
    </Row>
  );
}
