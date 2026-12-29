import React from "react";
import { View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Badge, Button, confirm, Panel, Resource, Row, T } from "@/ui/kit";

/** Browsers and apps where this account is signed in. */
export function Sessions() {
  const { act, busy, revision } = useApp();
  const sessions = useResource<Data[]>("/sessions", revision);
  return (
    <>
      <View style={{ gap: 6 }}>
        <T kind="h2">Açık oturumlar</T>
        <T>Hesabının açık olduğu tarayıcılar ve mobil uygulamalar. Tanımadığın bir oturum görürsen kapat.</T>
      </View>
      <Resource state={sessions} rows={1}>
        {(list) => list.length ? (
          <>
            {list.map((s) => {
              const name = s.device || (s.kind === "mobile" ? "Mobil uygulama" : "Tarayıcı");
              return (
                <Panel key={s.id}>
                  <Row wrap><T kind="strong">{name}</T>{s.current ? <Badge text="Bu cihaz" tone="accent" /> : null}</Row>
                  <T kind="muted">Giriş: {moment(s.created_at)} · Son kullanım: {moment(s.last_used_at)}</T>
                  {!s.current ? <Button compact kind="danger" title="Oturumu Sonlandır" label={`Oturumu Sonlandır: ${name}`} disabled={busy} style={{ alignSelf: "flex-start" }}
                    onPress={() => void act(() => request("/sessions/" + s.id, undefined, "DELETE"), "Oturum kapatıldı.")} /> : null}
                </Panel>
              );
            })}
            {list.some((s) => !s.current) ? <Button kind="danger" title="Diğer Tüm Oturumları Kapat" disabled={busy}
              onPress={() => confirm("Diğer oturumları kapat", "Bu cihaz dışındaki tüm oturumlar kapatılsın mı? Diğer cihazlarda yeniden giriş yapman gerekir.", "Kapat", () => void act(() => request("/sessions/revoke-others", {}), "Diğer oturumlar kapatıldı."))} /> : null}
          </>
        ) : <T kind="muted">Bu profil için kayıtlı oturum yok.</T>}
      </Resource>
    </>
  );
}
