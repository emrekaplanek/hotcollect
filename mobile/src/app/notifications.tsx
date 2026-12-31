import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { toRoute } from "@/lib/links";
import { useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Badge, Button, Empty, Panel, Resource, Row, Screen, Steps, T, useFocusRevision } from "@/ui/kit";

export default function Notifications() {
  useHCTranslation(["common"]);

  const { revision, act, busy } = useApp();
  const router = useRouter();
  const visit = useFocusRevision();
  const [page, setPage] = useState(1);
  const community = useResource<Data>("/community/notices?page=" + page, revision + visit);
  const requests = useResource<Data[]>("/notifications", revision + visit);
  return (
    <Screen title={_t("m_341083b0")}>
      <T kind="h2">{_t("m_91da2721")}</T>
      <Resource state={community}>
        {(data) => {
          const items: Data[] = Array.isArray(data) ? data : data.items || [];
          return (
            <>
              {!items.length ? <T kind="muted">{_t("m_ea5c79f6")}</T> : null}
              {items.some((n) => !n.read_at) ? <Button title={_t("m_c8af52dd")} disabled={busy} onPress={() => void act(() => request("/community/notices/read", {}, "PUT"), _t("m_515c75ff"))} /> : null}
              {items.map((n) => (
                <Panel key={n.id}>
                  <Row>{n.read_at ? null : <Badge text={_t("m_3079523a")} tone="accent" />}<T kind="small">{moment(n.created_at)}</T></Row>
                  <T>{n.message}</T>
                  <Button compact title={_t("m_76652113")} onPress={() => router.push(toRoute(n.destination) as Href)} style={{ alignSelf: "flex-start" }} />
                </Panel>
              ))}
              <Steps page={page} setPage={setPage} more={!!data.hasMore} />
            </>
          );
        }}
      </Resource>
      <T kind="h2">{_t("m_46116f3f")}</T>
      <Resource state={requests}>
        {(rows) => rows.length ? rows.map((n) => (
          <Panel key={n.id}>
            <Row>{n.read_at ? null : <Badge text={_t("m_3079523a")} tone="accent" />}<T kind="small">{moment(n.created_at)}</T></Row>
            <T>{n.message}</T>
            <Row wrap>
              {n.variant_id ? <Button compact title={_t("m_44862288")} onPress={() => router.push(`/vehicle/${n.variant_id}`)} /> : null}
              {n.request_id ? <Button compact title={_t("m_ac12a964")} onPress={() => router.push("/requests")} /> : null}
              {n.read_at ? null : <Button compact title={_t("m_311c1e11")} disabled={busy} onPress={() => void act(() => request(`/notifications/${n.id}/read`, {}, "PUT"))} />}
            </Row>
          </Panel>
        )) : <Empty title={_t("m_661b7ec3")} text={_t("m_77a112b9")} />}
      </Resource>
    </Screen>
  );
}
