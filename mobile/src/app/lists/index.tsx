import { useRouter } from "expo-router";
import { Heart, Pencil, Plus, Trash2 } from "lucide-react-native";
import React, { useState } from "react";
import { View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { Button, confirm, Empty, Field, IconButton, Panel, Resource, Row, Screen, Sheet, T, Tap } from "@/ui/kit";

export default function Lists() {
  const { revision, act, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const state = useResource<Data[]>("/lists", revision);
  const [editor, setEditor] = useState<Data | null>(null);
  return (
    <Screen title="Listelerim" subtitle="Hayalindeki araçlardan takas için ayırdıklarına.">
      <Button kind="primary" icon={Plus} title="Yeni Liste Oluştur" onPress={() => setEditor({ name: "", description: "" })} />
      <Resource state={state}>
        {(lists) => lists.length ? lists.map((l) => (
          <Panel key={l.id}>
            <Tap label={`${l.name}, ${l.count} çeşit. Listeyi aç`} onPress={() => router.push(`/lists/${l.id}`)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
              <Heart size={26} color={c.accentText} />
              <View style={{ flex: 1, gap: 2 }}>
                <T kind="h3">{l.name}</T>
                <T kind="muted">{l.description || "Kendi seçkini oluştur."}</T>
                <T kind="small">{l.count} çeşit</T>
              </View>
            </Tap>
            <Row style={{ justifyContent: "flex-end" }}>
              <IconButton icon={Pencil} size={18} label={`${l.name} düzenle`} onPress={() => setEditor(l)} />
              <IconButton icon={Trash2} size={18} label={`${l.name} sil`} disabled={busy} onPress={() => confirm("Liste silinsin mi?", `${l.name} listesi kalıcı olarak silinecek. İçindeki araçlar yalnız bu listeden çıkar; koleksiyonun ve katalog etkilenmez.`, "Listeyi Sil",
                () => void act(() => request(`/lists/${l.id}`, undefined, "DELETE"), "Liste silindi."))} />
            </Row>
          </Panel>
        )) : <Empty icon={Heart} title="Henüz listen yok." />}
      </Resource>
      {editor ? (
        <Sheet title={editor.id ? "Listeyi Düzenle" : "Yeni Liste Oluştur"} close={() => setEditor(null)}>
          <Field label="Liste adı" maxLength={80} value={editor.name} onChangeText={(name) => setEditor({ ...editor, name })} />
          <Field label="Açıklama" multiline maxLength={1000} value={editor.description ?? ""} onChangeText={(description) => setEditor({ ...editor, description })} />
          <Button kind="primary" title="Kaydet" loading={busy} disabled={!editor.name.trim()} onPress={async () =>
            (await act(() => request(editor.id ? `/lists/${editor.id}` : "/lists", { name: editor.name, description: editor.description ?? "" }, editor.id ? "PUT" : "POST"), "Liste kaydedildi.")) && setEditor(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
