// Pure shared rules. Currency and catalogue identities are independent of language.
export const languages = Object.freeze([
  { code: "tr-TR", short: "tr", name: "Türkçe" },
  { code: "en-US", short: "en", name: "English" },
]);
export const fallbackLanguage = "en-US";
export function normalizeLanguage(value) {
  const v = String(value || "")
    .replace("_", "-")
    .toLowerCase();
  return v === "tr" || v === "tr-tr"
    ? "tr-TR"
    : v === "en" || v.startsWith("en-")
      ? "en-US"
      : null;
}
export function messageKey(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return "m_" + (hash >>> 0).toString(16).padStart(8, "0");
}
export function browserLanguage(values = []) {
  return values.map(normalizeLanguage).find(Boolean) || fallbackLanguage;
}

// Match only unrenamed system lists. Member-created list names are never translated.
export function systemListKey(list){
 const defaults={wishlist:['Almak İstediklerim','m_6a4ea07a'],selling:['Satmayı Planladıklarım','lists.default.selling'],favorites:['Favorilerim','lists.default.favorites']};
 const value=defaults[list?.kind];return value&&list?.name===value[0]?value[1]:null;
}

export function percentText(value,culture){
 return new Intl.NumberFormat(culture,{style:'percent',maximumFractionDigits:1}).format(Number(value)/100);
}
