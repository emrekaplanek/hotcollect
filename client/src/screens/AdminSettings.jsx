import React from "react";
import { useApp, useResource, Resource } from "../App";
import { refreshSite } from "../site";
import { AD_PLACES } from "../AdSlot";
import AdminBack from "./AdminBack";
import SettingsForm from "./SettingsForm";
import { AdStats } from "./AdminPlans";
import "../community.css";

export const Page = ({ title, text, children }) => (
  <>
    <AdminBack />
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
    </div>
    <div className="stack">{children}</div>
  </>
);
const number = (min, max, note) => ({
  type: "number",
  min,
  max,
  required: true,
  note,
});

export function AdminAds() {
  const { revision, loadSession } = useApp();
  const state = useResource("/admin/ads", revision);
  return (
    <Page
      title="Reklamlar"
      text="Gerçek reklam yalnız canlı ortamda, onaylı alan adında ve bütün koşullar tamamlandığında çalışır."
    >
      <Resource state={state}>
        {(d) => (
          <>
            <p>
              <a className="button" href="#admin-diagnostics">
                Reklamlar neden çalışıyor veya çalışmıyor?
              </a>
            </p>
            <AdStats days={d.days} places={d.places} />
            <section className="panel">
              <h2>Reklam ayarları</h2>
              <SettingsForm
                key={d.version}
                path="/admin/ads"
                stored={d}
                risks={adRisks}
                saved={() => {
                  refreshSite();
                  loadSession();
                }}
              >
                {(form) => <AdFields {...form} />}
              </SettingsForm>
            </section>
            <History kinds={["settings.ads"]} />
          </>
        )}
      </Resource>
    </Page>
  );
}
function adRisks(next, old) {
  const lines = [];
  if (next.enabled && !next.testMode && (!old.enabled || old.testMode))
    lines.push(
      "Gerçek reklamlara geçiyorsun. Alan adı, onay ve izin koşulları tamamlanan platformlarda reklam yayına girer.",
    );
  if (old.killSwitch && !next.killSwitch)
    lines.push(
      "Acil durdurma kalkıyor; koşulları tamam olan reklamlar yeniden başlar.",
    );
  if (old.hideForAdmins && !next.hideForAdmins)
    lines.push(
      "Yöneticiler de reklam görecek. Kendi reklamına tıklamak Google hesabını kapattırabilir.",
    );
  if (old.hideForPro && !next.hideForPro)
    lines.push(
      "Pro üyelere de reklam gösterilecek. Pro, reklamsız kullanım sözüyle satılıyor.",
    );
  const approved = (a) =>
    (a.domains || []).filter((x) => x.approved).map((x) => x.host);
  const added = approved(next).filter((h) => !approved(old).includes(h));
  if (added.length)
    lines.push(
      `Google AdSense onayı verildi olarak işaretleniyor: ${added.join(", ")}`,
    );
  return lines;
}

function AdFields({ field, toggle, choose, set, value }) {
  const domains = value.domains || [];
  const change = (i, next) =>
    set(
      "domains",
      domains.map((d, k) => (k === i ? { ...d, ...next } : d)),
    );
  return (
    <>
      <fieldset>
        <legend>Genel</legend>
        {toggle(
          "enabled",
          "Reklamlar açık",
          "Bütün üyeler ve platformlar için ana anahtar.",
        )}
        {toggle(
          "killSwitch",
          "Acil durdurma",
          "Bütün reklamları her yerde kapatır, diğer ayarlara dokunmaz. Açık web sayfalarına yaklaşık 1 dakikada, uygulamalara yeniden öne geldiklerinde ulaşır.",
        )}
        {toggle(
          "testMode",
          "Deneme modu",
          "Telefonda Google'ın örnek reklamları, webde boş bir kutu görünür. İstatistik tutulmaz.",
        )}
      </fieldset>
      <fieldset>
        <legend>Kimler reklam görmesin?</legend>
        {toggle(
          "hideForAdmins",
          "Yöneticilere gösterme",
          "Yalnız yönetici hesaplarını etkiler; üyelerin reklamını kapatmaz.",
        )}
        {toggle("hideForPro", "Pro üyelere gösterme")}
      </fieldset>
      <fieldset>
        <legend>Reklam yerleri</legend>
        {Object.entries(AD_PLACES).map(([key, p]) => (
          <div className="ad-place" key={key}>
            {toggle(key, p.name, `${p.type} · ${p.note}`)}
            {value[key] && (
              <details>
                <summary>Web kuralları</summary>
                <div className="settings-fields">
                  {field(
                    `places.${key}.slot`,
                    "Ayrı reklam birimi (isteğe bağlı)",
                    {
                      inputMode: "numeric",
                      note: "Boşsa genel web birimi kullanılır.",
                    },
                  )}
                  {field(
                    `places.${key}.minItems`,
                    "En az içerik (araç sayısı)",
                    {
                      type: "number",
                      min: 0,
                      max: 100,
                      note: "Sayfada bundan az araç varsa reklam çıkmaz.",
                    },
                  )}
                  {choose(`places.${key}.device`, "Cihaz", [
                    ["all", "Hepsi"],
                    ["desktop", "Yalnız geniş ekran"],
                    ["mobile", "Yalnız telefon tarayıcısı"],
                  ])}
                </div>
                <small>
                  Yer anahtarı: {key} · Sayfa: {p.page}
                </small>
              </details>
            )}
          </div>
        ))}
        <small>
          Giriş, yönetim, ayar, fiyatlandırma, hukuki metin ve hata
          sayfalarında, çekim ve yükleme sırasında hiç reklam çıkmaz.
        </small>
      </fieldset>
      <fieldset>
        <legend>Web · AdSense</legend>
        {toggle("web.enabled", "AdSense açık")}
        {toggle("web.manualAds", "Elle yerleştirilen reklamlar açık")}
        {toggle(
          "web.autoAds",
          "Otomatik reklamlar",
          "Açılamaz: Google yerleri kendi seçtiği için yönetici, Pro ve sayfa istisnalarını garanti edemeyiz.",
          { disabled: true },
        )}
        <div className="settings-fields">
          {field("web.clientId", "Yayıncı kimliği", {
            placeholder: "ca-pub-…",
          })}
          {field("web.slot", "Genel reklam birimi numarası", {
            inputMode: "numeric",
          })}
        </div>
        {toggle(
          "web.consentReady",
          "Google sertifikalı izin aracı (CMP) hazır",
          "AdSense hesabında Gizlilik ve mesajlaşma bölümünden kurulur. Sitedeki çerez bandı tek başına bu şartı karşılamaz.",
        )}
      </fieldset>
      <fieldset>
        <legend>İzin verilen reklam alan adları</legend>
        {domains.length === 0 && (
          <p>
            Liste boş; webde gerçek reklam çalışamaz. Kalıcı alan adını satın
            alınca ekle. Geçici adresler eklenemez.
          </p>
        )}
        {domains.map((d, i) => (
          <div className="ad-domain" key={i}>
            <label>
              Alan adı
              <input
                value={d.host}
                placeholder="ornek.com"
                spellCheck={false}
                autoComplete="off"
                required
                onChange={(e) =>
                  change(i, { host: e.target.value, approved: false })
                }
              />
            </label>
            <label className="switch">
              <input
                type="checkbox"
                role="switch"
                checked={d.approved}
                onChange={(e) => change(i, { approved: e.target.checked })}
              />
              <span>
                Google AdSense onayladı
                <small>AdSense hesabında "Hazır" yazınca işaretle.</small>
              </span>
            </label>
            <button
              type="button"
              onClick={() =>
                set(
                  "domains",
                  domains.filter((_, k) => k !== i),
                )
              }
            >
              Kaldır
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            set("domains", [...domains, { host: "", approved: false }])
          }
        >
          Alan adı ekle
        </button>
        <small>
          www ile başlayan adres ayrı bir alan adıdır; kullanıyorsan onu da
          ekle. ads.txt ve app-ads.txt yayıncı kayıtlarını yalnız bu adreslerde
          gösterir.
        </small>
      </fieldset>
      {[
        ["android", "Android · AdMob", "Google Play"],
        ["ios", "iPhone · AdMob", "App Store"],
      ].map(([key, label, store]) => (
        <fieldset key={key}>
          <legend>{label}</legend>
          {toggle(key + ".enabled", "Bu platformda açık")}
          <div className="settings-fields">
            {field(key + ".appId", "Uygulama kimliği", {
              placeholder: "ca-app-pub-…~…",
              note: "Değişirse uygulamanın yeniden derlenmesi gerekir.",
            })}
            {field(key + ".banner", "Banner birimi", {
              placeholder: "ca-app-pub-…/…",
            })}
            {field(key + ".interstitial", "Tam ekran birimi", {
              placeholder: "ca-app-pub-…/…",
            })}
            {field(key + ".native", "Doğal (native) birim", {
              placeholder: "ca-app-pub-…/…",
              note: "Saklanır; uygulamalar henüz kullanmıyor.",
            })}
            {field(key + ".rewarded", "Ödüllü birim", {
              placeholder: "ca-app-pub-…/…",
              note: "Saklanır; ödüllü reklam henüz kapalı.",
            })}
          </div>
          {toggle(
            key + ".storeReady",
            `${store}'da yayında ve AdMob'da onaylı`,
            "İşaretlenmeden bu platformda gerçek reklam çıkmaz.",
          )}
        </fieldset>
      ))}
      <fieldset>
        <legend>Tam ekran reklam sıklığı (telefon)</legend>
        <div className="settings-fields">
          {field(
            "everyScans",
            "Kaç taramada bir?",
            number(0, 100, "0 yazarsan tam ekran reklam kapanır."),
          )}
          {field(
            "minMinutes",
            "İki reklam arası en az (dakika)",
            number(1, 1440),
          )}
          {field("perDay", "Bir günde en çok", number(0, 50))}
        </div>
      </fieldset>
    </>
  );
}

export function AdminAnalytics() {
  const { revision } = useApp();
  const analytics = useResource("/admin/analytics", revision);
  const firebase = useResource("/admin/firebase", revision);
  return (
    <Page
      title="Analytics ve Firebase"
      text="Webdeki tek ölçüm aracı Google Analytics'tir. Ziyaretçi izin vermeden hiçbir şey yüklenmez."
    >
      <section className="panel">
        <h2>Google Analytics</h2>
        <Resource state={analytics}>
          {(d) => (
            <SettingsForm
              key={d.version}
              path="/admin/analytics"
              stored={d}
              saved={refreshSite}
            >
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", "Analytics açık")}
                  {toggle(
                    "events",
                    "Olayları da say",
                    "Kapalıyken yalnız sayfa görüntülemeleri gönderilir.",
                  )}
                  {toggle(
                    "debug",
                    "Hata ayıklama modu",
                    "Olaylar Google Analytics'te DebugView ekranında görünür.",
                  )}
                  <div className="settings-fields">
                    {field(
                      "measurementId",
                      "Kalıcı alan adının ölçüm kimliği",
                      {
                        placeholder: "G-…",
                        note: "Yalnız Marka ve hukuki bilgiler'deki kalıcı alan adında kullanılır.",
                      },
                    )}
                    {field(
                      "temporaryMeasurementId",
                      "Geçici canlı adresin ölçüm kimliği",
                      {
                        placeholder: "G-…",
                      },
                    )}
                    {field(
                      "testMeasurementId",
                      "Test ortamının ölçüm kimliği",
                      {
                        placeholder: "G-…",
                        note: "Boşsa test ortamında ölçüm yapılmaz.",
                      },
                    )}
                  </div>
                  <small>
                    Üç kimlik birbirinden farklı olmalı; böylece veriler
                    karışmaz. Google Analytics'te gelişmiş ölçümün "tarayıcı
                    geçmişine dayalı sayfa değişiklikleri" seçeneğini kapat;
                    sayfaları biz gönderiyoruz.
                  </small>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
      <section className="panel">
        <h2>Firebase</h2>
        <p>
          Şu anda hiçbir uygulamada çalışmıyor. Bilgiler burada hazır bekler;
          mobil uygulamaya eklemek yeniden derleme ister. Özel anahtar veya
          hizmet hesabı dosyası buraya yazılmaz.
        </p>
        <Resource state={firebase}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/firebase" stored={d}>
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", "Firebase açık")}
                  {[
                    ["android", "Android"],
                    ["ios", "iPhone"],
                    ["web", "Web"],
                  ].map(([key, label]) => (
                    <fieldset key={key}>
                      <legend>{label}</legend>
                      {toggle(key + ".enabled", "Bu platformda açık")}
                      <div className="settings-fields">
                        {[
                          ["projectId", "Proje kimliği"],
                          ["appId", "Uygulama kimliği"],
                          ["apiKey", "API anahtarı (herkese açık)"],
                          ["senderId", "Gönderen numarası"],
                          ["authDomain", "Auth alan adı"],
                          ["storageBucket", "Depolama alanı"],
                          ["measurementId", "Ölçüm kimliği"],
                        ].map(([name, text]) => field(`${key}.${name}`, text))}
                      </div>
                    </fieldset>
                  ))}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
      <History kinds={["settings.analytics", "settings.firebase"]} />
    </Page>
  );
}

export function AdminSite() {
  const { revision } = useApp();
  const state = useResource("/admin/site", revision);
  return (
    <Page
      title="Marka ve hukuki bilgiler"
      text="Hukuki sayfalar bu bilgileri kullanır; değişince yeniden kurulum gerekmez."
    >
      <section className="panel">
        <Resource state={state}>
          {(d) => (
            <SettingsForm
              key={d.version}
              path="/admin/site"
              stored={d}
              saved={refreshSite}
              risks={(next, old) =>
                [
                  next.legalReviewed && !old.legalReviewed
                    ? "Hukuki sayfalardaki taslak uyarısı kalkacak. Metinleri yetkili biri inceledi mi?"
                    : null,
                  next.consentVersion !== old.consentVersion
                    ? "Bütün ziyaretçilere çerez tercihi yeniden sorulacak."
                    : null,
                  next.domain !== old.domain
                    ? "Kalıcı alan adı değişiyor. Bu adresteki ziyaretler kalıcı Analytics mülküne gider."
                    : null,
                ].filter(Boolean)
              }
            >
              {({ field, toggle }) => (
                <>
                  <div className="settings-fields">
                    {field("brand", "Marka adı", {
                      required: true,
                      maxLength: 80,
                    })}
                    {field("domain", "Kalıcı alan adı", {
                      placeholder: "ornek.com",
                      note: "Satın alınana kadar boş bırak. Geçici adres yazılamaz.",
                    })}
                    {field("company", "Şirket unvanı", { maxLength: 200 })}
                    {field("email", "İletişim e-postası", { type: "email" })}
                    {field("address", "Adres", { maxLength: 500 })}
                    {field(
                      "consentVersion",
                      "Çerez onayı sürümü",
                      number(
                        1,
                        10000,
                        "Çerez metni değişince bir artır; tercih yeniden sorulur.",
                      ),
                    )}
                  </div>
                  {toggle(
                    "legalReviewed",
                    "Hukuki metinler yetkili biri tarafından incelendi",
                    "İşaretlenene kadar sayfalarda taslak uyarısı görünür.",
                  )}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
      <History kinds={["settings.site"]} />
    </Page>
  );
}

export function AdminScanRules() {
  const { revision } = useApp();
  const state = useResource("/admin/scan-rules", revision);
  return (
    <Page
      title="Tarama hakkı ve Hot Point"
      text="Bütün üyeler için geçerli kurallar. Tek bir üyeyi Kullanıcılar ekranından değiştir."
    >
      <section className="panel">
        <Resource state={state}>
          {(d) => (
            <SettingsForm
              key={d.version}
              path="/admin/scan-rules"
              stored={d}
              risks={(next, old) =>
                [
                  next.baseLimit !== old.baseLimit
                    ? `Kişisel limiti olmayan bütün Standart üyelerin hakkı ${old.baseLimit} yerine ${next.baseLimit} olacak.`
                    : null,
                  next.pointsPerScan !== old.pointsPerScan
                    ? next.pointsPerScan
                      ? `Üyeler ${next.pointsPerScan} Hot Point ile 1 tarama hakkı alabilecek.`
                      : "Hot Point dönüşümü kapanacak."
                    : null,
                ].filter(Boolean)
              }
            >
              {({ field }) => (
                <>
                  <div className="settings-fields">
                    {field(
                      "baseLimit",
                      "Standart planın tarama hakkı",
                      number(
                        0,
                        1000,
                        "Hesap başına bir kez verilir, yenilenmez.",
                      ),
                    )}
                    {field("pointsPerScan", "1 bonus tarama kaç Hot Point?", {
                      type: "number",
                      min: 1,
                      max: 100000,
                      optional: true,
                      placeholder: "Belirlenmedi",
                      note: "Boşken dönüşüm kapalıdır.",
                    })}
                  </div>
                  <small>
                    Kullanım sırası: standart hak, bonus tarama, sonra üye
                    onaylarsa tarama başına 1 Hot Point. Ödüllü reklamla hak
                    kazanma, Google'ın sunucu doğrulaması eklenene kadar kapalı.
                  </small>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </section>
    </Page>
  );
}

const places = {
  ads: "Reklamlar",
  analytics: "Analytics",
  firebase: "Firebase",
  site: "Marka ve hukuki bilgiler",
  seo: "Google ve açık sayfalar",
};
export function AdminDiagnostics() {
  const { revision } = useApp();
  const state = useResource("/admin/diagnostics", revision);
  return (
    <Page
      title="Reklam ve ölçüm teşhisi"
      text="Yalnız kayıtlı ayarları denetler. Google'a istek gönderilmez; gösterim veya tıklama oluşmaz."
    >
      <Resource state={state}>
        {(d) => (
          <>
            <section className="panel">
              <dl className="member-stats">
                <div>
                  <dt>Ortam</dt>
                  <dd>{d.stageName}</dd>
                </div>
                <div>
                  <dt>Adres</dt>
                  <dd>{d.host}</dd>
                </div>
                <div>
                  <dt>Adres türü</dt>
                  <dd>{d.temporaryHost ? "Geçici" : "Kalıcı veya yerel"}</dd>
                </div>
              </dl>
              {d.stage === "unknown" && (
                <p className="warning">
                  Sunucu hangi ortam olduğunu bildirmiyor. Bu durumda gerçek
                  reklam açılamaz; sunucudaki kurulum dosyası güncellenmeli.
                </p>
              )}
            </section>
            <section className="panel">
              <h2>Durum</h2>
              <ul className="diagnostics">
                {d.rows.map((r) => (
                  <li key={r.key}>
                    <div>
                      <strong>{r.label}</strong>
                      <span>{r.state}</span>
                    </div>
                    <div>
                      <span
                        className={"plan-badge" + (r.configured ? " pro" : "")}
                      >
                        {r.configured ? "Ayarlandı" : "Ayarlanmadı"}
                      </span>{" "}
                      <span className={"plan-badge" + (r.active ? " pro" : "")}>
                        {r.active ? "Etkin" : "Etkin değil"}
                      </span>
                    </div>
                    {r.reasons.length > 0 && (
                      <ul>
                        {r.reasons.map((x) => (
                          <li key={x}>{x}</li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            <section className="panel">
              <h2>Ayar sürümleri</h2>
              {d.versions.length ? (
                <ul>
                  {d.versions.map((v) => (
                    <li key={v.key}>
                      {places[v.key]}: sürüm {v.version} ·{" "}
                      {new Date(v.updated_at).toLocaleString("tr-TR")}
                      {v.updated_by && ` · ${v.updated_by}`}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Henüz ayar kaydedilmedi; güvenli varsayılanlar geçerli.</p>
              )}
            </section>
          </>
        )}
      </Resource>
      <History />
    </Page>
  );
}

export function History({ kinds }) {
  const { revision } = useApp();
  const state = useResource("/admin/settings-history", revision);
  return (
    <section className="panel">
      <h2>Değişiklik geçmişi</h2>
      <Resource state={state}>
        {(rows) => {
          const shown = (Array.isArray(rows) ? rows : []).filter(
            (r) => !kinds || kinds.includes(r.action),
          );
          return shown.length ? (
            <ul className="settings-history">
              {shown.slice(0, 20).map((r) => (
                <li key={r.id}>
                  <strong>{places[r.action.replace("settings.", "")]}</strong>{" "}
                  {r.reason}
                  <small>
                    {r.actor_name || "Yönetici"} ·{" "}
                    {new Date(r.created_at).toLocaleString("tr-TR")}
                  </small>
                </li>
              ))}
            </ul>
          ) : (
            <p>Henüz değişiklik yok.</p>
          );
        }}
      </Resource>
    </section>
  );
}
