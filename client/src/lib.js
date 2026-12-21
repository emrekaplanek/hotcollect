export async function request(path, body, method, signal) {
  const response = await fetch("/api/v1" + path, {
    method: method || (body === undefined ? "GET" : "POST"),
    headers: { "Content-Type": "application/json", "X-HotCollect": "1" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(
      new Error(
        data.error ||
          (response.status === 401
            ? "Devam etmek için giriş yapın."
            : response.status === 429
              ? "Kullanım sınırına ulaştınız. Daha sonra deneyin."
              : "İşlem tamamlanamadı."),
      ),
      { status: response.status },
    );
  return data;
}
// Once the copy is saved, garage sharing failures must not invite another copy submission.
export async function addCollectionWithGarages(input, spaces = []) {
  await request("/collection", input);
  let failed = false;
  for (const id of new Set(spaces)) {
    try {
      await request(`/community/spaces/${id}/members`, {
        variantIds: [input.variantId],
      });
    } catch {
      failed = true;
    }
  }
  if (failed)
    return "Araç koleksiyonuna eklendi. Bazı garajlara eklenemedi; Garaj ayarlarından tekrar deneyebilirsin.";
  return spaces.length
    ? "Araç koleksiyonuna ve seçtiğin garajlara eklendi."
    : "Araç koleksiyonuna eklendi.";
}
export const money = (v, c) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: c }).format(v);
export async function readImage(file) {
  if (!file || !["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw Error("JPEG, PNG veya WebP seçin. HEIC dosyasını önce dönüştürün.");
  if (file.size > 4_000_000) throw Error("Fotoğraf en fazla 4 MB olabilir.");
  const url = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
  return { mimeType: file.type, data: url.split(",")[1] };
}
export const imageUrl = (image) =>
  `data:${image.mimeType};base64,${image.data}`;
export const defaultInstance = {
  condition: "Unknown",
  packaging: "Unknown",
  purchasePrice: null,
  currency: "TRY",
  purchaseDate: null,
  notes: "",
  version: 1,
};
export const statuses = {
  Pending: "Bekliyor",
  InReview: "İnceleniyor",
  AdditionalInformationRequired: "Ek bilgi / fotoğraf gerekli",
  Approved: "Onaylandı",
  Rejected: "Reddedildi",
  Resolved: "Sonuçlandı",
  Private: "Kişisel",
  Processing: "İşleniyor",
  Inconclusive: "Belirsiz",
  Failed: "Başarısız",
  Removed: "Kaldırıldı",
};

// Session key for the last catalog view (search, filters, sort, page) the "Kataloğa dön" link returns to.
export const LAST_CATALOG = "hotcollect-last-catalog";
// A vehicle opened from a garage or profile remembers where to go back to.
export const VEHICLE_RETURN = "hotcollect-vehicle-return";
