import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Car,
  Camera,
  LayoutDashboard,
  Library,
  Heart,
  Plus,
  Search,
  ArrowUpRight,
  LogOut,
  Download,
  X,
  Layers,
  Check,
  Trash2,
  Pencil,
  Upload,
  ShieldCheck,
  ChevronRight,
  FlaskConical,
  Menu,
  ChevronDown,
} from "lucide-react";
import {
  emptyGarage,
  blankCar,
  sampleGarage,
  api,
  download,
  readPhoto,
  money,
  sameVariant,
} from "./data";
import "./style.css";

function App() {
  const [session, setSession] = useState(null),
    [garage, setGarage] = useState(emptyGarage),
    [version, setVersion] = useState(0),
    [page, setPage] = useState("overview"),
    [filter, setFilter] = useState(""),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("new"),
    [editor, setEditor] = useState(null),
    [dialog, setDialog] = useState(null),
    [listEditor, setListEditor] = useState(null),
    [toast, setToast] = useState(""),
    [saving, setSaving] = useState(false),
    [scanning, setScanning] = useState(false),
    [candidates, setCandidates] = useState([]),
    [scanPhoto, setScanPhoto] = useState(null),
    [mobileNav, setMobileNav] = useState(false),
    [demo, setDemo] = useState(
      localStorage.getItem("hotcollect-demo-active") === "1",
    );
  const dialogRef = useRef(null);
  const notify = (text) => setToast(text);
  useEffect(() => {
    api("/session")
      .then(async (s) => {
        setSession(s);
        if (s.authenticated) {
          const d = await api("/garage");
          setGarage(d.garage);
          setVersion(d.version);
          setDemo(false);
          localStorage.removeItem("hotcollect-demo-active");
        } else if (demo) {
          try {
            const d = JSON.parse(localStorage.getItem("hotcollect-demo"));
            if (d?.cars && d?.lists) setGarage(d);
            else setGarage(sampleGarage());
          } catch {
            setGarage(sampleGarage());
          }
        }
      })
      .catch((e) => notify(e.message));
    if (new URLSearchParams(location.search).has("authError"))
      notify("Google girişi tamamlanamadı. Tekrar deneyebilirsin.");
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6500);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    if (!editor && !dialog && !listEditor) return;
    const prev = document.activeElement;
    const modal =
      document.querySelector(".topModal .modal") ||
      document.querySelector(".modal");
    const focusable = () =>
      [
        ...modal.querySelectorAll(
          'button,input,select,textarea,[tabindex="0"]',
        ),
      ].filter((e) => !e.disabled);
    focusable()[0]?.focus();
    const handler = (e) => {
      if (e.key === "Escape" && !saving) {
        if (dialog) setDialog(null);
        else if (listEditor) setListEditor(null);
        else setEditor(null);
      }
      if (e.key === "Tab") {
        const items = focusable();
        if (e.shiftKey && document.activeElement === items[0]) {
          e.preventDefault();
          items.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === items.at(-1)) {
          e.preventDefault();
          items[0]?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      prev?.focus();
    };
  }, [!!editor, !!dialog, !!listEditor, saving]);
  const allowed = () => {
    if (!demo && !session?.authenticated) {
      notify("Google ile giriş yap veya tarayıcı demosunu aç.");
      return false;
    }
    return true;
  };
  async function persist(next) {
    if (!allowed() || saving) return false;
    setSaving(true);
    try {
      if (demo) {
        localStorage.setItem("hotcollect-demo", JSON.stringify(next));
        setGarage(next);
      } else {
        const d = await api("/garage", {
          method: "PUT",
          body: JSON.stringify({ garage: next, version }),
        });
        setGarage(d.garage);
        setVersion(d.version);
      }
      return true;
    } catch (e) {
      notify(
        e.name === "QuotaExceededError"
          ? "Tarayıcı alanı doldu. JSON yedeğini indirip fotoğrafları küçült."
          : e.message,
      );
      return false;
    } finally {
      setSaving(false);
    }
  }
  function startDemo() {
    try {
      const saved = JSON.parse(localStorage.getItem("hotcollect-demo"));
      setGarage(saved?.cars && saved?.lists ? saved : sampleGarage());
    } catch {
      setGarage(sampleGarage());
    }
    setDemo(true);
    localStorage.setItem("hotcollect-demo-active", "1");
    notify(
      "Demo açık. Örnek kayıtlar ve değişikliklerin yalnızca bu tarayıcıda saklanır.",
    );
  }
  function nav(p, list = "") {
    setPage(p);
    setFilter(list);
    setSearch("");
    setMobileNav(false);
  }
  function edit(c) {
    if (allowed())
      setEditor(
        c
          ? {
              ...c,
              year: c.year || "",
              purchasePrice: c.purchasePrice ?? "",
              lists: [...c.lists],
            }
          : { ...blankCar, lists: [filter || "Koleksiyonum"] },
      );
  }
  async function saveCar(e) {
    e.preventDefault();
    const c = {
      ...editor,
      name: editor.name.trim(),
      year: editor.year ? Number(editor.year) : null,
      quantity: Number(editor.quantity),
      purchasePrice:
        editor.purchasePrice !== "" ? Number(editor.purchasePrice) : null,
    };
    if (!c.name || !c.lists.length)
      return notify("Model adı ve en az bir liste seç.");
    const existing = garage.cars.find(
      (x) => x.id !== c.id && sameVariant(x, c),
    );
    if (existing) {
      setDialog({ kind: "duplicate", car: c, existing });
      return;
    }
    await commitCar(c);
  }
  async function commitCar(c, existing) {
    let cars;
    if (existing)
      cars = garage.cars.map((x) =>
        x.id === existing.id
          ? {
              ...x,
              quantity: x.quantity + c.quantity,
              lists: [...new Set([...x.lists, ...c.lists])],
            }
          : x,
      );
    else {
      const next = {
        ...c,
        id: c.id || crypto.randomUUID(),
        addedAt: c.addedAt || new Date().toISOString(),
      };
      cars = c.id
        ? garage.cars.map((x) => (x.id === c.id ? next : x))
        : [next, ...garage.cars];
    }
    if (await persist({ ...garage, cars })) {
      setEditor(null);
      setDialog(null);
      notify("Araç garajına kaydedildi.");
    }
  }
  async function exportFile(format) {
    if (!allowed()) return;
    try {
      if (demo) {
        if (format === "xlsx")
          return notify(
            "XLSX dışa aktarma Google hesabıyla sunucu modunda kullanılabilir. Demoda CSV veya JSON indirebilirsin.",
          );
        if (format === "json")
          return download(
            JSON.stringify(garage, null, 2),
            "application/json",
            "hotcollect.json",
          );
        const cell = (v) => {
          let s = String(v ?? "");
          if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
          return '"' + s.replaceAll('"', '""') + '"';
        };
        const rows = [
          [
            "Model",
            "Varyant",
            "Seri",
            "Yıl",
            "Renk",
            "Ürün kodu",
            "Adet",
            "Ambalaj",
            "Kondisyon",
            "Alış fiyatı",
            "Para birimi",
            "Listeler",
            "Not",
          ],
          ...garage.cars.map((c) => [
            c.name,
            c.variant,
            c.series,
            c.year,
            c.color,
            c.productCode,
            c.quantity,
            c.packaging,
            c.condition,
            c.purchasePrice,
            c.currency,
            c.lists.join(";"),
            c.notes,
          ]),
        ];
        return download(
          "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n"),
          "text/csv;charset=utf-8",
          "hotcollect.csv",
        );
      }
      const r = await fetch(
        "/api/" + (format === "json" ? "export" : "export." + format),
      );
      if (!r.ok) throw Error("Dışa aktarma başarısız.");
      download(
        await r.blob(),
        r.headers.get("Content-Type"),
        "hotcollect." + format,
      );
    } catch (e) {
      notify(e.message);
    }
  }
  async function importFile(file) {
    if (!file || !allowed()) return;
    if (file.size > 12000000) return notify("Yedek en fazla 12 MB olabilir.");
    try {
      const raw = JSON.parse(await file.text());
      if (
        !Array.isArray(raw.cars) ||
        !Array.isArray(raw.lists) ||
        raw.lists.some(
          (l) => typeof l !== "string" || !l.trim() || l.length > 80,
        ) ||
        raw.cars.length > 3000
      )
        throw Error("Geçerli bir HotCollect JSON yedeği seç.");
      const cars = raw.cars.map((c) => {
        if (
          !c ||
          typeof c.name !== "string" ||
          !c.name.trim() ||
          !Array.isArray(c.lists) ||
          !c.lists.length
        )
          throw Error("Yedekte geçersiz araç var.");
        const normalized = {
          ...blankCar,
          ...c,
          id: c.id || crypto.randomUUID(),
          quantity: Number(c.quantity || 1),
          year: c.year || null,
          addedAt: c.addedAt || new Date().toISOString(),
        };
        if (
          !Number.isInteger(normalized.quantity) ||
          normalized.quantity < 1 ||
          normalized.quantity > 9999 ||
          !["carded", "loose"].includes(normalized.packaging) ||
          !["mint", "good", "worn"].includes(normalized.condition) ||
          [
            "name",
            "brand",
            "variant",
            "series",
            "color",
            "productCode",
            "notes",
          ].some((k) => typeof normalized[k] !== "string") ||
          c.lists.some((l) => !raw.lists.includes(l)) ||
          (c.photo &&
            !/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(c.photo))
        )
          throw Error("Yedek alanlarını kontrol et.");
        return normalized;
      });
      setDialog({ kind: "import", data: { cars, lists: raw.lists } });
    } catch (e) {
      notify(e.message);
    }
  }
  async function scanPhotos(e) {
    e.preventDefault();
    if (demo || !session?.authenticated)
      return notify(
        "Gerçek fotoğraf tanıma için Google ile giriş ve Gemini bağlantısı gerekiyor. Elle fotoğraflı kayıt ekleyebilirsin.",
      );
    const files = [...e.target.elements.photos.files];
    if (
      files.length < 1 ||
      files.length > 2 ||
      files.some((f) => f.size > 4000000)
    )
      return notify("En fazla iki fotoğraf, her biri en fazla 4 MB seç.");
    setScanning(true);
    setCandidates([]);
    try {
      const photo = await readPhoto(files[0]);
      setScanPhoto(files[0].size <= 1500000 ? photo : null);
      const images = await Promise.all(
        files.map(async (f) => ({
          mimeType: f.type,
          data: (await readPhoto(f)).split(",")[1],
        })),
      );
      const d = await api("/recognize", {
        method: "POST",
        body: JSON.stringify({ images }),
      });
      setCandidates(d.candidates);
      if (!d.candidates.length)
        notify(
          "Araç belirlenemedi. Daha net fotoğraf veya elle kayıt deneyebilirsin.",
        );
    } catch (e) {
      notify(e.message);
    } finally {
      setScanning(false);
    }
  }
  const owned = garage.cars.filter((c) => c.lists.includes("Koleksiyonum")),
    quantity = owned.reduce((n, c) => n + c.quantity, 0),
    series = [...new Set(owned.map((c) => c.series).filter(Boolean))];
  const visible = garage.cars
    .filter(
      (c) =>
        (!filter || c.lists.includes(filter)) &&
        [c.name, c.variant, c.series, c.productCode, c.color, c.year]
          .join(" ")
          .toLocaleLowerCase("tr")
          .includes(search.toLocaleLowerCase("tr")),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name, "tr")
        : sort === "year"
          ? (b.year || 0) - (a.year || 0)
          : new Date(b.addedAt) - new Date(a.addedAt),
    );
  const title =
    page === "overview"
      ? "Genel bakış"
      : page === "scan"
        ? "Fotoğraftan bul"
        : page === "catalog"
          ? "Katalog & arama"
          : filter || "Tüm araçlar";
  async function removeList() {
    if (!allowed()) return;
    setDialog({ kind: "listDelete", name: filter });
  }
  async function confirmAction() {
    let next;
    if (dialog.kind === "delete")
      next = {
        ...garage,
        cars: garage.cars.filter((c) => c.id !== dialog.car.id),
      };
    else if (dialog.kind === "listDelete")
      next = {
        ...garage,
        lists: garage.lists.filter((l) => l !== dialog.name),
        cars: garage.cars.map((c) => {
          const lists = c.lists.filter((l) => l !== dialog.name);
          return { ...c, lists: lists.length ? lists : ["Koleksiyonum"] };
        }),
      };
    else
      next = {
        ...garage,
        lists: [...new Set([...garage.lists, ...dialog.data.lists])],
        cars: [
          ...garage.cars,
          ...dialog.data.cars.filter(
            (c) => !garage.cars.some((x) => x.id === c.id),
          ),
        ],
      };
    if (await persist(next)) {
      if (dialog.kind === "listDelete") nav("overview");
      setDialog(null);
      notify("Garajın güncellendi.");
    }
  }
  return (
    <div className="shell">
      <aside className={mobileNav ? "open" : ""}>
        <a className="brand" href="/">
          <span className="brandIcon">
            <Car size={24} />
          </span>
          <span>
            hotcollect<small>KÜÇÜK ÖLÇEK. BÜYÜK TUTKU.</small>
          </span>
        </a>
        <div className="navLabel">ÇALIŞMA ALANIN</div>
        <nav>
          {[
            [LayoutDashboard, "overview", "Genel bakış"],
            [Library, "garage", "Koleksiyonum"],
            [Search, "catalog", "Katalog & arama"],
            [Camera, "scan", "Fotoğraftan bul"],
          ].map(([Icon, p, label]) => (
            <button
              key={p}
              onClick={() => nav(p, p === "garage" ? "Koleksiyonum" : "")}
              className={page === p ? "active" : ""}
            >
              <Icon size={19} />
              <span>{label}</span>
              {p === "garage" && <b className="navCount">{quantity}</b>}
            </button>
          ))}
        </nav>
        <div className="navLabel listLabel">
          LİSTELERİM
          <button
            title="Yeni liste"
            onClick={() => allowed() && setListEditor({ name: "" })}
          >
            <Plus size={17} />
          </button>
        </div>
        <nav>
          {garage.lists
            .filter((l) => l !== "Koleksiyonum")
            .map((l) => (
              <button
                key={l}
                title={l}
                onClick={() => nav("list", l)}
                className={page === "list" && filter === l ? "active" : ""}
              >
                <Heart size={17} />
                <span className="truncate">{l}</span>
                <b className="navCount">
                  {garage.cars.filter((c) => c.lists.includes(l)).length}
                </b>
              </button>
            ))}
        </nav>
        <div className="sidebarBottom">
          <ShieldCheck size={19} />
          <p>
            Sana ait bir garaj.
            <small>
              {demo
                ? "Demo kayıtların bu tarayıcıda."
                : "Koleksiyonun hesabınla birlikte."}
            </small>
          </p>
        </div>
        <div className="profile">
          <span className="avatar">{session?.name?.[0] || "H"}</span>
          <div>
            <b>
              {session?.name || (demo ? "Demo koleksiyoner" : "Koleksiyoner")}
            </b>
            <small>
              {demo
                ? "Tarayıcı demosu"
                : session?.authenticated
                  ? "Google hesabı"
                  : "Giriş yapılmadı"}
            </small>
          </div>
          {(session?.authenticated || demo) && (
            <button
              title="Çıkış yap"
              onClick={async () => {
                if (demo) {
                  localStorage.removeItem("hotcollect-demo-active");
                  setDemo(false);
                  setGarage(emptyGarage);
                  nav("overview");
                } else {
                  await api("/logout", { method: "POST" });
                  location.reload();
                }
              }}
            >
              <LogOut size={17} />
            </button>
          )}
        </div>
      </aside>
      {mobileNav && (
        <button
          className="navBackdrop"
          aria-label="Menüyü kapat"
          onClick={() => setMobileNav(false)}
        />
      )}
      <div className="workspace">
        <header>
          <div className="breadcrumb">
            <button
              className="mobileMenu iconButton"
              aria-label="Menüyü aç"
              onClick={() => setMobileNav(!mobileNav)}
            >
              <Menu size={20} />
            </button>
            <span>Garajım</span>
            <ChevronRight size={13} />
            <b>{title}</b>
          </div>
          <div className="headerActions">
            <span className="liveDot" />
            <span>{demo ? "TARAYICI DEMOSU" : "İLK SÜRÜM"}</span>
            {!session?.authenticated && (
              <button
                className="google"
                onClick={() =>
                  session?.googleConfigured
                    ? location.assign("/auth/google")
                    : notify(
                        "Google OAuth istemci bilgileri sunucuda henüz tanımlı değil. Tarayıcı demosunu kullanabilirsin.",
                      )
                }
              >
                <b>G</b> Google ile giriş
              </button>
            )}
          </div>
        </header>
        <main>
          {demo ? (
            <div className="noticeBanner">
              <FlaskConical size={18} />
              <span>
                <b>Demo modu.</b> Örnek araçlar katalog verisi değildir.
                Değişikliklerin yalnızca bu tarayıcıda saklanır.
              </span>
              <button onClick={() => exportFile("json")}>
                Yedek indir <Download size={13} />
              </button>
            </div>
          ) : (
            !session?.authenticated && (
              <div className="noticeBanner">
                <ShieldCheck size={18} />
                <span>
                  Garajını hemen deneyebilirsin. Gerçek hesap için Google
                  bağlantısı{" "}
                  {session?.googleConfigured
                    ? "hazır."
                    : "henüz yapılandırılmadı."}
                </span>
                <button onClick={startDemo}>
                  Demoyu dene <ArrowUpRight size={14} />
                </button>
              </div>
            )
          )}
          {page === "overview" ? (
            <>
              <section className="hero">
                <div className="heroCopy">
                  <div className="eyebrow">
                    <i /> SENİN KOLEKSİYONUN. SENİN HİKÂYEN.
                  </div>
                  <h1>
                    Her küçük araç,
                    <br />
                    <em>büyük bir tutku.</em>
                  </h1>
                  <p>
                    Bulduğun o özel parçadan sıradaki avına kadar.
                    <br />
                    Tüm koleksiyonun artık tek bir garajda.
                  </p>
                  <button className="primary" onClick={() => nav("scan")}>
                    <Camera size={17} /> Fotoğraftan araç bul{" "}
                    <ArrowUpRight size={17} />
                  </button>
                  <button
                    className="textButton"
                    onClick={() =>
                      demo || session?.authenticated ? edit() : startDemo()
                    }
                  >
                    {demo || session?.authenticated
                      ? "Elle ekle"
                      : "Demoyu keşfet"}{" "}
                    <Plus size={16} />
                  </button>
                </div>
                <HeroCar />
              </section>
              <div className="statGrid">
                <Stat
                  label="Toplam araç"
                  value={quantity}
                  icon={<Car />}
                  foot={`${owned.length} farklı kayıt`}
                />
                <Stat
                  label="Kişisel listeler"
                  value={garage.lists.length}
                  icon={<Layers />}
                  foot="Her parçaya bir yer"
                />
                <Stat
                  label="Seri çeşitliliği"
                  value={series.length}
                  icon={<Library />}
                  foot="Koleksiyonunun renkleri"
                />
                <Stat
                  label="Tahmini koleksiyon değeri"
                  value="—"
                  icon={<span>₺</span>}
                  foot="Doğrulanmış satış verisi bekleniyor"
                />
              </div>
              <div className="lowerGrid">
                <section className="box">
                  <div className="sectionTitle">
                    <h2>Garajına son eklenenler</h2>
                    <button
                      className="textButton"
                      onClick={() => nav("garage", "Koleksiyonum")}
                    >
                      Tümünü gör <ArrowUpRight size={15} />
                    </button>
                  </div>
                  {owned.length ? (
                    <div className="recentList">
                      {owned.slice(0, 4).map((c) => (
                        <button
                          key={c.id}
                          className="recent"
                          onClick={() => edit(c)}
                        >
                          <CarThumb car={c} />
                          <span>
                            <b>{c.name}</b>
                            <small>
                              {c.variant || c.series || "Kişisel kayıt"}
                            </small>
                          </span>
                          <span>{c.quantity} adet</span>
                          <ChevronRight size={16} />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <Empty
                      title="İlk parçana yer aç."
                      text="Her koleksiyon bir araçla başlar. Seninkini garajına ekle."
                      action={() =>
                        demo || session?.authenticated ? edit() : startDemo()
                      }
                      label={
                        demo || session?.authenticated
                          ? "İlk aracımı ekle"
                          : "Örnek garajı aç"
                      }
                    />
                  )}
                </section>
                <section className="box insights">
                  <div className="eyebrow">KOLEKSİYON İÇGÖRÜLERİ</div>
                  <h2>
                    Küçük detaylar,
                    <br />
                    büyük fark yaratır.
                  </h2>
                  <p>
                    Aynı modelin farklı renk, jant ve ambalajı ayrı bir varyant
                    olabilir.
                  </p>
                  {[
                    "Varyantı kaydetmeden önce kontrol et",
                    "Açık ve kartlı araçları ayrı takip et",
                    "Mükerrer kayıtları anında fark et",
                  ].map((t) => (
                    <div className="insightRow" key={t}>
                      <Check size={16} />
                      <span>{t}</span>
                    </div>
                  ))}
                  <div className="insightFoot">
                    Sen koleksiyonuna odaklan. Düzeni bize bırak.
                  </div>
                </section>
              </div>
              <section className="box">
                <div className="sectionTitle">
                  <h2>Garajının dağılımı</h2>
                  <span className="muted">
                    Sahip olduğun araçların adetlerine göre
                  </span>
                </div>
                {quantity ? (
                  <>
                    <div className="chartColumns">
                      <div>
                        {["carded", "loose"].map((pack) => {
                          const count = owned
                            .filter((c) => c.packaging === pack)
                            .reduce((n, c) => n + c.quantity, 0);
                          return (
                            <div key={pack} className="distribution">
                              <span>
                                {pack === "carded" ? "Ambalajlı" : "Açık"} ·{" "}
                                {count}
                              </span>
                              <progress max={quantity} value={count} />
                            </div>
                          );
                        })}
                      </div>
                      <div>
                        {series.slice(0, 4).map((s) => {
                          const count = owned
                            .filter((c) => c.series === s)
                            .reduce((n, c) => n + c.quantity, 0);
                          return (
                            <div className="distribution" key={s}>
                              <span>
                                {s} · {count}
                              </span>
                              <progress value={count} max={quantity} />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                    <div className="purchaseSummary">
                      <h3>Kayıtlı alış tutarların</h3>
                      <p className="muted">
                        Piyasa değeri değildir. Para birimleri dönüştürülmeden
                        ayrı gösterilir.
                      </p>
                      {["TRY", "USD", "EUR"].map((currency) => {
                        const items = owned.filter(
                          (c) =>
                            c.currency === currency && c.purchasePrice != null,
                        );
                        return (
                          items.length > 0 && (
                            <span className="tag" key={currency}>
                              {money(
                                items.reduce(
                                  (n, c) => n + c.quantity * c.purchasePrice,
                                  0,
                                ),
                                currency,
                              )}
                            </span>
                          )
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="muted">
                    Araç ekledikçe ambalaj ve seri istatistiklerin burada
                    oluşacak.
                  </p>
                )}
              </section>
            </>
          ) : (
            <>
              <div className="pageHeading">
                <div>
                  <div className="eyebrow">DİJİTAL GARAJIN</div>
                  <h1>
                    {page === "scan"
                      ? "Bir fotoğrafla başla."
                      : page === "catalog"
                        ? "Sıradaki parçanı bul."
                        : filter || "Tüm araçlar"}
                  </h1>
                  <p>
                    {page === "catalog"
                      ? "Kişisel kayıtlarında model, seri, renk veya ürün koduyla ara. Harici katalog henüz bağlı değil."
                      : "Her varyantı kendi detaylarıyla takip et."}
                  </p>
                </div>
                <button className="primary" onClick={() => edit()}>
                  <Plus size={17} /> Araç ekle
                </button>
              </div>
              {page === "list" && filter !== "Koleksiyonum" && (
                <div className="listActions">
                  <button
                    className="textButton"
                    onClick={() =>
                      allowed() &&
                      setListEditor({ name: filter, original: filter })
                    }
                  >
                    <Pencil size={14} /> Liste adını değiştir
                  </button>
                  <button className="textButton" onClick={removeList}>
                    <Trash2 size={14} /> Listeyi kaldır
                  </button>
                </div>
              )}
              {page === "scan" && (
                <section className="box scanBox">
                  <div>
                    <Camera size={35} />
                    <h2>Kartlı veya açık. Birlikte bulalım.</h2>
                    <p>
                      Kartlı aracın ambalajını ya da açık aracın gövde ve taban
                      fotoğraflarını yükle. Yazıları ve ürün kodunu okuyup olası
                      model adaylarını önerelim.
                    </p>
                    <span className="tag">
                      {session?.recognitionConfigured && !demo
                        ? "Gemini bağlantısı hazır"
                        : "Gerçek tanıma için API yapılandırması gerekiyor"}
                    </span>
                    <p className="muted">
                      Tabandaki telif yılı, modelin çıkış yılı olmayabilir.
                    </p>
                    <button className="textButton" onClick={() => edit()}>
                      <Plus size={15} /> Fotoğraflı elle kayıt ekle
                    </button>
                  </div>
                  <form onSubmit={scanPhotos}>
                    <label className="upload">
                      <Upload size={25} />
                      <b>1 veya 2 fotoğraf seç</b>
                      <span>JPEG, PNG, WebP · en fazla 4 MB / fotoğraf</span>
                      <input
                        name="photos"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        required
                      />
                    </label>
                    <label className="consent">
                      <input type="checkbox" required /> Fotoğraflarımın tanıma
                      için Google Gemini’ye gönderilmesini kabul ediyorum.
                    </label>
                    <button className="primary" disabled={scanning}>
                      {scanning
                        ? "Fotoğraflar inceleniyor…"
                        : "Model adaylarını bul"}{" "}
                      <ArrowUpRight size={16} />
                    </button>
                  </form>
                </section>
              )}
              {page === "scan" && candidates.length > 0 && (
                <section>
                  <h2>Olası model adayları</h2>
                  <p className="muted">
                    AI önerileridir; katalog eşleşmesi doğrulanmadı. Model ve
                    varyantı kaydetmeden önce kontrol et.
                  </p>
                  <div className="cardGrid">
                    {candidates.map((c, i) => (
                      <article className="carCard" key={i}>
                        <CarThumb car={c} />
                        <div className="cardBody">
                          <h3>{c.name}</h3>
                          <p>
                            {[c.variant, c.productCode, c.evidence]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          <button
                            className="primary"
                            onClick={() =>
                              setEditor({
                                ...blankCar,
                                ...c,
                                year: c.year || "",
                                notes: c.evidence,
                                source: "ai",
                                photo: scanPhoto,
                                lists: ["Koleksiyonum"],
                              })
                            }
                          >
                            Kontrol et ve ekle
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              )}
              <section className="box collection">
                <div className="collectionTools">
                  <div className="search">
                    <Search size={18} />
                    <input
                      aria-label="Araç ara"
                      placeholder="Model, seri, renk veya ürün kodu ara…"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <select
                    aria-label="Liste filtresi"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                  >
                    <option value="">Tüm listeler</option>
                    {garage.lists.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                  <select
                    aria-label="Sıralama"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="new">Son eklenen</option>
                    <option value="name">Model A–Z</option>
                    <option value="year">Yıla göre</option>
                  </select>
                  <button
                    className="secondary"
                    onClick={() => allowed() && setListEditor({ name: "" })}
                  >
                    <Plus size={15} /> Liste
                  </button>
                </div>
                <div className="resultBar">
                  <span>
                    {visible.length} kayıt ·{" "}
                    {visible.reduce((n, c) => n + c.quantity, 0)} araç
                  </span>
                  <div>
                    {["csv", "xlsx", "json"].map((format) => (
                      <button
                        key={format}
                        className="textButton"
                        onClick={() => exportFile(format)}
                      >
                        <Download size={14} />
                        {format.toUpperCase()}
                      </button>
                    ))}
                    <label className="textButton importLabel">
                      <Upload size={14} /> Yedek yükle
                      <input
                        type="file"
                        accept="application/json"
                        onChange={(e) => {
                          importFile(e.target.files[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
                {visible.length ? (
                  <div className="cardGrid">
                    {visible.map((c) => (
                      <article className="carCard" key={c.id}>
                        <CarThumb car={c} />
                        <div className="cardBody">
                          <div className="cardMeta">
                            <span>{c.brand}</span>
                            <span>{c.year || "Yıl belirtilmedi"}</span>
                          </div>
                          <h3>{c.name}</h3>
                          <p>
                            {[c.variant, c.series]
                              .filter(Boolean)
                              .join(" · ") || "Varyant detayı eklenmedi"}
                          </p>
                          <div className="tags">
                            <span className="tag">
                              {c.packaging === "carded" ? "Ambalajlı" : "Açık"}
                            </span>
                            <span className="tag">{c.quantity} adet</span>
                            <span className="tag">
                              {
                                {
                                  mint: "Kusursuz",
                                  good: "İyi",
                                  worn: "Aşınmış",
                                }[c.condition]
                              }
                            </span>
                            {c.source === "demo" && (
                              <span className="tag">Örnek kayıt</span>
                            )}
                          </div>
                          <div className="priceLine">
                            <span>Tahmini değer</span>
                            <b>Veri yetersiz</b>
                          </div>
                          <small className="muted">{c.lists.join(" · ")}</small>
                          {c.notes && <p>{c.notes}</p>}
                          <div className="cardActions">
                            <button
                              className="secondary"
                              onClick={() => edit(c)}
                            >
                              <Pencil size={14} /> Düzenle / Listeye ekle
                            </button>
                            <button
                              title="Aracı sil"
                              className="iconButton"
                              onClick={() =>
                                setDialog({ kind: "delete", car: c })
                              }
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <Empty
                    title={
                      search
                        ? "Aradığın parça burada yok."
                        : "Bu liste ilk parçasını bekliyor."
                    }
                    text="Bulamadığın aracı fotoğrafıyla kendin kaydedebilirsin."
                    action={() => edit()}
                    label="Yeni araç kaydet"
                  />
                )}
              </section>
              <section className="box valueNotice">
                <ShieldCheck size={23} />
                <div>
                  <h3>Değer için doğru veri gerekir.</h3>
                  <p>
                    Aynı varyant, benzer kondisyon ve aynı ambalaj durumundaki
                    gerçekleşmiş satışlar karşılaştırılmalı. Satış kaynağı henüz
                    bağlı olmadığı için tahmini fiyat gösterilmiyor.
                  </p>
                </div>
              </section>
            </>
          )}
          <footer>
            <span>
              hotcollect <i>·</i> Koleksiyonun için tasarlandı.
            </span>
            <span>
              Bağımsız koleksiyon aracı · Hot Wheels, Mattel’in markasıdır.
            </span>
          </footer>
        </main>
      </div>
      {editor && (
        <Modal label="Araç detayları" onClose={() => setEditor(null)}>
          <div className="eyebrow">HER DETAYIYLA SANA AİT</div>
          <h2>{editor.id ? "Araç detayları" : "Garajına yeni bir parça"}</h2>
          <form onSubmit={saveCar}>
            <div className="formGrid">
              {[
                ["name", "Model adı", "text"],
                ["brand", "Marka", "text"],
                ["variant", "Varyant / jant", "text"],
                ["color", "Renk", "text"],
                ["series", "Seri", "text"],
                ["productCode", "Ürün kodu", "text"],
                ["year", "Çıkış yılı", "number"],
                ["quantity", "Adet", "number"],
                ["purchasePrice", "Alış fiyatı (isteğe bağlı)", "number"],
              ].map(([key, label, type]) => (
                <label key={key}>
                  {label}
                  <input
                    aria-label={label}
                    type={type}
                    required={key === "name" || key === "quantity"}
                    maxLength={
                      key === "productCode" ||
                      key === "color" ||
                      key === "brand"
                        ? 80
                        : 160
                    }
                    min={key === "year" ? 1968 : key === "quantity" ? 1 : 0}
                    max={
                      key === "year"
                        ? 2100
                        : key === "quantity"
                          ? 9999
                          : undefined
                    }
                    step={key === "purchasePrice" ? ".01" : undefined}
                    value={editor[key] ?? ""}
                    onChange={(e) =>
                      setEditor({ ...editor, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
              <label>
                Para birimi
                <select
                  aria-label="Para birimi"
                  value={editor.currency}
                  onChange={(e) =>
                    setEditor({ ...editor, currency: e.target.value })
                  }
                >
                  {["TRY", "USD", "EUR"].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                Ambalaj
                <select
                  aria-label="Ambalaj"
                  value={editor.packaging}
                  onChange={(e) =>
                    setEditor({ ...editor, packaging: e.target.value })
                  }
                >
                  <option value="carded">Ambalajlı</option>
                  <option value="loose">Açık</option>
                </select>
              </label>
              <label>
                Kondisyon
                <select
                  aria-label="Kondisyon"
                  value={editor.condition}
                  onChange={(e) =>
                    setEditor({ ...editor, condition: e.target.value })
                  }
                >
                  <option value="mint">Kusursuz</option>
                  <option value="good">İyi</option>
                  <option value="worn">Aşınmış</option>
                </select>
              </label>
            </div>
            <label>
              Araç fotoğrafı (en fazla 1,5 MB)
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const f = e.target.files[0];
                  if (!f) return;
                  if (
                    f.size > 1500000 ||
                    !["image/jpeg", "image/png", "image/webp"].includes(f.type)
                  )
                    return notify(
                      "En fazla 1,5 MB JPEG, PNG veya WebP fotoğrafı seç.",
                    );
                  try {
                    setEditor({ ...editor, photo: await readPhoto(f) });
                  } catch {
                    notify("Fotoğraf okunamadı.");
                  }
                }}
              />
            </label>
            {editor.photo && (
              <div className="photoPreview">
                <img src={editor.photo} alt="Araç fotoğrafı" />
                <button
                  className="textButton"
                  type="button"
                  onClick={() => setEditor({ ...editor, photo: null })}
                >
                  Fotoğrafı kaldır
                </button>
              </div>
            )}
            <label>
              Notlar
              <textarea
                maxLength={4000}
                value={editor.notes}
                onChange={(e) =>
                  setEditor({ ...editor, notes: e.target.value })
                }
              />
            </label>
            <fieldset>
              <legend>Listelere ekle</legend>
              {garage.lists.map((l) => (
                <label className="checkLabel" key={l}>
                  <input
                    type="checkbox"
                    checked={editor.lists.includes(l)}
                    onChange={(e) =>
                      setEditor({
                        ...editor,
                        lists: e.target.checked
                          ? [...editor.lists, l]
                          : editor.lists.filter((x) => x !== l),
                      })
                    }
                  />
                  {l}
                </label>
              ))}
            </fieldset>
            <p className="muted">
              Model ve varyantı kontrol et. Taban telif yılı çıkış yılı
              olmayabilir.
            </p>
            <div className="modalFooter">
              <button
                type="button"
                className="secondary"
                onClick={() => setEditor(null)}
              >
                Vazgeç
              </button>
              <button className="primary" disabled={saving}>
                <Check size={16} />
                {saving ? "Kaydediliyor…" : "Onayla ve kaydet"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {listEditor && (
        <Modal label="Liste düzenle" small onClose={() => setListEditor(null)}>
          <h2>
            {listEditor.original
              ? "Listene yeni bir ad."
              : "Koleksiyonuna yeni bir düzen."}
          </h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const name = listEditor.name.trim(),
                old = listEditor.original;
              if (!name || garage.lists.some((l) => l === name && l !== old))
                return notify("Benzersiz bir liste adı seç.");
              const next = {
                ...garage,
                lists: old
                  ? garage.lists.map((l) => (l === old ? name : l))
                  : [...garage.lists, name],
                cars: old
                  ? garage.cars.map((c) => ({
                      ...c,
                      lists: c.lists.map((l) => (l === old ? name : l)),
                    }))
                  : garage.cars,
              };
              if (await persist(next)) {
                setListEditor(null);
                nav("list", name);
              }
            }}
          >
            <label>
              Liste adı
              <input
                aria-label="Liste adı"
                autoFocus
                required
                maxLength={80}
                value={listEditor.name}
                onChange={(e) =>
                  setListEditor({ ...listEditor, name: e.target.value })
                }
              />
            </label>
            <div className="modalFooter">
              <button
                className="secondary"
                type="button"
                onClick={() => setListEditor(null)}
              >
                Vazgeç
              </button>
              <button className="primary" disabled={saving}>
                {listEditor.original ? "Adı güncelle" : "Listeyi oluştur"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {dialog && (
        <Modal label="İşlemi onayla" small top onClose={() => setDialog(null)}>
          <h2>
            {dialog.kind === "duplicate"
              ? "Bu parça garajında var."
              : dialog.kind === "import"
                ? "Yedeği koleksiyonuna ekle?"
                : dialog.kind === "listDelete"
                  ? "Listeyi kaldır?"
                  : "Bu kaydı sil?"}
          </h2>
          <p>
            {dialog.kind === "duplicate"
              ? "Aynı model, varyant ve kondisyon bulundu. Mevcut adede ekleyebilir veya ayrı kayıt tutabilirsin."
              : dialog.kind === "import"
                ? "Mevcut kayıtlar korunur. Aynı kimlikteki kayıtlar atlanır."
                : dialog.kind === "listDelete"
                  ? "Araçlar silinmez. Başka listesi kalmayan araçlar Koleksiyonum listesine taşınır."
                  : `${dialog.car.name} tüm listelerinden kaldırılacak.`}
          </p>
          <div className="modalFooter">
            <button className="secondary" onClick={() => setDialog(null)}>
              Vazgeç
            </button>
            {dialog.kind === "duplicate" ? (
              <>
                <button
                  className="secondary"
                  disabled={saving}
                  onClick={() => commitCar(dialog.car)}
                >
                  Ayrı kaydet
                </button>
                <button
                  className="primary"
                  disabled={saving}
                  onClick={() => commitCar(dialog.car, dialog.existing)}
                >
                  Adede ekle
                </button>
              </>
            ) : (
              <button
                className="primary"
                disabled={saving}
                onClick={confirmAction}
              >
                {dialog.kind === "import"
                  ? "İçe aktar"
                  : dialog.kind === "listDelete"
                    ? "Listeyi kaldır"
                    : "Kaydı sil"}
              </button>
            )}
          </div>
        </Modal>
      )}
      {toast && (
        <div role="status" className="toast">
          <ShieldCheck size={18} />
          <span>{toast}</span>
          <button aria-label="Bildirimi kapat" onClick={() => setToast("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
function Modal({ label, onClose, small, top, children }) {
  return (
    <div className={"modalOverlay " + (top ? "topModal" : "")}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={"modal " + (small ? "smallModal" : "")}
      >
        <button
          className="iconButton closeModal"
          aria-label="Kapat"
          onClick={onClose}
        >
          <X size={21} />
        </button>
        {children}
      </section>
    </div>
  );
}
function Empty({ title, text, action, label }) {
  return (
    <div className="empty">
      <div className="emptyIcon">
        <Car size={31} />
      </div>
      <h3>{title}</h3>
      <p>{text}</p>
      <button className="secondary" onClick={action}>
        <Plus size={16} />
        {label}
      </button>
    </div>
  );
}
function Stat({ label, value, icon, foot }) {
  return (
    <div className="stat">
      <div className="statTop">
        <span>{label}</span>
        <span className="statIcon">{icon}</span>
      </div>
      <strong>{value}</strong>
      <small>{foot}</small>
    </div>
  );
}
function CarThumb({ car }) {
  const color =
    { Mavi: "#699dbc", Yeşil: "#9cb66d", Kırmızı: "#bd7163" }[car.color] ||
    "#9ba889";
  return (
    <div className={"carThumb " + (car.photo ? "hasPhoto" : "")}>
      {car.photo ? (
        <img src={car.photo} alt={car.name} />
      ) : (
        <>
          <Car size={70} color={color} strokeWidth={1.15} />
          <span>
            {car.productCode ||
              (car.source === "demo" ? "ÖRNEK KAYIT" : "HOTCOLLECT")}
          </span>
        </>
      )}
    </div>
  );
}
function HeroCar() {
  return (
    <div className="heroArt" aria-hidden="true">
      <div className="orbit o1" />
      <div className="orbit o2" />
      <div className="scale">1:64</div>
      <svg viewBox="0 0 500 260">
        <defs>
          <linearGradient id="paint" x2="0" y2="1">
            <stop stopColor="#ddfa91" />
            <stop offset="1" stopColor="#708d3d" />
          </linearGradient>
        </defs>
        <ellipse cx="256" cy="213" rx="207" ry="17" fill="#000" opacity=".3" />
        <path
          d="M48 160L86 139 160 129 213 83 321 88 373 137 448 152 457 185 430 195 81 195 45 181Z"
          fill="url(#paint)"
          stroke="#d8f7a1"
          strokeWidth="2"
        />
        <path d="M179 129L222 94 310 99 346 137Z" fill="#1b302a" />
        <path d="M266 96L267 134" stroke="#abc17d" strokeWidth="6" />
        <path d="M58 164L442 169" stroke="#668040" strokeWidth="4" />
        <path d="M82 143L151 137 139 155 70 158Z" fill="#f4ffd9" />
        <path d="M412 148L440 155 446 169 416 165Z" fill="#d85837" />
        <g fill="#121a17" stroke="#75905b" strokeWidth="5">
          <circle cx="131" cy="188" r="33" />
          <circle cx="373" cy="188" r="33" />
        </g>
        <g fill="#c7d1b7" stroke="#3b4941" strokeWidth="7">
          <circle cx="131" cy="188" r="18" />
          <circle cx="373" cy="188" r="18" />
        </g>
        <path d="M188 154L324 156" stroke="#425c2e" strokeWidth="2" />
      </svg>
      <div className="artTag">
        <span className="liveDot" /> DİJİTAL GARAJIN HAZIR
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
