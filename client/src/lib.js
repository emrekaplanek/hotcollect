import { PREFERENCE, consent } from "./consent.js";
import { track, trackRequest } from "./analytics.js";
export async function request(path, body, method, signal) {
  const verb = method || (body === undefined ? "GET" : "POST");
  if (path === "/recognitions" && verb === "POST")
    track("photo_scan_started", {
      scan_type: body?.scanType === "Carded" ? "carded" : "loose",
    });
  try {
    const data = await send(path, body, verb, signal);
    trackRequest(path, verb, body, data);
    return data;
  } catch (e) {
    trackRequest(path, verb, body, null, e);
    throw e;
  }
}
async function send(path, body, method, signal) {
  const response = await fetch("/api/v1" + path, {
    method,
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
            ? "Devam etmek için giriş yap."
            : response.status === 429
              ? "Kullanım sınırına ulaştın. Daha sonra tekrar dene."
              : "İşlem tamamlanamadı."),
      ),
      // "pro_required" marks a limit that only the Pro plan lifts.
      { status: response.status, code: data.code },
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
    throw Error("JPEG, PNG veya WebP biçiminde bir fotoğraf seç. HEIC dosyasını önce dönüştür.");
  if (file.size > 4_000_000) throw Error("Fotoğraf en fazla 4 MB olabilir.");
  const url = await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
  return { mimeType: file.type, data: url.split(",")[1] };
}
// Small enough that several photos fit in one request; the server scales to the same size anyway.
export async function shrinkImage(image) {
  try {
    const picture = new Image();
    picture.src = imageUrl(image);
    await picture.decode();
    const ratio = Math.min(
      1,
      1600 / Math.max(picture.naturalWidth, picture.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.naturalWidth * ratio);
    canvas.height = Math.round(picture.naturalHeight * ratio);
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL("image/jpeg", 0.88).split(",")[1];
    return data ? { mimeType: "image/jpeg", data } : image;
  } catch {
    return image;
  }
}
// Codes printed on a card: CFH97, X1616 or 57185.
export const isProductCode = (text) =>
  /^([A-Z]{3}\d{2}|[A-Z]\d{4}|\d{5})(-[A-Z0-9]{1,5})?$/i.test(text);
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
  Replaced: "Yenisiyle değiştirildi",
  Gallery: "Katalogda yayımlandı",
};
// Joins only the known details, so a missing year or colour never shows as "null" or a loose dot.
export const details = (...values) => values.filter(Boolean).join(" · ");
export const variantDetails = (c = {}) =>
  details(c.release_year, c.body_color, c.wheel_types);

// Session key for the last catalog view (search, filters, sort, page) the "Kataloğa dön" link returns to.
export const LAST_CATALOG = "hotcollect-last-catalog";
// A vehicle opened from a garage or profile remembers where to go back to.
export const VEHICLE_RETURN = "hotcollect-vehicle-return";

// Browser storage can be blocked; the app then simply starts from its defaults.
export function readStored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
export function writeStored(key, value) {
  // Convenience settings are kept only after the visitor allowed it; until then they last for this visit.
  if (PREFERENCE.test(key) && !consent().preferences) return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice still applies to this visit.
  }
}
