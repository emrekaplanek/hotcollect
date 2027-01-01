import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React from "react";
import { View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Badge, Button, confirm, Panel, Resource, Row, T } from "@/ui/kit";

/** Browsers and apps where this account is signed in. */
export function Sessions() {
  useHCTranslation(["common","sessions"]);

  const { act, busy, revision } = useApp();
  const sessions = useResource<Data[]>("/sessions", revision);
  return (
    <>
      <View style={{ gap: 6 }}>
        <T kind="h2">{_t("m_03465520")}</T>
        <T>{_t("m_a5fa46eb")}</T>
      </View>
      <Resource state={sessions} rows={1}>
        {(list) => list.length ? (
          <>
            {list.map((s) => {
              const name = s.device || (s.kind === "mobile" ? _t("m_c15d2b33") : _t("m_83cc94e5"));
              return (
                <Panel key={s.id}>
                  <Row wrap><T kind="strong">{name}</T>{s.current ? <Badge text={_t("m_de520893")} tone="accent" /> : null}</Row>
                  <T kind="muted">{_t("m_66cd2b19")}{" "}{moment(s.created_at)}{" "}{_t("m_e9a9129b")}{" "}{moment(s.last_used_at)}</T>
                  {!s.current ? <Button compact kind="danger" title={_t("m_38953314")} label={_t("m_1aa1c99a", {p0: name})} disabled={busy} style={{ alignSelf: "flex-start" }}
                    onPress={() => void act(() => request("/sessions/" + s.id, undefined, "DELETE"), _t("m_58107e5a"))} /> : null}
                </Panel>
              );
            })}
            {list.some((s) => !s.current) ? <Button kind="danger" title={_t("m_e965313c")} disabled={busy}
              onPress={() => confirm(_t("m_c78b8b79"), _t("m_af62e19d"), _t("m_66e09026"), () => void act(() => request("/sessions/revoke-others", {}), _t("m_1d3ae4c8")))} /> : null}
          </>
        ) : <T kind="muted">{_t("m_fae0afeb")}</T>}
      </Resource>
    </>
  );
}
