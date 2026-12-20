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
