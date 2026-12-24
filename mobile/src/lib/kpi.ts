// What each card counts and what clicking it opens, shown behind the (i) button.
export const KPI_INFO: Record<string, string> = {
  physical_count:
    "Elindeki her fiziksel kopya. Aynı araçtan 3 tane varsa 3 sayılır. Dokununca koleksiyonunun tamamı açılır.",
  variant_count:
    "Katalogdaki farklı çeşitler (renk, jant veya seri farkı). Aynı çeşidin kopyaları 1 sayılır. Dokununca koleksiyonunun tamamı açılır; her çeşit tek kart olarak görünür.",
  model_count:
    "Farklı model adları. Kırmızı ve mavi Twin Mill iki çeşittir ama tek model sayılır. Dokununca koleksiyonunun tamamı açılır.",
  treasure_hunt:
    "Katalogda Treasure Hunt olarak işaretli araçlardaki kopyaların. Dokununca yalnız Treasure Hunt araçların listelenir.",
  super_treasure_hunt:
    "Katalogda Super Treasure Hunt olarak işaretli araçlardaki kopyaların. Dokununca yalnız bu araçlar listelenir.",
  completed_series:
    "Tamlığı doğrulanmış ve katalogdaki tüm çeşitlerine sahip olduğun seriler. Dokununca bu serilerdeki araçların listelenir.",
  carded:
    "Ambalajı Kartonetli olarak kaydettiğin kopyalar. Dokununca kartonetli kopyası olan araçlar listelenir.",
  rare: "Katalogda Treasure Hunt veya Super Treasure Hunt olarak işaretli araçlardaki kopyaların toplamı. Dokununca yalnız bu nadir araçlar listelenir.",
  loose:
    "Ambalajı Kartonetsiz olarak kaydettiğin kopyalar. Dokununca kartonetsiz kopyası olan araçlar listelenir.",
};
