// Source values remain the API filter keys. These labels never rename a variant or an official series.
export const metadataTerms = {
  color: {
    Black: "Siyah",
    White: "Beyaz",
    Red: "Kırmızı",
    Blue: "Mavi",
    Green: "Yeşil",
    Yellow: "Sarı",
    Orange: "Turuncu",
    Purple: "Mor",
    Pink: "Pembe",
    Silver: "Gümüş",
    Gold: "Altın",
    Gray: "Gri",
    Grey: "Gri",
    Brown: "Kahverengi",
    Beige: "Bej",
    Bronze: "Bronz",
    Chrome: "Krom",
    Turquoise: "Turkuaz",
    Teal: "Petrol yeşili",
  },
  "vehicle-type": {
    Car: "Otomobil",
    Truck: "Kamyon",
    Motorcycle: "Motosiklet",
    Bus: "Otobüs",
    Van: "Minibüs",
    SUV: "SUV",
    Pickup: "Pikap",
  },
};
let overrides = {};
export function setContentTranslations(rows = []) {
  overrides = Object.fromEntries(
    rows.map((r) => [r.kind + ":" + r.key, r.title]),
  );
}
export function metadataLabel(kind, value, culture) {
  if (typeof value !== "string") return value;
  if (overrides[kind + ":" + value]) return overrides[kind + ":" + value];
  const terms = metadataTerms[kind] || {};
  const pair = Object.entries(terms).find(
    ([en, tr]) =>
      en.toLowerCase() === value.toLowerCase() ||
      tr.toLocaleLowerCase("tr") === value.toLocaleLowerCase("tr"),
  );
  return pair ? (culture === "tr-TR" ? pair[1] : pair[0]) : value;
}
