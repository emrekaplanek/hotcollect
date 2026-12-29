import { ChevronDown, ChevronUp } from "lucide-react-native";
import React, { useState } from "react";
import { View } from "react-native";
import { useApp, useColors } from "@/lib/state";
import { accountKey, usePreference } from "@/lib/storage";
import { Button, Field, Panel, Row, T, Tap } from "@/ui/kit";

export type Saved = { name: string; query: string };
/** At most ten; a filter saved under the same name replaces the old one. */
export const addFilter = (saved: Saved[], name: string, query: string) => [...saved.filter((s) => s.name !== name), { name, query }].slice(-10);
export const validFilters = (v: unknown): Saved[] =>
  Array.isArray(v) ? v.filter((x) => typeof x?.name === "string" && typeof x?.query === "string").slice(0, 10) : [];

export function Disclosure({ title, children, open: initial = false }: { title: string; children: React.ReactNode; open?: boolean }) {
  const c = useColors();
  const [open, setOpen] = useState(initial);
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <Panel style={{ paddingVertical: 4 }}>
      <Tap label={`${title}, ${open ? "açık" : "kapalı"}`} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", minHeight: 44, gap: 8 }}>
        <T kind="h3" style={{ flex: 1 }}>{title}</T>
        <Icon size={19} color={c.muted} />
      </Tap>
      {open ? <View style={{ gap: 12, paddingBottom: 12 }}>{children}</View> : null}
    </Panel>
  );
}
export function SavedFilters({ page, query, active, apply }: { page: "catalog" | "collection"; query: string; active: boolean; apply: (query: string) => void }) {
  const { session } = useApp();
  const [stored, save] = usePreference<Saved[]>(accountKey(session?.publicId, "saved-filters-" + page), []);
  const [name, setName] = useState("");
  const saved = validFilters(stored);
  // Nothing to apply and nothing worth saving yet.
  if (!saved.length && !active) return null;
  return (
    <Disclosure title={`Kayıtlı filtreler (${saved.length})`}>
      <T kind="small">Bu hesap için yalnız bu cihazda saklanır.</T>
      {saved.map((f) => (
        <Row key={f.name}>
          <Button title={f.name} label={`${f.name} filtresini uygula`} onPress={() => apply(f.query)} style={{ flex: 1 }} />
          <Button kind="link" title="Kaldır" label={`${f.name} kayıtlı filtresini kaldır`} onPress={() => save(saved.filter((s) => s !== f))} />
        </Row>
      ))}
      <Field label="Filtre adı" maxLength={50} value={name} onChangeText={setName} placeholder="Örn. Kartonetli Premium" />
      <Button title="Mevcut filtreyi kaydet" disabled={!name.trim()} onPress={() => (save(addFilter(saved, name.trim(), query)), setName(""))} />
    </Disclosure>
  );
}
