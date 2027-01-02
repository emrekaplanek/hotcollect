import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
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
import LoosePhotoSlots from "./LoosePhotoSlots";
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
  useHCTranslation(["common","scan"]);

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
    outcome = useRef(null),
    targetSlot = useRef("Front");
  // New photos or another vehicle type make earlier results meaningless.
  useEffect(() => {
    setStep("");
    setRead([]);
    return () => reading.current?.abort();
  }, [type, images]);
  const workspace = useRef(null);
  // The picker may leave the page scrolled to an old button. Restore the compact
  // photo + consent + analyse overview, rather than jumping past the photo.
  useEffect(() => {
    if (images.length) workspace.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [images, quality]);
  function receive(image) {
    const slot=targetSlot.current || `Extra-${Date.now()}`;
    setImages(old=>type === "Carded" ? [image] : [...old.filter(p=>p.slot!==slot), {...image,slot}].slice(0,MAX_PHOTOS));
    setResult(null); qualityHint(image).then(setQuality);
  }
  const pickAngle=(slot,source)=>{ targetSlot.current=slot;setAngle(slot);if(source==='camera')setCamera(true);else fileRef.current.click(); };
  const loosePhotos=<LoosePhotoSlots images={images} disabled={analyzing} take={s=>pickAngle(s,'camera')} gallery={s=>pickAngle(s,'gallery')} edit={setEditing} remove={i=>{setImages(old=>old.filter((_,n)=>n!==i));setResult(null);}}/>;
  function select(t, source) {
    targetSlot.current="Front";setAngle("Front");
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
      receive(image);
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
    if (!canUseAi(membership)) {
      setRead([]);
      return setStep("locked");
    }
    // What the device found stays on screen while the permission is asked for.
    if (!consent) return setStep("consent");
    setAnalyzing(true);
    setStep("ai");
    try {
      const r = await request("/recognitions", {
        scanType: type,
        images: images.map(({mimeType,data})=>({mimeType,data})),
        aiConsent: consent,
        useHotPoint: paysWithPoint(membership),
      });
      setResult(r);
      setRead([]);
      setStep("");
      notify(
        r.result.ai.isMock
          ? _t("m_c89e6ccb")
          : _t("m_a70bb863"),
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
            receive(image);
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
    <div ref={workspace} className="scan-workspace" data-scan-type={type || "select"} data-has-photos={images.length > 0}>
      {hiddenInputs}
      <div className="page-heading">
        <div>
          <h1>{type ? _t(type === "Carded" ? "m_ba7e207f" : "m_b6d7d92e") : _t("m_9f0fbc9c")}</h1>
        </div>
        {type && <div className="scan-header-actions">
          <button className="scan-header-control" aria-label={_t("m_c7ed274b")} onClick={() => setGuide("help")}><HelpCircle size={19} aria-hidden="true"/><span>{_t("m_c7ed274b")}</span></button>
          <button className="scan-header-control" aria-label={_t("scanLayout.changeType")} disabled={type === "Carded" && analyzing} onClick={() => { setType(null);setImages([]);setResult(null); }}><ArrowLeft size={19} aria-hidden="true"/><span>{_t("scanLayout.changeType")}</span></button>
        </div>}
      </div>
      {!type ? (
        <>
          <div className="scan-types">
            {[
              [
                "Carded",
                _t("m_2b89d16f"),
                _t("m_7e5cc6d3"),
              ],
              [
                "Loose",
                _t("m_726d68d8"),
                _t("m_8fc53927"),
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
                      <Camera size={18} />{_t("m_d114cc60")}</button>
                    <button onClick={() => select(t, "gallery")}>
                      <ImageIcon size={18} />{_t("m_74c4f5d3")}</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <>
          {images.length ? (
            <>
              {type === "Loose" ? loosePhotos : <div className="scan-previews" data-count={images.length}>
                {images.map((image, index) => (
                  <figure key={index} className={analyzing ? "analyzing" : ""}>
                    <img
                      src={imageUrl(image)}
                      alt={_t("m_39da4e65", {p0: index + 1})}
                    />
                    {analyzing && <div className="scan-line" />}
                    <figcaption>{_t("m_21de9371")}{" "}{index + 1}
                      <div className="actions">
                        <button
                          className="icon-button"
                          disabled={analyzing}
                          onClick={() => setEditing(index)}
                          aria-label={_t("m_4d399fb9", {p0: index + 1})}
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
                          aria-label={_t("m_73dc981a", {p0: index + 1})}
                        >
                          <Trash2 size={17} />
                        </button>
                      </div>
                    </figcaption>
                  </figure>
                ))}
              </div>}
              {quality && (
                <p className="warning" role="status">{_t("m_655e87be", {p0: quality})}</p>
              )}
              {type === "Carded" ? (
                <CardedScan
                  image={images[0]}
                  onBusy={setAnalyzing}
                  replace={() => fileRef.current.click()}
                />
              ) : (
                <>
                  <AiConsent
                    value={consent}
                    onChange={setConsent}
                    disabled={analyzing}
                  >{_t("m_3252ecf2")}</AiConsent>
                  {session.mock && (
                    <p className="warning">{_t("m_348fc9b4")}</p>
                  )}
                  <button
                    className="primary scan-analyze"
                    disabled={analyzing || !images.length}
                    onClick={analyze}
                  >
                    <ScanSearch size={26} aria-hidden="true" />
                    {analyzing
                      ? _t("m_13e6f4aa")
                      : _t("m_9f7f89aa")}
                  </button>
                  <AiRights />
                  {step === "ocr" && (
                    <ScanMethod
                      method="ocr"
                      title={_t("m_7a7cc152")}
                      detail={
                        progress || _t("m_597eb914")
                      }
                      working
                    />
                  )}
                  {step === "consent" && (
                    <ScanOutcome
                      ref={outcome}
                      title={read.length ? _t("scan.aiNeedsConsent") : _t("m_a876cb11")}
                      text={read.length ? _t("scan.aiNeedsConsentText") : _t("m_50afbe5d")}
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
                      title={_t("m_6ad50d2b")}
                      detail={_t("m_2082e8fb")}
                      working
                    />
                  )}
                  {step === "ai" && (
                    <p role="status" className="analysis-status">{_t("m_7d5fdd75")}</p>
                  )}
                </>
              )}
            </>
          ) : (
            type === "Loose" ? loosePhotos : <div className="empty">
              <ScanArtwork type={type} />
              <h2>{_t("m_4d26d269")}</h2>
              <p>
                {type === "Carded"
                  ? _t("m_6bf3d841")
                  : _t("m_f4138e90")}
              </p>
              <div className="actions">
                <button className="primary" onClick={() => setCamera(true)}>
                  <Camera size={18} />{_t("m_b6a19900")}</button>
                <button onClick={() => fileRef.current.click()}>{_t("m_74c4f5d3")}</button>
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
                    title={_t("m_12f101ce")}
                    text={_t("m_7d4ca48a")}
                  />
                )}
                <ScanOptions title={_t("m_662293b2")}>
                  <MissingVehicle images={images} packaging="Loose" look="tile" />
                </ScanOptions>
              </>
            )}
          {read.length > 0 && (
            <section className="recognition-result" ref={step === "consent" ? null : outcome}>
              <ScanMethod
                method="ocr"
                title={_t("m_e2dcccda")}
                detail={_t("m_5051edda")}
              />
              <h2>{_t("m_9e4a86e9")}</h2>
              <div className="vehicle-grid scan-candidate-grid">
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
                        >{_t("m_e3300f5d")}</button>
                        <button onClick={() => chooseList(item)}>{_t("m_b530f451")}</button>
                      </>
                    }
                  />
                ))}
              </div>
              {!analyzing && (
                <ScanOptions
                  title={_t("m_225ec377")}
                  text={_t("m_65efddd3")}
                >
                  <ScanOption
                    icon={RotateCcw}
                    title={_t("m_e8ef5e69")}
                    hint={
                      paysWithPoint(membership)
                        ? _t("m_1da77d95")
                        : _t("m_d5c37f40")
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
                      : _t("m_a876cb11")
                  }
                  text={
                    result.result.ai.features?.modelName
                      ? _t("m_cae38f20", {p0: result.result.ai.features.modelName})
                      : _t("m_1083203a")
                  }
                >
                  {result.result.ai.features?.modelName && <a className="button primary" href={"#catalog?q="+encodeURIComponent(result.result.ai.features.modelName)}>{_t("feedback.allVariants")}</a>}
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
                    ? _t("m_70f75ba0")
                    : result.cached
                      ? _t("m_8f523008")
                      : _t("m_70ec27e8")
                }
                detail={
                  result.result.ai.isMock
                    ? result.cached
                      ? _t("m_9f287058")
                      : _t("m_58bc88e4")
                    : result.cached
                      ? _t("m_da2bd4ff")
                      : _t("m_cda54421")
                }
              />
              <div className="section-heading">
                <h2>{_t("m_9bdb78cd")}</h2>
                <span className="status-badge">{_t("m_f1cdfe9e")}</span>
              </div>
              <p>
                {result.result.ai.isMock
                  ? _t("m_70302896")
                  : _t("m_170716d5")}
              </p>
              <details>
                <summary>{_t("m_5912f004")}</summary>
                <AiFeatures features={result.result.ai.features} />
              </details>
              {result.result.matches.length > 0 && result.result.ai.features?.modelName && <a className="button" href={"#catalog?q="+encodeURIComponent(result.result.ai.features.modelName)}>{_t("feedback.allVariants")}</a>}
              {result.result.matches.length ? (
                <div className="vehicle-grid scan-candidate-grid">
                  {result.result.matches.slice(0, 5).map((m) => (
                    <div key={m.variantId}>
                      <VehicleCard
                        item={{
                          variant_id: m.variantId,
                          photo_id: m.photoId,
                          catalog: m.catalog,
                        }}
                        open={open}
                        className="scan-candidate-card"
                        compare={false}
                        extra={
                          <>
                            <button onClick={() => setAdd(m)}>{_t("m_e3300f5d")}</button>
                            <button
                              onClick={() =>
                                chooseList({ variant_id: m.variantId })
                              }
                            >{_t("m_b530f451")}</button>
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
                <p className="soft-empty">{_t("m_ebd50953")}</p>
              )}
              <details className="panel" open={!result.result.matches.length}>
                <summary>{_t("m_d065a783")}</summary>
                <p>{_t("m_181030cb")}</p>
                <label>{_t("m_cf5c375e")}<textarea
                    maxLength={4000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={_t("m_bead84ab")}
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
                        _t("m_79b166dd"),
                      )
                    )
                      setRequested(result.id);
                  }}
                >
                  {requested === result.id
                    ? _t("m_f2bd8472")
                    : _t("m_7da57fcb")}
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
                  <h3>{_t("m_df78a195")}</h3>
                  <p>{_t("m_280be1ba")}</p>
                  <div className="actions">
                    {result.result.ai.features.suggestedAngles.map((a) => (
                      <button
                        key={a}
                        onClick={() => {
                          targetSlot.current = ["Base","BaseText"].includes(a) ? "Base" : null;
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
            setImages((old) => old.map((p, i) => (i === editing ? {...p,...image} : p)));
            setResult(null);
            setEditing(null);
          }}
        />
      )}
      {add && (
        <Modal
          title={_t("m_206780ab")}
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
                  _t("m_0fc0b6e6"),
                )
              )
                setAdd(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
function Guide({ type, angle, close, complete }) {
  useHCTranslation(["common","scan"]);

  const carded = type === "Carded";
  const side = !carded && ["Left", "Right"].includes(angle);
  const base = !carded && ["Base", "BaseText"].includes(angle);
  const guideArtwork = base ? "Base" : side ? "Side" : type;
  return (
    <Modal
      title={carded ? _t("m_11e26e3c") : _t("m_ef3afdef")}
      close={close}
    >
      {angle === "Front" ? (
        <ScanArtwork type={type} className="scan-guide-artwork" />
      ) : (
        <ScanArtwork type={guideArtwork} />
      )}
      <h3>
        {carded
          ? _t("m_02e835c4")
          : angleLabels[angle] || _t("m_71f5a4e3")}
      </h3>
      <div className="guide-grid">
        <div className="good-example">
          <span>{_t("m_d33bced6")}</span>
          <ScanArtwork type={guideArtwork} />
          <p>
            {carded
              ? _t("m_43687eef")
              : _t(base ? "scan.baseGood" : "m_643c82c3")}
          </p>
        </div>
        <div className="bad-example">
          <span>{_t("m_a3540b48")}</span>
          <div className="glare-example">
            <ScanArtwork type={guideArtwork} />
            <div />
          </div>
          <p>
            {carded
              ? _t("m_a73bce4c")
              : _t(base ? "scan.baseBad" : "m_9ed6e698")}
          </p>
        </div>
      </div>
      {!carded && angle === "Front" && (
        <figure className="scan-side-example">
          <ScanArtwork type="Base" sizes="260px" />
          <figcaption>{_t("m_4193b026")}</figcaption>
        </figure>
      )}
      <ul className="guide-tips">
        <li>{_t("m_e9c220ce")}</li>
        <li>
          {carded
            ? _t("m_e09d70cb")
            : _t(base ? "scan.baseTip" : "m_701518d7")}
        </li>
        <li>{_t("m_2298f842")}</li>
        <li>{_t("m_8454fdb4")}</li>
      </ul>
      <button className="primary full" onClick={complete}>{_t("m_e1a3ba43")}</button>
    </Modal>
  );
}
function CameraView({ type, angle, capture, close, help, gallery, fallback }) {
  useHCTranslation(["common","scan"]);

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
          _t("m_4b871272"),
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
              ? _t("m_72d4bed2")
              : _t("m_6c916b39"),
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
          aria-label={_t("m_73caf6a4")}
        >
          <ArrowLeft />
        </button>
        <span>
          {type === "Carded" ? "Kartonetli" : "Kartonetsiz"} ·{" "}
          {type === "Carded" ? _t("m_c3b61839") : angleLabels[angle]}
        </span>
        <button
          className="icon-button"
          onClick={help}
          aria-label={_t("m_c7ed274b")}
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
          aria-label={_t("m_2f908c05")}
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
            <button onClick={fallback}>{_t("m_b4931e8a")}</button>
            <button onClick={gallery}>{_t("m_74c4f5d3")}</button>
          </div>
        )}
      </div>
      <p>
        {type === "Carded"
          ? _t("m_c0decd84")
          : _t("m_7af4ce2f")}
      </p>
      <div className="camera-controls">
        <button
          className="icon-button"
          onClick={gallery}
          aria-label={_t("m_74c4f5d3")}
        >
          <ImageIcon />
        </button>
        <button
          className="icon-button"
          onClick={() => setOverlay(!overlay)}
          aria-label={overlay ? _t("m_77a1f42f") : _t("m_cd0e8047")}
        >
          <Eye />
        </button>
        <button
          className="shutter"
          disabled={!ready}
          onClick={snap}
          aria-label={_t("m_d114cc60")}
        >
          <span />
        </button>
        {canSwitch && (
          <button
            className="icon-button"
            onClick={() =>
              setFacing(facing === "environment" ? "user" : "environment")
            }
            aria-label={_t("m_793f2b3b")}
          >
            <RefreshCw />
          </button>
        )}
        {hasTorch && (
          <button
            className="icon-button"
            onClick={toggleTorch}
            aria-label={_t("m_52a21908")}
            aria-pressed={torch}
          >
            <Zap />
          </button>
        )}
      </div>
      <small>{_t("m_3795df4f")}</small>
    </div>
  );
}
function ImageEditor({ image, save, close }) {
  useHCTranslation(["common","scan"]);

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
    <Modal title={_t("m_bd206c12")} close={close}>
      <canvas ref={canvas} className="edit-canvas" />
      <p className="warning">{_t("m_ebf147a3")}</p>
      <label>{_t("m_0bbb1b5c")}{crop}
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
          <RotateCw size={18} />{_t("m_d7a0fbea")}</button>
        <button
          onClick={() => {
            setRotation(0);
            setCrop(100);
          }}
        >{_t("m_4cf27c11")}</button>
        <button
          className="primary"
          onClick={() =>
            save({
              mimeType: "image/jpeg",
              data: canvas.current.toDataURL("image/jpeg", 0.88).split(",")[1],
            })
          }
        >{_t("m_2d991eb6")}</button>
      </div>
    </Modal>
  );
}
async function qualityHint(image) {
  return new Promise((resolve) => {
    const i = new Image();
    i.onload = () => {
      if (i.width < 400 || i.height < 400)
        return resolve(_t("m_2cf80ff4"));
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
          ? _t("m_1f75402c")
          : avg > 235
            ? _t("m_41a4d450")
            : "",
      );
    };
    i.onerror = () => resolve(_t("m_e1d1e1da"));
    i.src = imageUrl(image);
  });
}
