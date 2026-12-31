import { useRouter } from "expo-router";
import React from "react";
import { View } from "react-native";
import { useAdRefresh } from "@/lib/ads";
import type { Row as Data } from "@/lib/api";
import { can, useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Badge, Button, Field, opts, Panel, Resource, Row, Screen, Select, T, Toggle } from "@/ui/kit";
import { AdStats, Denied, placements, Stats } from "./admin-plans";
import { Disclosure } from "./saved-filters";
import { SettingsForm, type Tools } from "./settings-form";

const notes: Record<string, string> = {
  home: "Ana sayfada akışın altında. Şimdilik yalnız webde.", catalog: "Katalog sonuçlarının altında.", feed: "Katalogda 12. araçtan sonra, daha fazla araç varsa.",
  detail: "Araç bilgilerinin altında.", collection: "Koleksiyon listesinin altında.", scan: "Tarama bittikten sonra; telefonda tam ekran reklam da buna bağlıdır.",
};
const DEVICES = opts([["all", "Hepsi"], ["desktop", "Yalnız geniş ekran"], ["mobile", "Yalnız telefon tarayıcısı"]]);

const approved = (a: Data): string[] => (a.domains ?? []).filter((d: Data) => d.approved).map((d: Data) => d.host);
export const adRisks = (next: Data, old: Data) => {
  const added = approved(next).filter((h) => !approved(old).includes(h));
  return [
    next.enabled && !next.testMode && (!old.enabled || old.testMode) && "Gerçek reklamlara geçiyorsun. Alan adı, onay ve izin koşulları tamamlanan platformlarda reklam yayına girer.",
    old.killSwitch && !next.killSwitch && "Acil durdurma kalkıyor; koşulları tamam olan reklamlar yeniden başlar.",
    old.hideForAdmins && !next.hideForAdmins && "Yöneticiler de reklam görecek. Kendi reklamına tıklamak Google hesabını kapattırabilir.",
    old.hideForPro && !next.hideForPro && "Pro üyelere de reklam gösterilecek. Pro, reklamsız kullanım sözüyle satılıyor.",
    added.length > 0 && `Google AdSense onayı verildi olarak işaretleniyor: ${added.join(", ")}`,
  ];
};

function Domains({ set, value }: Tools) {
  const domains: Data[] = value.domains ?? [];
  const change = (i: number, next: Data) => set("domains", domains.map((d, k) => (k === i ? { ...d, ...next } : d)));
  return (
    <>
      <T kind="h3">İzin verilen reklam alan adları (web)</T>
      {domains.length ? null : <T kind="muted">Liste boş; webde gerçek reklam çalışamaz. Kalıcı alan adını satın alınca ekle. Geçici adresler eklenemez.</T>}
      {domains.map((d, i) => (
        <View key={i} style={{ gap: 8 }}>
          <Field label={`${i + 1}. alan adı`} placeholder="ornek.com" keyboardType="url" autoCapitalize="none" autoCorrect={false} value={d.host} onChangeText={(host) => change(i, { host, approved: false })} />
          <Toggle label="Google AdSense onayladı" hint={'AdSense hesabında "Hazır" yazınca işaretle.'} value={!!d.approved} onChange={(on) => change(i, { approved: on })} />
          <Button compact title="Kaldır" label={`${d.host || "Boş"} alan adını kaldır`} onPress={() => set("domains", domains.filter((_, k) => k !== i))} />
        </View>
      ))}
      <Button title="Alan adı ekle" onPress={() => set("domains", [...domains, { host: "", approved: false }])} />
    </>
  );
}
function AdFields(tools: Tools) {
  const { field, toggle, set, value } = tools;
  return (
    <>
      {toggle("enabled", "Reklamlar açık", "Bütün üyeler ve platformlar için ana anahtar.")}
      {toggle("killSwitch", "Acil durdurma", "Bütün reklamları her yerde kapatır, diğer ayarlara dokunmaz. Açık web sayfalarına yaklaşık 1 dakikada, uygulamalara yeniden öne geldiklerinde ulaşır.")}
      {toggle("testMode", "Deneme modu", "Telefonda Google'ın örnek reklamları, webde boş bir kutu görünür. İstatistik tutulmaz.")}
      <T kind="h3">Kimler reklam görmesin?</T>
      {toggle("hideForAdmins", "Yöneticilere gösterme", "Yalnız yönetici hesaplarını etkiler; üyelerin reklamını kapatmaz.")}
      {toggle("hideForPro", "Pro üyelere gösterme")}
      <T kind="h3">Reklam yerleri</T>
      {Object.entries(placements).map(([key, label]) => (
        <React.Fragment key={key}>
          {toggle(key, label, notes[key])}
          {value[key] ? (
            <Disclosure title={`${label}: web kuralları`}>
              {field(`places.${key}.slot`, `${label}: ayrı reklam birimi`, { hint: "Boşsa genel web birimi kullanılır." })}
              {field(`places.${key}.minItems`, `${label}: en az araç sayısı`, { hint: "Sayfada bundan az araç varsa reklam çıkmaz." })}
              <Select label={`${label}: cihaz`} options={DEVICES} value={value.places?.[key]?.device ?? "all"} onChange={(v) => set(`places.${key}.device`, v)} />
            </Disclosure>
          ) : null}
        </React.Fragment>
      ))}
      <T kind="small">Giriş, yönetim, ayar, fiyatlandırma ve hata ekranlarında, çekim ve yükleme sırasında hiç reklam çıkmaz.</T>
      <T kind="h3">Web · AdSense</T>
      {toggle("web.enabled", "AdSense açık")}
      {toggle("web.manualAds", "Elle yerleştirilen reklamlar açık")}
      {toggle("web.autoAds", "Otomatik reklamlar", "Açılamaz: Google yerleri kendi seçtiği için yönetici, Pro ve sayfa istisnalarını garanti edemeyiz.", true)}
      {field("web.clientId", "Yayıncı kimliği", { placeholder: "ca-pub-…" })}
      {field("web.slot", "Genel reklam birimi numarası")}
      {toggle("web.consentReady", "Google sertifikalı izin aracı (CMP) hazır", "AdSense hesabında Gizlilik ve mesajlaşma bölümünden kurulur. Sitedeki çerez bandı tek başına bu şartı karşılamaz.")}
      <Domains {...tools} />
      {[["android", "Android · AdMob", "Google Play"], ["ios", "iPhone · AdMob", "App Store"]].map(([key, label, store]) => (
        <React.Fragment key={key}>
          <T kind="h3">{label}</T>
          {toggle(key + ".enabled", `${label} açık`)}
          {field(key + ".appId", "Uygulama kimliği", { placeholder: "ca-app-pub-…~…", hint: "Değişirse uygulamanın yeniden derlenmesi gerekir." })}
          {field(key + ".banner", "Banner birimi", { placeholder: "ca-app-pub-…/…" })}
          {field(key + ".interstitial", "Tam ekran birimi", { placeholder: "ca-app-pub-…/…" })}
          {field(key + ".native", "Doğal (native) birim", { placeholder: "ca-app-pub-…/…", hint: "Saklanır; uygulamalar henüz kullanmıyor." })}
          {field(key + ".rewarded", "Ödüllü birim", { placeholder: "ca-app-pub-…/…", hint: "Saklanır; ödüllü reklam henüz kapalı." })}
          {toggle(key + ".storeReady", `${store}'da yayında ve AdMob'da onaylı`, "İşaretlenmeden bu platformda gerçek reklam çıkmaz.")}
        </React.Fragment>
      ))}
      <T kind="h3">Tam ekran reklam sıklığı (telefon)</T>
      {field("everyScans", "Kaç taramada bir?", { hint: "0 yazarsan tam ekran reklam kapanır." })}
      {field("minMinutes", "İki reklam arası en az (dakika)")}
      {field("perDay", "Bir günde en çok")}
    </>
  );
}
export function AdsScreen() {
  const { session, revision } = useApp();
  const router = useRouter();
  const allowed = !!session?.admin && can(session, "AdsManage");
  const state = useResource<Data>(allowed ? "/admin/ads" : null, revision);
  useAdRefresh(state.data?.version);
  if (!allowed) return <Denied title="Reklamlar" />;
  return (
    <Screen title="Reklamlar" subtitle="Gerçek reklam yalnız canlı ortamda ve bütün koşullar tamamlandığında çalışır.">
      <Button title="Reklamlar neden çalışıyor veya çalışmıyor?" onPress={() => router.push("/admin/diagnostics")} />
      <Resource state={state}>
        {(d) => (
          <>
            <AdStats days={d.days} places={d.places} />
            <Panel>
              <T kind="h2">Reklam ayarları</T>
              <SettingsForm key={d.version} path="/admin/ads" stored={d} risks={adRisks} numbers={["everyScans", "minMinutes", "perDay", ...Object.keys(d.value.places ?? {}).map((p) => `places.${p}.minItems`)]}>{(tools) => <AdFields {...tools} />}</SettingsForm>
            </Panel>
            <History kinds={["ads"]} />
          </>
        )}
      </Resource>
    </Screen>
  );
}

const firebaseFields = [["projectId", "Proje kimliği"], ["appId", "Uygulama kimliği"], ["apiKey", "API anahtarı (herkese açık)"], ["senderId", "Gönderen numarası"], ["authDomain", "Auth alan adı"], ["storageBucket", "Depolama alanı"], ["measurementId", "Ölçüm kimliği"]];
function useSetting(path: string, permission = "SettingsManage") {
  const { session, revision } = useApp();
  const allowed = !!session?.admin && can(session, permission);
  return { allowed, state: useResource<Data>(allowed ? path : null, revision) };
}
export function AnalyticsScreen() {
  const { allowed, state } = useSetting("/admin/analytics");
  const { state: firebase } = useSetting("/admin/firebase");
  if (!allowed) return <Denied title="Analytics ve Firebase" />;
  return (
    <Screen title="Analytics ve Firebase" subtitle="Webdeki tek ölçüm aracı Google Analytics'tir. Ziyaretçi izin vermeden hiçbir şey yüklenmez.">
      <Panel>
        <T kind="h2">Google Analytics</T>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/analytics" stored={d}>
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", "Analytics açık")}
                  {toggle("events", "Olayları da say", "Kapalıyken yalnız sayfa görüntülemeleri gönderilir.")}
                  {toggle("debug", "Hata ayıklama modu", "Olaylar Google Analytics'te DebugView ekranında görünür.")}
                  {field("measurementId", "Kalıcı alan adının ölçüm kimliği", { placeholder: "G-…", hint: "Yalnız kalıcı alan adında kullanılır." })}
                  {field("temporaryMeasurementId", "Geçici canlı adresin ölçüm kimliği", { placeholder: "G-…" })}
                  {field("testMeasurementId", "Test ortamının ölçüm kimliği", { placeholder: "G-…", hint: "Boşsa test ortamında ölçüm yapılmaz." })}
                  <T kind="small">Üç kimlik birbirinden farklı olmalı; böylece veriler karışmaz.</T>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <Panel>
        <T kind="h2">Firebase</T>
        <T kind="muted">Şu anda hiçbir uygulamada çalışmıyor. Bilgiler burada hazır bekler; mobil uygulamaya eklemek yeniden derleme ister. Özel anahtar veya hizmet hesabı dosyası buraya yazılmaz.</T>
        <Resource state={firebase}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/firebase" stored={d}>
              {({ field, toggle }) => (
                <>
                  {toggle("enabled", "Firebase açık")}
                  {[["android", "Android"], ["ios", "iPhone"], ["web", "Web"]].map(([key, label]) => (
                    <Disclosure key={key} title={label}>
                      {toggle(key + ".enabled", `${label} için açık`)}
                      {firebaseFields.map(([name, text]) => field(`${key}.${name}`, `${label}: ${text}`))}
                    </Disclosure>
                  ))}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <History kinds={["analytics", "firebase"]} />
    </Screen>
  );
}
export function SiteScreen() {
  const { allowed, state } = useSetting("/admin/site");
  if (!allowed) return <Denied title="Marka ve hukuki bilgiler" />;
  return (
    <Screen title="Marka ve hukuki bilgiler" subtitle="Hukuki sayfalar bu bilgileri kullanır; değişince yeniden kurulum gerekmez.">
      <Panel>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/site" stored={d} numbers={["consentVersion"]} risks={(next, old) => [
              next.legalReviewed && !old.legalReviewed && "Hukuki sayfalardaki taslak uyarısı kalkacak. Metinleri yetkili biri inceledi mi?",
              next.consentVersion !== old.consentVersion && "Bütün ziyaretçilere çerez tercihi yeniden sorulacak.",
              next.domain !== old.domain && "Kalıcı alan adı değişiyor. Bu adresteki ziyaretler kalıcı Analytics mülküne gider.",
            ]}>
              {({ field, toggle }) => (
                <>
                  {field("brand", "Marka adı")}
                  {field("domain", "Kalıcı alan adı", { placeholder: "ornek.com", hint: "Satın alınana kadar boş bırak. Geçici adres yazılamaz." })}
                  {field("company", "Şirket unvanı")}
                  {field("email", "İletişim e-postası")}
                  {field("address", "Adres")}
                  {field("consentVersion", "Çerez onayı sürümü", { hint: "Çerez metni değişince bir artır; tercih yeniden sorulur." })}
                  {toggle("legalReviewed", "Hukuki metinler yetkili biri tarafından incelendi", "İşaretlenene kadar sayfalarda taslak uyarısı görünür.")}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <History kinds={["site"]} />
    </Screen>
  );
}
export const seoRisks = (next: Data, old: Data) => [
  next.indexing && !old.indexing && "Google ve diğer arama motorları kalıcı alan adındaki sayfaları listeleyebilecek. Listeden silinmek günler sürebilir.",
  next.vehicles && !old.vehicles && "Katalogdan üretilen bütün sayfalar arama motorlarına sunulacak. Katalog verisini yayınlama hakkı netleşti mi?",
  next.memberPhotos && !old.memberPhotos && "Üyelerin katalog için onay verdiği fotoğraflar giriş yapmadan görülebilecek.",
  !next.pages && old.pages && "Giriş gerektirmeyen bütün sayfalar kapanacak; paylaşılmış bağlantıları çalışmayacak.",
];
export function SeoScreen() {
  const { allowed, state } = useSetting("/admin/seo");
  const { state: report } = useSetting("/admin/seo/report");
  if (!allowed) return <Denied title="Google ve açık sayfalar" />;
  return (
    <Screen title="Google ve açık sayfalar" subtitle="Giriş yapmadan okunabilen sayfaların genel ayarları. Rehberler, sayfa başlıkları ve ad eşleştirmeleri webdeki yönetim ekranında düzenlenir.">
      <Panel>
        <Resource state={report}>
          {(d) => (
            <>
              <T kind="h2">{d.open ? "Google'a açık" : "Google'a kapalı"}</T>
              {d.reasons.map((x: string) => <T key={x} kind="small">• {x}</T>)}
              <Stats items={[["Araç", d.counts.cars], ["Çeşit", d.counts.variants], ["Site haritasındaki sayfa", d.sitemap]]} />
            </>
          )}
        </Resource>
      </Panel>
      <Panel>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/seo" stored={d} risks={seoRisks}>
              {({ field, toggle }) => (
                <>
                  {toggle("pages", "Açık sayfalar yayında", "Araç, yıl, seri ve rehber sayfaları giriş yapmadan açılır.")}
                  {toggle("indexing", "Google'da listelensin", "Yalnız canlı ortamda ve kalıcı alan adında etki eder.")}
                  {toggle("vehicles", "Katalog verisinin kullanım izni netleşti", "İşaretlenene kadar araçlardan üretilen sayfalar Google'a kapalı kalır.")}
                  {toggle("memberPhotos", "Üye fotoğrafları açık sayfalarda görünsün", "Yalnız onaylanan ve sahibinin izin verdiği fotoğraflar. Veri kaynağının fotoğrafları hiç gösterilmez.")}
                  {toggle("widgets", "Araç ve koleksiyon kartları başka sitelere eklenebilsin")}
                  {field("verification", "Search Console doğrulama kodu", { hint: "HTML etiketi yönteminde content değerini yaz." })}
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <History kinds={["seo"]} />
    </Screen>
  );
}
export function ScanRulesScreen() {
  const { allowed, state } = useSetting("/admin/scan-rules", "CreditsManage");
  if (!allowed) return <Denied title="Tarama hakkı ve Hot Point" />;
  return (
    <Screen title="Tarama hakkı ve Hot Point" subtitle="Bütün üyeler için geçerli kurallar. Tek bir üyeyi Kullanıcılar ekranından değiştir.">
      <Panel>
        <Resource state={state}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/scan-rules" stored={d} numbers={["baseLimit"]} optional={["pointsPerScan"]} risks={(next, old) => [
              next.baseLimit !== old.baseLimit && `Kişisel limiti olmayan bütün Standart üyelerin hakkı ${old.baseLimit} yerine ${next.baseLimit} olacak.`,
              next.pointsPerScan !== old.pointsPerScan && (next.pointsPerScan ? `Üyeler ${next.pointsPerScan} Hot Point ile 1 tarama hakkı alabilecek.` : "Hot Point dönüşümü kapanacak."),
            ]}>
              {({ field }) => (
                <>
                  {field("baseLimit", "Standart planın tarama hakkı", { hint: "Hesap başına bir kez verilir, yenilenmez." })}
                  {field("pointsPerScan", "1 bonus tarama kaç Hot Point?", { placeholder: "Belirlenmedi", hint: "Boşken dönüşüm kapalıdır." })}
                  <T kind="small">Kullanım sırası: standart hak, bonus tarama, sonra üye onaylarsa tarama başına 1 Hot Point. Ödüllü reklamla hak kazanma, Google'ın sunucu doğrulaması eklenene kadar kapalı.</T>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
    </Screen>
  );
}

const names: Record<string, string> = { ads: "Reklamlar", analytics: "Analytics", firebase: "Firebase", site: "Marka ve hukuki bilgiler", seo: "Google ve açık sayfalar" };
export function DiagnosticsScreen() {
  const { session, revision } = useApp();
  const allowed = !!session?.admin && (can(session, "AdsManage") || can(session, "SettingsManage"));
  const state = useResource<Data>(allowed ? "/admin/diagnostics" : null, revision);
  if (!allowed) return <Denied title="Reklam ve ölçüm teşhisi" />;
  return (
    <Screen title="Reklam ve ölçüm teşhisi" subtitle="Yalnız kayıtlı ayarları denetler. Google'a istek gönderilmez; gösterim veya tıklama oluşmaz.">
      <Resource state={state}>
        {(d) => (
          <>
            <Panel>
              <Stats items={[["Ortam", d.stageName], ["Adres", d.host], ["Adres türü", d.temporaryHost ? "Geçici" : "Kalıcı veya yerel"]]} />
              {d.stage === "unknown" ? <T>Sunucu hangi ortam olduğunu bildirmiyor. Bu durumda gerçek reklam açılamaz; sunucudaki kurulum dosyası güncellenmeli.</T> : null}
            </Panel>
            {d.rows.map((r: Data) => (
              <Panel key={r.key} style={{ gap: 6 }}>
                <T kind="h3">{r.label}</T>
                <T>{r.state}</T>
                <Row wrap><Badge tone={r.configured ? "accent" : "plain"} text={r.configured ? "Ayarlandı" : "Ayarlanmadı"} /><Badge tone={r.active ? "accent" : "plain"} text={r.active ? "Etkin" : "Etkin değil"} /></Row>
                {r.reasons.map((x: string) => <T key={x} kind="small">• {x}</T>)}
              </Panel>
            ))}
            <Panel>
              <T kind="h2">Ayar sürümleri</T>
              {d.versions.length ? d.versions.map((v: Data) => <T key={v.key}>{names[v.key]}: sürüm {v.version} · {moment(v.updated_at)}{v.updated_by ? ` · ${v.updated_by}` : ""}</T>) : <T kind="muted">Henüz ayar kaydedilmedi; güvenli varsayılanlar geçerli.</T>}
            </Panel>
          </>
        )}
      </Resource>
      {allowed ? <History /> : null}
    </Screen>
  );
}
function History({ kinds }: { kinds?: string[] }) {
  const { revision } = useApp();
  const state = useResource<Data[]>("/admin/settings-history", revision);
  return (
    <Disclosure title="Değişiklik geçmişi">
      <Resource state={state} rows={1}>
        {(rows) => {
          const shown = (Array.isArray(rows) ? rows : []).filter((r) => !kinds || kinds.includes(r.action.replace("settings.", ""))).slice(0, 20);
          return shown.length ? shown.map((r) => <View key={r.id}><T kind="strong">{names[r.action.replace("settings.", "")]}</T><T>{r.reason}</T><T kind="small">{r.actor_name || "Yönetici"} · {moment(r.created_at)}</T></View>) : <T kind="muted">Henüz değişiklik yok.</T>;
        }}
      </Resource>
    </Disclosure>
  );
}
