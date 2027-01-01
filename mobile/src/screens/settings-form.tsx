import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useNavigation, usePreventRemove } from "@react-navigation/native";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { useApp } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Button, confirm, Field, Row, T, Toggle } from "@/ui/kit";

const read = (o: any, path: string): any => path.split(".").reduce((v, k) => v?.[k], o);
const write = (o: any, path: string, value: unknown): any => {
  const [head, ...rest] = path.split(".");
  return { ...o, [head]: rest.length ? write(o?.[head] ?? {}, rest.join("."), value) : value };
};
export type Tools = {
  field: (name: string, label: string, more?: { hint?: string; placeholder?: string; secret?: boolean }) => React.ReactElement;
  toggle: (name: string, label: string, hint?: string, disabled?: boolean) => React.ReactElement;
  set: (name: string, value: unknown) => void;
  value: Data;
};
/**
 * One settings record. A save carries the version it was read with, so two administrators cannot overwrite each other.
 * `risks(next, stored)` lists what deserves a second look; saving then asks first. `optional` numbers may stay empty.
 */
export function SettingsForm({ path, stored, numbers = [], optional = [], risks, children }: { path: string; stored: Data; numbers?: string[]; optional?: string[]; risks?: (next: Data, old: Data) => (string | null | false)[]; children: (tools: Tools) => React.ReactNode }) {
  useHCTranslation(["common","settingsform"]);

  const { act, busy, notify } = useApp();
  const navigation = useNavigation();
  const [value, setValue] = useState<Data>(stored.value);
  const dirty = JSON.stringify(value) !== JSON.stringify(stored.value);
  const set = (name: string, next: unknown) => setValue((old) => write(old, name, next));
  usePreventRemove(dirty && !busy, ({ data }) => confirm(_t("m_ec11eaf2"), _t("m_80cd3be0"), _t("m_524be2fa"), () => navigation.dispatch(data.action)));
  const save = () => {
    let ready = value;
    for (const name of [...numbers, ...optional]) {
      const text = String(read(value, name) ?? "").trim().replace(",", ".");
      if (!text && optional.includes(name)) {
        ready = write(ready, name, null);
        continue;
      }
      const number = Number(text || NaN);
      if (!Number.isFinite(number)) return notify(_t("m_2aa99fcc"));
      ready = write(ready, name, number);
    }
    const send = () => void act(() => request(path, { value: ready, version: stored.version }, "PUT"), _t("m_1b181f23"));
    const lines = (risks?.(ready, stored.value) ?? []).filter(Boolean);
    if (lines.length) confirm(_t("m_06c87fb6"), lines.join("\n\n"), _t("m_38a57686"), send);
    else send();
  };
  return (
    <>
      {children({
        field: (name, label, { secret, ...more } = {}) => (
          <Field key={name} label={_ui(label)} {...more} value={String(read(value, name) ?? "")} onChangeText={(v) => set(name, v)} autoCapitalize="none" autoCorrect={false} autoComplete="off"
            secureTextEntry={secret} keyboardType={numbers.includes(name) || optional.includes(name) ? "decimal-pad" : "default"} />
        ),
        toggle: (name, label, hint, disabled) => <Toggle key={name} label={_ui(label)} hint={_ui(hint)} disabled={disabled} value={!!read(value, name)} onChange={(v) => set(name, v)} />,
        set, value,
      })}
      {dirty ? <T kind="small" accessibilityLiveRegion="polite">{_t("m_60b885b8")}</T> : null}
      <Row wrap>
        <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!dirty} onPress={save} style={{ flexGrow: 1 }} />
        <Button title={_t("m_5ad62e9f")} disabled={busy || !dirty} onPress={() => setValue(stored.value)} />
      </Row>
      {stored.updatedAt ? <T kind="small">{_t("m_41424b91")}{" "}{moment(stored.updatedAt)}</T> : null}
    </>
  );
}
