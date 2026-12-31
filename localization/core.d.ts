export const languages: ReadonlyArray<{code: string;short:string;name:string}>;
export const fallbackLanguage: string;
export function normalizeLanguage(value: unknown): 'tr-TR'|'en-US'|null;
export function messageKey(value: string): string;
export function browserLanguage(values?:readonly string[]): 'tr-TR'|'en-US';
export function systemListKey(list:{kind?:string|null;name?:string|null}|null|undefined):'m_6a4ea07a'|'lists.default.selling'|'lists.default.favorites'|null;
export function percentText(value:number,culture:string):string;
