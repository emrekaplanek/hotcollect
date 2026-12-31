import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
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
  useHCTranslation(["common","savedfilters"]);

  const c = useColors();
  const [open, setOpen] = useState(initial);
  const Icon = open ? ChevronUp : ChevronDown;
  return (
    <Panel style={{ paddingVertical: 4 }}>
      <Tap label={_t("m_37859f2a", {p0: title, p1: open ? _t("m_eeca3ed1") : _t("m_c6b158ed")})} onPress={() => setOpen(!open)} style={{ flexDirection: "row", alignItems: "center", minHeight: 44, gap: 8 }}>
        <T kind="h3" style={{ flex: 1 }}>{title}</T>
        <Icon size={19} color={c.muted} />
      </Tap>
      {open ? <View style={{ gap: 12, paddingBottom: 12 }}>{children}</View> : null}
    </Panel>
  );
}
export function SavedFilters({ page, query, active, apply }: { page: "catalog" | "collection"; query: string; active: boolean; apply: (query: string) => void }) {
  useHCTranslation(["common","savedfilters"]);

  const { session } = useApp();
  const [stored, save] = usePreference<Saved[]>(accountKey(session?.publicId, "saved-filters-" + page), []);
  const [name, setName] = useState("");
  const saved = validFilters(stored);
  // Nothing to apply and nothing worth saving yet.
  if (!saved.length && !active) return null;
  return (
    <Disclosure title={_t("m_db88efb0", {p0: saved.length})}>
      <T kind="small">{_t("m_27e6a4ff")}</T>
      {saved.map((f) => (
        <Row key={f.name}>
          <Button title={f.name} label={_t("m_5cdff567", {p0: f.name})} onPress={() => apply(f.query)} style={{ flex: 1 }} />
          <Button kind="link" title={_t("m_2a243d1e")} label={_t("m_1247c6d0", {p0: f.name})} onPress={() => save(saved.filter((s) => s !== f))} />
        </Row>
      ))}
      <Field label={_t("m_7993ad6d")} maxLength={50} value={name} onChangeText={setName} placeholder={_t("m_e84294f7")} />
      <Button title={_t("m_2c85086f")} disabled={!name.trim()} onPress={() => (save(addFilter(saved, name.trim(), query)), setName(""))} />
    </Disclosure>
  );
}
