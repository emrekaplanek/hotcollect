import { type Href, useRouter } from "expo-router";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { toRoute } from "@/lib/links";
import { useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Badge, Button, Empty, Panel, Resource, Row, Screen, Steps, T, useFocusRevision } from "@/ui/kit";

export default function Notifications() {
  const { revision, act, busy } = useApp();
  const router = useRouter();
  const visit = useFocusRevision();
  const [page, setPage] = useState(1);
  const community = useResource<Data>("/community/notices?page=" + page, revision + visit);
  const requests = useResource<Data[]>("/notifications", revision + visit);
  return (
    <Screen title="Bildirimler">
      <T kind="h2">Topluluk bildirimleri</T>
      <Resource state={community}>
        {(data) => {
          const items: Data[] = Array.isArray(data) ? data : data.items || [];
          return (
            <>
              {!items.length ? <T kind="muted">Henüz topluluk bildirimi yok.</T> : null}
              {items.some((n) => !n.read_at) ? <Button title="Tümünü okundu işaretle" disabled={busy} onPress={() => void act(() => request("/community/notices/read", {}, "PUT"), "Okundu olarak işaretlendi.")} /> : null}
              {items.map((n) => (
                <Panel key={n.id}>
                  <Row>{n.read_at ? null : <Badge text="Yeni" tone="accent" />}<T kind="small">{moment(n.created_at)}</T></Row>
                  <T>{n.message}</T>
                  <Button compact title="Görüntüle" onPress={() => router.push(toRoute(n.destination) as Href)} style={{ alignSelf: "flex-start" }} />
                </Panel>
              ))}
              <Steps page={page} setPage={setPage} more={!!data.hasMore} />
            </>
          );
        }}
      </Resource>
      <T kind="h2">Araç ve talep bildirimleri</T>
      <Resource state={requests}>
        {(rows) => rows.length ? rows.map((n) => (
          <Panel key={n.id}>
            <Row>{n.read_at ? null : <Badge text="Yeni" tone="accent" />}<T kind="small">{moment(n.created_at)}</T></Row>
            <T>{n.message}</T>
            <Row wrap>
              {n.variant_id ? <Button compact title="Aracı Gör" onPress={() => router.push(`/vehicle/${n.variant_id}`)} /> : null}
              {n.request_id ? <Button compact title="Talebe Git" onPress={() => router.push("/requests")} /> : null}
              {n.read_at ? null : <Button compact title="Okundu İşaretle" disabled={busy} onPress={() => void act(() => request(`/notifications/${n.id}/read`, {}, "PUT"))} />}
            </Row>
          </Panel>
        )) : <Empty title="Henüz bildirim yok." text="Doğrulama taleplerinle ilgili gelişmeler burada görünecek." />}
      </Resource>
    </Screen>
  );
}
