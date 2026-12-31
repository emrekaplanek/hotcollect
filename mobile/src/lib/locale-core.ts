import {percentText} from "../../../localization/core";
import {systemListKey} from '../../../localization/core';
import { metadataLabel } from "../../../localization/metadata";
import en from "../../../localization/en-US/common.json";
import {
  normalizeLanguage,
  messageKey,
  browserLanguage,
} from "../../../localization/core";
import type { MessageKey } from "../../../localization/keys";
let language: string = browserLanguage([
  Intl.DateTimeFormat().resolvedOptions().locale,
]);
let translator = (
  key: string,
  _values: Record<string, unknown> = {},
  source?: string,
): string => (en as Record<string, string>)[key] ?? source ?? key;
const listeners = new Set<() => void>();
export const getCulture = () => language;
export const subscribeLocale = (fn: () => void) => (
  listeners.add(fn),
  () => {
    listeners.delete(fn);
  }
);
export const configureLocale = (fn: typeof translator) => {
  translator = fn;
};
export function publishLocale(value: string) {
  language = normalizeLanguage(value) || "en-US";
  listeners.forEach((fn) => fn());
}
export function t(
  key: MessageKey,
  values: Record<string, unknown> = {},
): string {
  return translator(key, values);
}
export function ui<T>(source: T): T {
  return (
    typeof source === "string"
      ? translator(messageKey(source), {}, source)
      : source
  ) as T;
}

export const metadata = <T>(kind: string, value: T): T =>
  metadataLabel(kind, value, language);

export function listDisplayName(list:{name?:string|null;kind?:string|null}|null|undefined):string {const key=systemListKey(list);return key?t(key):list?.name||"";}

export const formatPercent=(value:number)=>percentText(value,getCulture());
