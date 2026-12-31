import { listDisplayName, t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { useRouter } from "expo-router";
import { Heart, Pencil, Plus, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import { View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { Button, confirm, Empty, Field, IconButton, Panel, Resource, Row, Screen, Sheet, T, Tap } from "@/ui/kit";

export default function Lists() {
  useHCTranslation(["common"]);

  const { revision, act, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const state = useResource<Data[]>("/lists", revision);
  const [editor, setEditor] = useState<Data | null>(null);
  return (
    <Screen title={_t("m_9d8bad15")} subtitle={_t("m_8aaa3bc2")}>
      <Button kind="primary" icon={Plus} title={_t("m_ca4873af")} onPress={() => setEditor({ name: "", description: "" })} />
      <Resource state={state}>
        {(lists) => lists.length ? lists.map((l) => (
          <Panel key={l.id}>
            <Tap label={_t("m_8166f007", {p0: listDisplayName(l), p1: l.count})} onPress={() => router.push(`/lists/${l.id}`)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Heart size={26} color={c.accentText} />
              <View style={{ flex: 1, gap: 2 }}>
                <T kind="h3">{listDisplayName(l)}</T>
                <T kind="muted">{l.description || _t("m_f4ad06fa")}</T>
                <T kind="small">{_t("m_a70e105d", {p0: l.count})}</T>
              </View>
            </Tap>
            <Row style={{ justifyContent: "flex-end" }}>
              <IconButton icon={Pencil} size={18} label={_t("m_01a06983", {p0: listDisplayName(l)})} onPress={() => setEditor(l)} />
              <IconButton icon={Trash2} size={18} label={_t("m_aaf8db89", {p0: listDisplayName(l)})} disabled={busy} onPress={() => confirm(_t("m_e8ee7d00"), _t("m_ef1f1695", {p0: listDisplayName(l)}), _t("m_cce6b72a"),
                () => void act(() => request(`/lists/${l.id}`, undefined, "DELETE"), _t("m_5de906fa")))} />
            </Row>
          </Panel>
        )) : <Empty icon={Heart} title={_t("m_56450dd2")} />}
      </Resource>
      {editor ? (
        <Sheet title={editor.id ? _t("m_47434584") : _t("m_ca4873af")} close={() => setEditor(null)}>
          <Field label={_t("m_ac9842d0")} maxLength={80} value={editor.name} onChangeText={(name) => setEditor({ ...editor, name })} />
          <Field label={_t("m_3ed27d84")} multiline maxLength={1000} value={editor.description ?? ""} onChangeText={(description) => setEditor({ ...editor, description })} />
          <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!editor.name.trim()} onPress={async () =>
            (await act(() => request(editor.id ? `/lists/${editor.id}` : "/lists", { name: editor.name, description: editor.description ?? "" }, editor.id ? "PUT" : "POST"), _t("m_48bcd400"))) && setEditor(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
