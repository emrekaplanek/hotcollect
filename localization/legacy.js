// Only static UI labels from loaded namespaces; never feed catalogue fields or member-written content into this lookup.
let bundles = new Map(),
  aliases = new Map();
export function legacyMessageKey(data, source) {
  const entries = Object.entries(data || {});
  if (
    entries.length !== bundles.size ||
    entries.some(([namespace, values]) => bundles.get(namespace) !== values)
  ) {
    bundles = new Map(entries);
    aliases = new Map();
    for (const [namespace, values] of entries)
      for (const [key, value] of Object.entries(values))
        if (
          typeof value === "string" &&
          !value.includes("{{") &&
          !aliases.has(value)
        )
          aliases.set(value, namespace + ":" + key);
  }
  return aliases.get(source) || null;
}
