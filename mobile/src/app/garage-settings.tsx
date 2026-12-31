import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import { Pencil, Plus, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useResource } from "@/lib/state";
import { profileRoute, SpaceCard } from "@/screens/social";
import { Button, confirm, Field, Resource, Row, Screen, Sheet, Steps, Toggle } from "@/ui/kit";

export default function GarageSettings() {
  useHCTranslation(["common"]);

  const { revision, act, busy, mine } = useApp();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Data | null>(null);
  const state = useResource<Data>("/community/spaces?page=" + page, revision);
  return (
    <Screen title={_t("m_ac66e00f")} subtitle={_t("m_fa0ca31b")}>
      <Button kind="primary" icon={Plus} title={_t("m_9c8ebdef")} onPress={() => setEdit({ name: "", description: "", public: true })} />
      <Row>
        {mine?.username ? <Button title={_t("m_d8b3ea84")} onPress={() => router.push(profileRoute(mine.username))} style={{ flex: 1 }} /> : null}
        <Button title={_t("m_66774c8c")} onPress={() => router.push("/settings")} style={{ flex: 1 }} />
      </Row>
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.map((s: Data) => (
              <SpaceCard key={s.id} space={s}>
                <Row>
                  <Button compact icon={Pencil} title={_t("m_4d81c255")} onPress={() => setEdit(s)} />
                  {s.is_default ? null : <Button compact kind="danger" icon={Trash2} title={_t("m_40bc51c7")} disabled={busy} onPress={() => confirm(_t("m_3339bced"), _t("m_f3d959f0"), _t("m_40bc51c7"), () => void act(() => request(`/community/spaces/${s.id}?version=${s.version}`, undefined, "DELETE"), _t("m_93038c40")))} />}
                </Row>
              </SpaceCard>
            ))}
            <Steps page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
      {edit ? (
        <Sheet title={edit.id ? _t("m_3759341f") : _t("m_9c8ebdef")} close={() => setEdit(null)}>
          <Field label={_t("m_58124f86")} maxLength={80} value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
          <Field label={_t("m_3ed27d84")} multiline maxLength={500} value={edit.description ?? ""} onChangeText={(description) => setEdit({ ...edit, description })} />
          <Toggle label={_t("m_e226d950")} value={!!edit.public} onChange={(open) => setEdit({ ...edit, public: open })} />
          <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!edit.name.trim()} onPress={async () =>
            (await act(() => request("/community/spaces" + (edit.id ? `/${edit.id}` : ""), { name: edit.name, description: edit.description ?? "", public: !!edit.public, version: edit.version ?? 0 }, edit.id ? "PUT" : "POST"), _t("m_b79f4d26"))) && setEdit(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
