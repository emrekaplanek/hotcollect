import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Image as ImageIcon,
  ArrowLeft,
  HelpCircle,
  Eye,
  RefreshCw,
  Zap,
  RotateCw,
  Crop,
  Trash2,
  ScanSearch,
  RotateCcw,
} from "lucide-react";
import { useApp } from "../App";
import { Modal, VehicleCard } from "../components";
import {
  request,
  readImage,
  imageUrl,
  details,
  variantDetails,
  readStored,
  writeStored,
} from "../lib";
import AiFeatures, {
  AiConsent,
  canUseAi,
  paysWithPoint,
  startingConsent,
} from "./AiFeatures";
import { AiRights, NotRead } from "./Pro";
import AdSlot from "../AdSlot";
import { readLoose } from "../ocr/loose";
import { InstanceForm } from "./Collection";
import ScanArtwork from "../ScanArtwork";
import CardedScan from "./CardedScan";
import ScanMethod from "./ScanMethod";
import MissingVehicle from "./MissingVehicle";
import ScanOutcome, { IDENTIFIED } from "./ScanOutcome";
import ScanOptions, { ScanOption } from "./ScanOptions";
const angleLabels = {
  Front: "Sağ ön çapraz · 45°",
  Base: "Alt yüz",
  Left: "Sol yan",
  Right: "Sağ yan",
  Rear: "Arka görünüm",
  Top: "Üst görünüm",
  Wheels: "Jant yakın çekimi",
  BaseText: "Taban yazıları",
};
// Up to three photos; the previews share the row equally (100%, 50/50, 33/33/33).
const MAX_PHOTOS = 3;
export default function Scan() {
  const { notify, act, busy, open, chooseList, session, membership, refresh } =
    useApp();
  const [type, setType] = useState(null),
    [guide, setGuide] = useState(false),
    [camera, setCamera] = useState(false),
    [images, setImages] = useState([]),
    [result, setResult] = useState(null),
    [consent, setConsent] = useState(startingConsent),
    [analyzing, setAnalyzing] = useState(false),
    // What reading the photo on this device led to: "ocr" and "ai" while working, then
    // "found", "consent" (AI not allowed by the member), "locked" (no AI scans left) or "failed".
    [step, setStep] = useState(""),
    [progress, setProgress] = useState(""),
    [read, setRead] = useState([]),
    [description, setDescription] = useState(""),
    [requested, setRequested] = useState(null),
    [add, setAdd] = useState(null),
    [editing, setEditing] = useState(null),
    [angle, setAngle] = useState("Front"),
    [quality, setQuality] = useState("");
  const fileRef = useRef(),
    nativeRef = useRef(),
    reading = useRef(null),
    outcome = useRef(null);
  // New photos or another vehicle type make earlier results meaningless.
  useEffect(() => {
    setStep("");
    setRead([]);
    return () => reading.current?.abort();
  }, [type, images]);
  // The analyse button is the next step after a photo, so it must be in sight.
  useEffect(() => {
    if (images.length)
      document
        .querySelector(".scan-analyze")
        ?.scrollIntoView({ block: "nearest" });
  }, [images, quality]);
  function select(t, source) {
    setType(t);
    setResult(null);
    if (readStored("hotcollect-guide-" + t) !== "done") {
      setGuide(source);
      return;
    }
    if (source === "camera") setCamera(true);
    else fileRef.current.click();
  }
  async function load(file) {
    try {
      const image = await readImage(file);
      setImages((old) =>
        type === "Carded" ? [image] : [...old, image].slice(0, MAX_PHOTOS),
      );
      setResult(null);
      qualityHint(image).then(setQuality);
    } catch (e) {
      notify(e.message);
    }
  }
  // The photo is read on this device first. AI is asked only when that finds nothing or
  // the member says none of the results is right.
  async function analyze() {
    if (analyzing) return;
    const allowed = canUseAi(membership);
    setAnalyzing(true);
    setResult(null);
    setRead([]);
    setStep("ocr");
    setProgress("");
    reading.current = new AbortController();
    const { signal } = reading.current;
    try {
      const found = await readLoose(images, {
        thorough: !consent || !allowed,
        signal,
        progress: setProgress,
      });
      if (signal.aborted) return;
      if (found.length) {
        setRead(found);
        setStep("found");
      } else if (!allowed) setStep("locked");
      else if (!consent) setStep("consent");
      else await askAi();
    } finally {
      setAnalyzing(false);
    }
  }
  // The outcome appears below the photos, on a phone often out of sight.
  useEffect(() => {
    if (result || ["found", "consent", "locked", "failed"].includes(step))
      outcome.current?.scrollIntoView({ block: "nearest" });
  }, [step, result]);
  async function askAi() {
    if (!canUseAi(membership) || !consent) {
      setRead([]);
      return setStep(canUseAi(membership) ? "consent" : "locked");
    }
    setAnalyzing(true);
    setStep("ai");
    try {
      const r = await request("/recognitions", {
        scanType: type,
        images,
        aiConsent: consent,
        useHotPoint: paysWithPoint(membership),
      });
      setResult(r);
      setRead([]);
      setStep("");
      notify(
        r.result.ai.isMock
          ? "Demo sonucu: Fotoğraflar Gemini tarafından analiz edilmedi."
          : "Analiz tamamlandı. Doğru çeşidi sen onaylamalısın.",
      );
    } catch (e) {
      const locked = e.code === "pro_required";
      if (locked) setRead([]);
      setStep(locked ? "locked" : "failed");
      notify(e.message);
    } finally {
      setAnalyzing(false);
      // The number of scans left has changed.
      refresh();
    }
  }
  const hiddenInputs = (
    <>
      <input
        type="file"
        hidden
        ref={fileRef}
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          if (e.target.files[0]) load(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        type="file"
        hidden
        ref={nativeRef}
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          if (e.target.files[0]) load(e.target.files[0]);
          e.target.value = "";
        }}
      />
    </>
  );
  if (camera)
    return (
      <>
        {hiddenInputs}
        <CameraView
          type={type}
          angle={angle}
          help={() => setGuide("live")}
          close={() => setCamera(false)}
          capture={(image) => {
            setImages((old) =>
              type === "Carded"
                ? [image]
                : [...old, image].slice(0, MAX_PHOTOS),
            );
            setResult(null);
            qualityHint(image).then(setQuality);
            setCamera(false);
          }}
          gallery={() => {
            setCamera(false);
            fileRef.current.click();
          }}
          fallback={() => {
            setCamera(false);
            nativeRef.current.click();
          }}
        />
        {guide && (
          <Guide
            type={type}
            angle={angle}
            close={() => setGuide(false)}
            complete={() => setGuide(false)}
          />
        )}
      </>
    );
  return (
    <>
      {hiddenInputs}
      <div className="page-heading">
        <div>
          <h1>Araç Tara</h1>
        </div>
        {type && (
          <button
            disabled={type === "Carded" && analyzing}
            onClick={() => {
              setType(null);
              setImages([]);
              setResult(null);
            }}
          >
            ← Tür Seçimi
          </button>
        )}
      </div>
      {!type ? (
        <>
          <div className="scan-types">
            {[
              [
                "Carded",
                "Kartonetli Araç Tara",
                "Kartonet üzerindeki isim, kod ve seri bilgilerini birlikte oku.",
              ],
              [
                "Loose",
                "Kartonetsiz Araç Tara",
                "Gövde, renk ve jant detaylarından yola çık.",
              ],
            ].map(([t, title, text]) => (
              <article className="scan-type" key={t}>
                <ScanArtwork type={t} />
                <div>
                  <h2>{title}</h2>
                  <p>{text}</p>
                  <div className="actions">
                    <button
                      className="primary"
                      onClick={() => select(t, "camera")}
                    >
                      <Camera size={18} />
                      Fotoğraf Çek
                    </button>
                    <button onClick={() => select(t, "gallery")}>
                      <ImageIcon size={18} />
                      Galeriden Yükle
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="section-heading">
            <h2>
              {type === "Carded" ? "Kartonetli araç" : "Kartonetsiz araç"}
            </h2>
            <button onClick={() => setGuide("help")}>
              <HelpCircle size={18} />
              Çekim Rehberi
            </button>
          </div>
          {images.length ? (
            <>
              <div className="scan-previews" data-count={images.length}>
                {images.map((image, index) => (
                  <figure key={index} className={analyzing ? "analyzing" : ""}>
                    <img
                      src={imageUrl(image)}
                      alt={"Yüklediğin araç fotoğrafı " + (index + 1)}
                    />
                    {analyzing && <div className="scan-line" />}
                    <figcaption>
                      Fotoğraf {index + 1}
                      <div className="actions">
                        <button
                          className="icon-button"
                          disabled={analyzing}
                          onClick={() => setEditing(index)}
                          aria-label={"Fotoğraf " + (index + 1) + " düzenle"}
                        >
                          <Crop size={17} />
                        </button>
                        <button
                          className="icon-button danger"
                          disabled={analyzing}
                          onClick={() => {
                            setImages((old) =>
                              old.filter((_, i) => i !== index),
                            );
                            setResult(null);
                          }}
                          aria-label={"Fotoğraf " + (index + 1) + " kaldır"}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </figcaption>
                  </figure>
                ))}
              </div>
              {quality && (
                <p className="warning" role="status">
                  {quality} Bu kontrol yaklaşık bir uyarıdır.
                </p>
              )}
              {type === "Carded" ? (
                <CardedScan
                  image={images[0]}
                  onBusy={setAnalyzing}
                  replace={() => fileRef.current.click()}
                />
              ) : (
                <>
                  <div className="actions">
                    <button
                      disabled={analyzing || images.length >= MAX_PHOTOS}
                      onClick={() => setCamera(true)}
                    >
                      <Camera size={18} />
                      Fotoğraf Çek
                    </button>
                    <button
                      disabled={analyzing || images.length >= MAX_PHOTOS}
                      onClick={() => fileRef.current.click()}
                    >
                      <ImageIcon size={18} />
                      Galeriden Ekle
                    </button>
                  </div>
                  <AiConsent
                    value={consent}
                    onChange={setConsent}
                    disabled={analyzing}
                  >
                    Taban yazısı okunamazsa fotoğraflarımın araç tanıma amacıyla
                    Google Gemini'ye gönderilmesini onaylıyorum. Kişisel bilgi
                    içermeyen görseller kullanacağım. Genel katalogda yayımlama
                    izni vermiyorum.
                  </AiConsent>
                  {session.mock && (
                    <p className="warning">
                      Demo modu: API anahtarı yok. Gerçek görsel tanıma
                      yapılmayacak ve eşleşme üretilmeyecek.
                    </p>
                  )}
                  <button
                    className="primary scan-analyze"
                    disabled={analyzing || !images.length}
                    onClick={analyze}
                  >
                    <ScanSearch size={26} aria-hidden="true" />
                    {analyzing
                      ? "Fotoğraf ve katalog analizi sürüyor…"
                      : "Analizi Başlat"}
                  </button>
                  <AiRights />
                  {step === "ocr" && (
                    <ScanMethod
                      method="ocr"
                      title="Görsel tarama"
                      detail={
                        progress || "Araçtaki yazılar cihazında okunuyor…"
                      }
                      working
                    />
                  )}
                  {step === "consent" && (
                    <ScanOutcome
                      ref={outcome}
                      title="Eşleşme bulunamadı"
                      text="Araçtaki yazılardan sonuç çıkmadı. Yapay zekâ ile aramak için yukarıdaki izni işaretleyip yeniden dene."
                    />
                  )}
                  {step === "locked" && (
                    <div ref={outcome}>
                      <NotRead />
                    </div>
                  )}
                  {step === "ai" && (
                    <ScanMethod
                      method="ai"
                      title="AI taraması · Gemini"
                      detail="İzin verdiğin fotoğrafların analiz yanıtı bekleniyor."
                      working
                    />
                  )}
                  {step === "ai" && (
                    <p role="status" className="analysis-status">
                      Görseller doğrulanıyor, özellikler çıkarılıyor ve katalog
                      adayları aranıyor. Bu tek istektir; ölçülmeyen ilerleme
                      yüzdesi gösterilmez.
                    </p>
                  )}
                </>
              )}
            </>
          ) : (
            <div className="empty">
              <ScanArtwork type={type} />
              <h2>Aracını kadraja al.</h2>
              <p>
                {type === "Carded"
                  ? "Kartonetin tamamını yukarıdan, paralel ve yansımasız çek."
                  : "İlk fotoğrafı sağ ön çaprazdan, hafif yukarıdan yaklaşık 45° açıyla çek."}
              </p>
              <div className="actions">
                <button className="primary" onClick={() => setCamera(true)}>
                  <Camera size={18} />
                  Kamerayı Aç
                </button>
                <button onClick={() => fileRef.current.click()}>
                  Galeriden Yükle
                </button>
              </div>
            </div>
          )}
          {type === "Loose" &&
            images.length > 0 &&
            !read.length &&
            !result &&
            ["consent", "locked", "failed"].includes(step) && (
              <>
                {step === "failed" && (
                  <ScanOutcome
                    ref={outcome}
                    problem
                    title="AI taraması tamamlanamadı"
                    text="Sorun geçici olabilir. Bu tarama hakkından düşmedi; biraz sonra yeniden deneyebilirsin."
                  />
                )}
                <ScanOptions title="Nasıl devam edelim?">
                  <MissingVehicle images={images} packaging="Loose" look="tile" />
                </ScanOptions>
              </>
            )}
          {read.length > 0 && (
            <section className="recognition-result" ref={outcome}>
              <ScanMethod
                method="ocr"
                title="Görsel tarama · Eşleşme bulundu"
                detail="Araçtaki yazı cihazında okundu. Yapay zekâ hakkın kullanılmadı."
              />
              <h2>Aracını seç</h2>
              <div className="vehicle-grid">
                {read.map((item) => (
                  <VehicleCard
                    key={item.variant_id}
                    item={item}
                    open={open}
                    extra={
                      <>
                        <button
                          onClick={() =>
                            setAdd({
                              variantId: item.variant_id,
                              catalog: item.catalog,
                            })
                          }
                        >
                          Koleksiyonuma Ekle
                        </button>
                        <button onClick={() => chooseList(item)}>
                          Listeme Ekle
                        </button>
                      </>
                    }
                  />
                ))}
              </div>
              {!analyzing && (
                <ScanOptions
                  title="Aradığın araç bunlar değil mi?"
                  text="Sonuç istediğin gibi değilse biriyle devam et."
                >
                  <ScanOption
                    icon={RotateCcw}
                    title="Yeniden tara"
                    hint={
                      paysWithPoint(membership)
                        ? "Bu kez yapay zekâ incelesin (1 Hot Point)"
                        : "Bu kez yapay zekâ incelesin"
                    }
                    onClick={askAi}
                  />
                  <MissingVehicle images={images} packaging="Loose" look="tile" />
                </ScanOptions>
              )}
            </section>
          )}
          {(result || read.length > 0) && <AdSlot placement="scan" />}
          {result && (
            <section className="recognition-result" ref={outcome}>
              {!result.result.matches.length && !result.result.ai.isMock && (
                <ScanOutcome
                  title={
                    result.result.ai.features?.modelName
                      ? IDENTIFIED
                      : "Eşleşme bulunamadı"
                  }
                  text={
                    result.result.ai.features?.modelName
                      ? `Yapay zekâya göre bu araç: ${result.result.ai.features.modelName}. Bildir, inceleyip ekleyelim.`
                      : "Yazı okuma ve yapay zekâ ile aradık, katalogda bulamadık."
                  }
                >
                  <MissingVehicle
                    images={images}
                    packaging="Loose"
                    ai={result.result.ai.features}
                    look="now"
                  />
                </ScanOutcome>
              )}
              <ScanMethod
                method="ai"
                title={
                  result.result.ai.isMock
                    ? "AI taraması yapılmadı · Demo sonucu"
                    : result.cached
                      ? "AI taraması · Önceki sonuç"
                      : "AI taraması · Tamamlandı"
                }
                detail={
                  result.result.ai.isMock
                    ? result.cached
                      ? "Önceki demo sonucu kullanıldı; fotoğraftan araç özellikleri çıkarılmadı."
                      : "Örnek yanıt alındı; fotoğraf gerçek Gemini ile analiz edilmedi."
                    : result.cached
                      ? "Daha önce alınmış AI sonucu kullanıldı; yeni analiz istenmedi."
                      : "Fotoğraflar Gemini ile incelendi. Doğru katalog çeşidini sen onaylamalısın."
                }
              />
              <div className="section-heading">
                <h2>Katalog adayları</h2>
                <span className="status-badge">Kullanıcı onayı gerekiyor</span>
              </div>
              <p>
                {result.result.ai.isMock
                  ? "Demo sonucu; fotoğraftan özellik çıkarılmadı."
                  : "Bu puanlar eşleştirme kurallarının sonucudur; doğruluk olasılığı değildir."}
              </p>
              <details>
                <summary>Yapay zekânın gözlemlerini incele</summary>
                <AiFeatures features={result.result.ai.features} />
              </details>
              {result.result.matches.length ? (
                <div className="vehicle-grid">
                  {result.result.matches.map((m) => (
                    <div key={m.variantId}>
                      <VehicleCard
                        item={{
                          variant_id: m.variantId,
                          photo_id: m.photoId,
                          catalog: m.catalog,
                        }}
                        open={open}
                        extra={
                          <>
                            <button onClick={() => setAdd(m)}>
                              Koleksiyonuma Ekle
                            </button>
                            <button
                              onClick={() =>
                                chooseList({ variant_id: m.variantId })
                              }
                            >
                              Listeme Ekle
                            </button>
                          </>
                        }
                      />
                      <p className="match-evidence">
                        {details(m.score + " puan", ...m.reasons)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="soft-empty">
                  Güvenilir bir katalog adayı bulunamadı. Tahminden yeni araç
                  kaydı oluşturulmadı.
                </p>
              )}
              <details className="panel" open={!result.result.matches.length}>
                <summary>Bu Araç Değil / Hiçbiri</summary>
                <p>
                  Hiçbir aday doğru değilse yönetici doğrulaması isteyebilirsin.
                </p>
                <label>
                  Açıklaman
                  <textarea
                    maxLength={4000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Ayırt edici bir detay biliyorsan ekle…"
                  />
                </label>
                <button
                  disabled={busy || requested === result.id}
                  onClick={async () => {
                    if (
                      await act(
                        () =>
                          request("/verifications", {
                            analysisId: result.id,
                            description,
                          }),
                        "Doğrulama talebin oluşturuldu. Doğrulama Taleplerim ekranından takip edebilirsin.",
                      )
                    )
                      setRequested(result.id);
                  }}
                >
                  {requested === result.id
                    ? "Doğrulama talebin gönderildi"
                    : "Hiçbiri · Doğrulama Talebi Oluştur"}
                </button>
              </details>
              {(result.result.matches.length > 0 ||
                result.result.ai.isMock) && (
                <MissingVehicle
                  images={images}
                  packaging="Loose"
                  ai={
                    result.result.ai.isMock ? null : result.result.ai.features
                  }
                />
              )}
              {result.result.ai.features.suggestedAngles?.length > 0 && (
                <div className="panel">
                  <h3>Ek açı eşleşmeyi iyileştirebilir</h3>
                  <p>
                    Yalnızca aracı ayırt etmeye yardımcı olabilecek önerilen
                    açıları kullan.
                  </p>
                  <div className="actions">
                    {result.result.ai.features.suggestedAngles.map((a) => (
                      <button
                        key={a}
                        onClick={() => {
                          setAngle(a);
                          setGuide("extra");
                        }}
                      >
                        {angleLabels[a] || a}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      )}
      {guide && (
        <Guide
          type={type}
          angle={angle}
          close={() => setGuide(false)}
          complete={() => {
            const source = guide;
            writeStored("hotcollect-guide-" + type, "done");
            setGuide(false);
            if (source === "camera" || source === "extra") setCamera(true);
            if (source === "gallery") fileRef.current.click();
          }}
        />
      )}
      {editing !== null && (
        <ImageEditor
          image={images[editing]}
          close={() => setEditing(null)}
          save={(image) => {
            setImages((old) => old.map((p, i) => (i === editing ? image : p)));
            setResult(null);
            setEditing(null);
          }}
        />
      )}
      {add && (
        <Modal
          title="Seçtiğim Çeşidi Koleksiyona Ekle"
          close={() => setAdd(null)}
        >
          <p>{details(add.catalog.title, variantDetails(add.catalog))}</p>
          <InstanceForm
            busy={busy}
            submit={async (instance) => {
              if (
                await act(
                  () =>
                    request("/collection", {
                      variantId: add.variantId,
                      instance,
                      addCopy: false,
                    }),
                  "Seçtiğin araç eklendi.",
                )
              )
                setAdd(null);
            }}
          />
        </Modal>
      )}
    </>
  );
}
function Guide({ type, angle, close, complete }) {
  const carded = type === "Carded";
  const side = !carded && ["Left", "Right"].includes(angle);
  return (
    <Modal
      title={carded ? "Kartonetli Çekim Rehberi" : "Kartonetsiz Çekim Rehberi"}
      close={close}
    >
      {angle === "Front" ? (
        <ScanArtwork type={type} className="scan-guide-artwork" />
      ) : (
        <ScanArtwork type={side ? "Side" : type} />
      )}
      <h3>
        {carded
          ? "Tam üstten. Tam kadraj. Yansımasız."
          : angleLabels[angle] || "Sağ ön çapraz · 45°"}
      </h3>
      <div className="guide-grid">
        <div className="good-example">
          <span>✓ DOĞRU</span>
          <ScanArtwork type={side ? "Side" : type} />
          <p>
            {carded
              ? "Telefon kartonete paralel; tüm kenarlar ve yazılar kadrajda."
              : "Araç mat zeminde; ön yüz, sağ yan ve jantlar birlikte görünüyor."}
          </p>
        </div>
        <div className="bad-example">
          <span>× KAÇIN</span>
          <div className="glare-example">
            <ScanArtwork type={side ? "Side" : type} />
            <div />
          </div>
          <p>
            {carded
              ? "Parlama, kesik kartonet ve eğik açı yazıları gizler."
              : "Bulanıklık, karanlık ve kesik kadraj ayırt edici detayları gizler."}
          </p>
        </div>
      </div>
      {!carded && angle === "Front" && (
        <figure className="scan-side-example">
          <ScanArtwork type="Side" sizes="260px" />
          <figcaption>
            Yan detay örneği · İlk çekimde ön çapraz açıyı kullan.
          </figcaption>
        </figure>
      )}
      <ul className="guide-tips">
        <li>Sade, mat zemin ve yumuşak dolaylı ışık kullan.</li>
        <li>
          {carded
            ? "Kartonetin tamamını ve ürün kodunu net göster; flash kullanmaktan kaçın."
            : "Kamerayı hafif yukarıda tut; modelin şeklini ve tekerleklerini göster."}
        </li>
        <li>Yüz, insan yansıması ve kişisel bilgileri kadraja alma.</li>
        <li>Başlangıçta tek fotoğraf yeterli. Gerekirse ek açı istenir.</li>
      </ul>
      <button className="primary full" onClick={complete}>
        Anladım, Devam Et
      </button>
    </Modal>
  );
}
function CameraView({ type, angle, capture, close, help, gallery, fallback }) {
  const video = useRef(),
    stream = useRef();
  const [error, setError] = useState(""),
    [overlay, setOverlay] = useState(true),
    [facing, setFacing] = useState("environment"),
    [canSwitch, setCanSwitch] = useState(false),
    [torch, setTorch] = useState(false),
    [hasTorch, setHasTorch] = useState(false),
    [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError("");
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(
          "Bu tarayıcıda canlı kamera kullanılamıyor. Fotoğraf seçiciyi veya galeriyi kullan.",
        );
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1600 } },
          audio: false,
        });
        if (cancelled) {
          media.getTracks().forEach((t) => t.stop());
          return;
        }
        stream.current = media;
        video.current.srcObject = media;
        await video.current.play();
        setReady(true);
        const caps = media.getVideoTracks()[0].getCapabilities?.() || {};
        setHasTorch(!!caps.torch);
        setTorch(false);
        const devices = await navigator.mediaDevices.enumerateDevices();
        setCanSwitch(devices.filter((d) => d.kind === "videoinput").length > 1);
      } catch (e) {
        if (!cancelled)
          setError(
            e.name === "NotAllowedError"
              ? "Kamera izni verilmedi. Tarayıcı ayarlarından izin verebilir veya galeriden yükleyebilirsin."
              : "Kamera açılamadı. Başka bir uygulama kullanıyor olabilir; galeriden de devam edebilirsin.",
          );
      }
    }
    start();
    const stop = () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
      setReady(false);
    };
    // The camera is released in the background and reopened on return.
    const hidden = () => {
      if (document.hidden) stop();
      else if (!stream.current) start();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      cancelled = true;
      stop();
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [facing]);
  async function snap() {
    if (!ready) return;
    const canvas = document.createElement("canvas");
    const v = video.current;
    const ratio = Math.min(1, 1600 / Math.max(v.videoWidth, v.videoHeight));
    canvas.width = Math.round(v.videoWidth * ratio);
    canvas.height = Math.round(v.videoHeight * ratio);
    canvas.getContext("2d").drawImage(v, 0, 0, canvas.width, canvas.height);
    capture({
      mimeType: "image/jpeg",
      data: canvas.toDataURL("image/jpeg", 0.88).split(",")[1],
    });
  }
  async function toggleTorch() {
    try {
      await stream.current
        .getVideoTracks()[0]
        .applyConstraints({ advanced: [{ torch: !torch }] });
      setTorch(!torch);
    } catch {
      setHasTorch(false);
    }
  }
  return (
    <div className="camera-full">
      <header>
        <button
          className="icon-button"
          onClick={close}
          aria-label="Kameradan Çık"
        >
          <ArrowLeft />
        </button>
        <span>
          {type === "Carded" ? "Kartonetli" : "Kartonetsiz"} ·{" "}
          {type === "Carded" ? "Tam üstten" : angleLabels[angle]}
        </span>
        <button
          className="icon-button"
          onClick={help}
          aria-label="Çekim Rehberi"
        >
          <HelpCircle />
        </button>
      </header>
      <div className="camera-stage">
        <video
          ref={video}
          muted
          playsInline
          autoPlay
          aria-label="Canlı kamera önizlemesi"
        />
        {overlay && (
          <span
            className="ghost"
            aria-hidden="true"
            style={{
              border: "2px dashed white",
              borderRadius: 16,
              aspectRatio: type === "Carded" ? "3/4" : "3/2",
              maxHeight: "90%",
              width: type === "Carded" ? "65%" : "90%",
            }}
          />
        )}
        {error && (
          <div className="camera-error" role="alert">
            <p>{error}</p>
            <button onClick={fallback}>Cihazın Fotoğraf Seçicisini Aç</button>
            <button onClick={gallery}>Galeriden Yükle</button>
          </div>
        )}
      </div>
      <p>
        {type === "Carded"
          ? "Tüm kartoneti hizala. Yansımaları azalt."
          : "Sağ ön çaprazdan, hafif yukarıdan çek. Kılavuz yaklaşık hizalama içindir."}
      </p>
      <div className="camera-controls">
        <button
          className="icon-button"
          onClick={gallery}
          aria-label="Galeriden Yükle"
        >
          <ImageIcon />
        </button>
        <button
          className="icon-button"
          onClick={() => setOverlay(!overlay)}
          aria-label={overlay ? "Kılavuzu Gizle" : "Kılavuzu Göster"}
        >
          <Eye />
        </button>
        <button
          className="shutter"
          disabled={!ready}
          onClick={snap}
          aria-label="Fotoğraf Çek"
        >
          <span />
        </button>
        {canSwitch && (
          <button
            className="icon-button"
            onClick={() =>
              setFacing(facing === "environment" ? "user" : "environment")
            }
            aria-label="Kamerayı Değiştir"
          >
            <RefreshCw />
          </button>
        )}
        {hasTorch && (
          <button
            className="icon-button"
            onClick={toggleTorch}
            aria-label="Flash Kontrolü"
            aria-pressed={torch}
          >
            <Zap />
          </button>
        )}
      </div>
      <small>Hizalama çizgileri fotoğrafa ve Gemini'ye gönderilmez.</small>
    </div>
  );
}
function ImageEditor({ image, save, close }) {
  const canvas = useRef(),
    [rotation, setRotation] = useState(0),
    [crop, setCrop] = useState(100),
    [loaded, setLoaded] = useState(null);
  useEffect(() => {
    const i = new Image();
    i.onload = () => setLoaded(i);
    i.src = imageUrl(image);
  }, [image]);
  useEffect(() => {
    if (!loaded) return;
    const c = canvas.current,
      context = c.getContext("2d");
    const sideways = rotation % 180 !== 0;
    const w = sideways ? loaded.height : loaded.width,
      h = sideways ? loaded.width : loaded.height;
    const scale = Math.min(1, 1600 / Math.max(w, h));
    c.width = Math.round((w * scale * crop) / 100);
    c.height = Math.round((h * scale * crop) / 100);
    context.translate(c.width / 2, c.height / 2);
    context.rotate((rotation * Math.PI) / 180);
    context.drawImage(
      loaded,
      (-loaded.width * scale) / 2,
      (-loaded.height * scale) / 2,
      loaded.width * scale,
      loaded.height * scale,
    );
  }, [loaded, rotation, crop]);
  return (
    <Modal title="Fotoğrafı Düzenle" close={close}>
      <canvas ref={canvas} className="edit-canvas" />
      <p className="warning">
        Kırpma ürün kodunu, kartonet yazılarını veya ayırt edici araç
        detaylarını çıkarmamalı.
      </p>
      <label>
        Merkezden kırpma · %{crop}
        <input
          type="range"
          min="60"
          max="100"
          value={crop}
          onChange={(e) => setCrop(Number(e.target.value))}
        />
      </label>
      <div className="actions">
        <button onClick={() => setRotation((r) => (r + 90) % 360)}>
          <RotateCw size={18} />
          90° Döndür
        </button>
        <button
          onClick={() => {
            setRotation(0);
            setCrop(100);
          }}
        >
          Sıfırla
        </button>
        <button
          className="primary"
          onClick={() =>
            save({
              mimeType: "image/jpeg",
              data: canvas.current.toDataURL("image/jpeg", 0.88).split(",")[1],
            })
          }
        >
          Düzenlemeyi Uygula
        </button>
      </div>
    </Modal>
  );
}
async function qualityHint(image) {
  return new Promise((resolve) => {
    const i = new Image();
    i.onload = () => {
      if (i.width < 400 || i.height < 400)
        return resolve("Çözünürlük düşük; yazılar okunamayabilir.");
      const c = document.createElement("canvas");
      c.width = 64;
      c.height = 64;
      const ctx = c.getContext("2d");
      ctx.drawImage(i, 0, 0, 64, 64);
      const { data } = ctx.getImageData(0, 0, 64, 64);
      let sum = 0;
      for (let p = 0; p < data.length; p += 4)
        sum += (data[p] + data[p + 1] + data[p + 2]) / 3;
      const avg = sum / (64 * 64);
      resolve(
        avg < 40
          ? "Fotoğraf karanlık görünüyor. Dolaylı ışığı artır."
          : avg > 235
            ? "Fotoğraf çok parlak görünüyor. Yansımaları azalt."
            : "",
      );
    };
    i.onerror = () => resolve("Fotoğraf önizlemesi açılamadı.");
    i.src = imageUrl(image);
  });
}
