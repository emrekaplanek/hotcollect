export const emptyGarage = {
  cars: [],
  lists: ["Koleksiyonum", "İstek listem", "Satılık / Takas", "Ön sipariş"],
};
export const blankCar = {
  name: "",
  brand: "Hot Wheels",
  variant: "",
  series: "",
  color: "",
  productCode: "",
  year: "",
  packaging: "carded",
  condition: "mint",
  quantity: 1,
  purchasePrice: "",
  currency: "TRY",
  notes: "",
  photo: null,
  source: "manual",
  lists: ["Koleksiyonum"],
};
export function sampleGarage() {
  return {
    lists: [...emptyGarage.lists, "JDM garajı"],
    cars: [
      {
        ...blankCar,
        id: "demo-1",
        name: "Nissan Skyline GT-R (R34)",
        variant: "Örnek varyant · mavi",
        series: "J-Imports",
        color: "Mavi",
        quantity: 2,
        purchasePrice: 150,
        lists: ["Koleksiyonum", "JDM garajı"],
        addedAt: "2026-12-10T09:00:00Z",
        source: "demo",
      },
      {
        ...blankCar,
        id: "demo-2",
        name: "Porsche 911 Carrera RS",
        variant: "Örnek varyant · yeşil",
        series: "Retro Racers",
        color: "Yeşil",
        packaging: "loose",
        condition: "good",
        quantity: 1,
        purchasePrice: 120,
        lists: ["Koleksiyonum"],
        addedAt: "2026-12-09T09:00:00Z",
        source: "demo",
      },
      {
        ...blankCar,
        id: "demo-3",
        name: "Mazda RX-7",
        variant: "Örnek varyant · kırmızı",
        series: "HW J-Imports",
        color: "Kırmızı",
        quantity: 1,
        purchasePrice: null,
        lists: ["İstek listem", "JDM garajı"],
        addedAt: "2026-12-08T09:00:00Z",
        source: "demo",
      },
    ],
  };
}
export async function api(path, options = {}) {
  const r = await fetch("/api" + path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-HotCollect": "1",
      ...options.headers,
    },
  });
  if (r.status === 204) return null;
  const data = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Error(
      data.error ||
        data.detail ||
        (r.status === 401
          ? "Google ile giriş yapmalısın."
          : r.status === 413
            ? "Kayıtların toplamı çok büyük. Fotoğrafları küçült."
            : "İşlem tamamlanamadı."),
    );
  return data;
}
export function download(content, type, filename) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const readPhoto = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
export const money = (value, currency) =>
  new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
export function sameVariant(a, b) {
  return (
    [
      "name",
      "brand",
      "variant",
      "series",
      "color",
      "productCode",
      "packaging",
      "condition",
    ].every(
      (k) =>
        (a[k] || "").trim().toLocaleLowerCase("tr") ===
        (b[k] || "").trim().toLocaleLowerCase("tr"),
    ) && (a.year || null) === (b.year || null)
  );
}
