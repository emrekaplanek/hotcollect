// Only small, administrator-managed label dictionaries; this never reads catalogue records or personal data.
export async function readContentPages(readPage) {
  const rows = [];
  for (let page = 1; page <= 10000; page++) {
    const response = await readPage(page),
      items = response?.items ?? [];
    if (!Array.isArray(items)) throw new Error("Invalid localization content");
    rows.push(...items);
    if (!response?.hasMore) return rows;
  }
  throw new Error("Localization page limit exceeded");
}
