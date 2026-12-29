import { useRouter } from "expo-router";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useResource } from "@/lib/state";
import { profileRoute, SpaceCard } from "@/screens/social";
import { Button, confirm, Field, Resource, Row, Screen, Sheet, Steps, Toggle } from "@/ui/kit";

export default function GarageSettings() {
  const { revision, act, busy, mine } = useApp();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Data | null>(null);
  const state = useResource<Data>("/community/spaces?page=" + page, revision);
  return (
    <Screen title="Garajlarım" subtitle="Koleksiyonun özel kalır. Her garaja göstermek istediğin araçları seç.">
      <Button kind="primary" icon={Plus} title="Yeni garaj" onPress={() => setEdit({ name: "", description: "", public: true })} />
      <Row>
        {mine?.username ? <Button title="Profilimi görüntüle" onPress={() => router.push(profileRoute(mine.username))} style={{ flex: 1 }} /> : null}
        <Button title="Paylaşım ayarları" onPress={() => router.push("/settings")} style={{ flex: 1 }} />
      </Row>
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.map((s: Data) => (
              <SpaceCard key={s.id} space={s}>
                <Row>
                  <Button compact icon={Pencil} title="Düzenle" onPress={() => setEdit(s)} />
                  {s.is_default ? null : <Button compact kind="danger" icon={Trash2} title="Sil" disabled={busy} onPress={() => confirm("Garajı sil", "Bu garaj silinsin mi? Koleksiyonun korunur.", "Sil", () => void act(() => request(`/community/spaces/${s.id}?version=${s.version}`, undefined, "DELETE"), "Garaj silindi."))} />}
                </Row>
              </SpaceCard>
            ))}
            <Steps page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
      {edit ? (
        <Sheet title={edit.id ? "Garajı düzenle" : "Yeni garaj"} close={() => setEdit(null)}>
          <Field label="Garaj adı" maxLength={80} value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
          <Field label="Açıklama" multiline maxLength={500} value={edit.description ?? ""} onChangeText={(description) => setEdit({ ...edit, description })} />
          <Toggle label="Profilimde herkese açık göster" value={!!edit.public} onChange={(open) => setEdit({ ...edit, public: open })} />
          <Button kind="primary" title="Kaydet" loading={busy} disabled={!edit.name.trim()} onPress={async () =>
            (await act(() => request("/community/spaces" + (edit.id ? `/${edit.id}` : ""), { name: edit.name, description: edit.description ?? "", public: !!edit.public, version: edit.version ?? 0 }, edit.id ? "PUT" : "POST"), "Garaj kaydedildi.")) && setEdit(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
