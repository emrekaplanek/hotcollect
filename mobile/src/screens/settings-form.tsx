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
  const { act, busy, notify } = useApp();
  const navigation = useNavigation();
  const [value, setValue] = useState<Data>(stored.value);
  const dirty = JSON.stringify(value) !== JSON.stringify(stored.value);
  const set = (name: string, next: unknown) => setValue((old) => write(old, name, next));
  usePreventRemove(dirty && !busy, ({ data }) => confirm("Kaydedilmemiş değişiklikler", "Değişikliklerin kaydedilmedi. Yine de çıkılsın mı?", "Çık", () => navigation.dispatch(data.action)));
  const save = () => {
    let ready = value;
    for (const name of [...numbers, ...optional]) {
      const text = String(read(value, name) ?? "").trim().replace(",", ".");
      if (!text && optional.includes(name)) {
        ready = write(ready, name, null);
        continue;
      }
      const number = Number(text || NaN);
      if (!Number.isFinite(number)) return notify("Sayı alanlarını kontrol et.");
      ready = write(ready, name, number);
    }
    const send = () => void act(() => request(path, { value: ready, version: stored.version }, "PUT"), "Ayarlar kaydedildi.");
    const lines = (risks?.(ready, stored.value) ?? []).filter(Boolean);
    if (lines.length) confirm("Bu değişikliği onaylıyor musun?", lines.join("\n\n"), "Onayla ve kaydet", send);
    else send();
  };
  return (
    <>
      {children({
        field: (name, label, { secret, ...more } = {}) => (
          <Field key={name} label={label} {...more} value={String(read(value, name) ?? "")} onChangeText={(v) => set(name, v)} autoCapitalize="none" autoCorrect={false} autoComplete="off"
            secureTextEntry={secret} keyboardType={numbers.includes(name) || optional.includes(name) ? "decimal-pad" : "default"} />
        ),
        toggle: (name, label, hint, disabled) => <Toggle key={name} label={label} hint={hint} disabled={disabled} value={!!read(value, name)} onChange={(v) => set(name, v)} />,
        set, value,
      })}
      {dirty ? <T kind="small" accessibilityLiveRegion="polite">Kaydedilmemiş değişiklik var.</T> : null}
      <Row wrap>
        <Button kind="primary" title="Kaydet" loading={busy} disabled={!dirty} onPress={save} style={{ flexGrow: 1 }} />
        <Button title="Vazgeç" disabled={busy || !dirty} onPress={() => setValue(stored.value)} />
      </Row>
      {stored.updatedAt ? <T kind="small">Son değişiklik: {moment(stored.updatedAt)}</T> : null}
    </>
  );
}
