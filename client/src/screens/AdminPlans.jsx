import React from "react";
import { useApp, useResource, Resource } from "../App";
import AdminBack from "./AdminBack";
import SettingsForm from "./SettingsForm";
import { AD_PLACES } from "../AdSlot";
import "../community.css";

const n = (v) => Number(v || 0).toLocaleString("tr-TR");
const tl = (v) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" }).format(
    v || 0,
  );
const platforms = { web: "Web", ios: "iPhone", android: "Android" };
export function MemberSummary() {
  const { revision } = useApp();
  const state = useResource("/access/summary", revision);
  return (
    <Resource state={state}>
      {(d) => (
        <dl className="panel member-stats" aria-label="Üye özeti">
          {[
            ["Toplam üye", d.members],
            ["Pro", d.pro],
            ["Standart", d.standard],
            ["AI hakkı biten", d.used_up],
            ["Toplam AI taraması", d.ai_scans],
            ["Son 7 gün aktif", d.active_7],
            ["Son 30 gün aktif", d.active_30],
            ["Son 30 gün katılan", d.joined_30],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{n(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Resource>
  );
}

export default function AdminPlans() {
  const { revision } = useApp();
  const pricing = useResource("/admin/pricing", revision);
  const payments = useResource("/admin/payments", revision);
  const sources = {
    iyzico: "Web (iyzico)",
    apple: "App Store",
    google: "Google Play",
    admin: "Yönetici açtı",
  };
  return (
    <>
      <AdminBack />
      <div className="page-heading">
        <h1>Üyelik ve ödeme</h1>
      </div>
      <div className="stack">
        <section className="panel">
          <h2>Pro üyelikler</h2>
          <Resource state={payments}>
            {({ subscriptions }) =>
              subscriptions.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Kaynak</th>
                        <th>Aktif</th>
                        <th>Yenilemesi açık</th>
                        <th>30 günde biten</th>
                        <th>Yıllık tutar</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subscriptions.map((s) => (
                        <tr key={s.source}>
                          <th scope="row">{sources[s.source]}</th>
                          <td>{n(s.active)}</td>
                          <td>{n(s.renewing)}</td>
                          <td>{n(s.ending_30)}</td>
                          <td>{tl(s.yearly)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>Henüz Pro üyelik yok. Admin hesapları burada sayılmaz.</p>
              )
            }
          </Resource>
        </section>
        <section className="panel">
          <h2>Fiyat</h2>
          <Resource state={pricing}>
            {(d) => (
              <SettingsForm key={d.version} path="/admin/pricing" stored={d}>
                {({ field, toggle }) => (
                  <>
                    <div className="settings-fields">
                      {field("amount", "Yıllık Pro fiyatı (TL)", {
                        type: "number",
                        min: 1,
                        step: "0.01",
                        required: true,
                      })}
                      {field("listAmount", "Normal fiyat (TL)", {
                        type: "number",
                        min: 1,
                        step: "0.01",
                        required: true,
                        note: "İndirim yüzdesi bu iki fiyattan hesaplanır.",
                      })}
                      {field("termsUrl", "Satış sözleşmesi adresi", {
                        type: "url",
                        placeholder: "https://",
                      })}
                      {field("privacyUrl", "Gizlilik politikası adresi", {
                        type: "url",
                        placeholder: "https://",
                      })}
                    </div>
                    {toggle("showOldPrice", "Normal fiyatı üstü çizili göster")}
                    <small>
                      Bunu yalnız Pro gerçekten normal fiyattan satıldıysa aç.
                      Uygulanmamış bir fiyatı üstü çizili göstermek yasak.
                      Kapalıyken "Lansman indirimi" yazar. Buradaki fiyat yalnız
                      gösterilir; iyzico, App Store ve Google Play fiyatlarını
                      kendi panellerinde ayrıca değiştir.
                    </small>
                  </>
                )}
              </SettingsForm>
            )}
          </Resource>
        </section>
        <section className="panel">
          <h2>Ödeme bağlantıları</h2>
          <p>
            Banka ve mağaza hesapların açılınca doldur. Gizli anahtarlar
            şifrelenerek saklanır ve bir daha gösterilmez; alanı boş bırakırsan
            kayıtlı anahtar korunur.
          </p>
          <Resource state={payments}>
            {({ settings: d }) => (
              <SettingsForm key={d.version} path="/admin/payments" stored={d}>
                {({ field, toggle }) => {
                  const secret = (name, label) =>
                    field(name, label, {
                      type: "password",
                      autoComplete: "new-password",
                      placeholder: d.saved[name.split(".")[1]]
                        ? "Kayıtlı · değiştirmek için yaz"
                        : "Henüz girilmedi",
                    });
                  return (
                    <>
                      <fieldset>
                        <legend>Web · iyzico</legend>
                        {toggle("iyzico.enabled", "Web ödemesi açık")}
                        {toggle(
                          "iyzico.sandbox",
                          "Deneme ortamı (yalnız adminler ödeme yapabilir)",
                        )}
                        <div className="settings-fields">
                          {secret("iyzico.apiKey", "API anahtarı")}
                          {secret("iyzico.secretKey", "Gizli anahtar")}
                          {field("iyzico.planCode", "Ödeme planı kodu", {
                            note: "iyzico panelinde yıllık abonelik planı oluşturunca verilir.",
                          })}
                        </div>
                        <small>
                          iyzico bildirim adresi: {location.origin}
                          /webhooks/iyzico
                        </small>
                      </fieldset>
                      <fieldset>
                        <legend>iPhone · App Store</legend>
                        {toggle("apple.enabled", "App Store ödemesi açık")}
                        <div className="settings-fields">
                          {field("apple.bundleId", "Paket kimliği")}
                          {field("apple.productId", "Abonelik ürün kimliği")}
                        </div>
                        <small>
                          App Store Server Notifications (V2) adresi:{" "}
                          {location.origin}/webhooks/apple
                        </small>
                      </fieldset>
                      <fieldset>
                        <legend>Android · Google Play</legend>
                        {toggle("google.enabled", "Google Play ödemesi açık")}
                        <div className="settings-fields">
                          {field("google.packageName", "Paket adı")}
                          {field("google.productId", "Abonelik ürün kimliği")}
                          {secret(
                            "google.serviceAccount",
                            "Hizmet hesabı (JSON dosyasının tamamı)",
                          )}
                        </div>
                        <small>
                          Gerçek zamanlı bildirim adresi: {location.origin}
                          /webhooks/google
                        </small>
                      </fieldset>
                    </>
                  );
                }}
              </SettingsForm>
            )}
          </Resource>
        </section>
      </div>
    </>
  );
}

export function AdStats({ days, places }) {
  const shown = days.reduce((sum, d) => sum + d.impressions, 0);
  const clicks = days.reduce((sum, d) => sum + d.clicks, 0);
  const top = Math.max(1, ...days.map((d) => d.impressions));
  const date = (v) =>
    new Date(v).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  const rate = (c, i) =>
    i
      ? "%" +
        ((c / i) * 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 })
      : "–";
  return (
    <section className="panel" aria-labelledby="ad-stats">
      <h2 id="ad-stats">Son 30 gün</h2>
      <dl className="member-stats">
        <div>
          <dt>Gösterim</dt>
          <dd>{n(shown)}</dd>
        </div>
        <div>
          <dt>Tıklama</dt>
          <dd>{n(clicks)}</dd>
        </div>
        <div>
          <dt>Tıklama oranı</dt>
          <dd>{rate(clicks, shown)}</dd>
        </div>
      </dl>
      {shown === 0 ? (
        <p>Henüz gerçek reklam gösterimi yok.</p>
      ) : (
        <>
          <h3>Günlük gösterim</h3>
          <small>En yüksek gün: {n(top)}</small>
          <div className="day-bars" aria-hidden="true">
            {days.map((d) => (
              <span
                key={d.day}
                style={{ height: (d.impressions / top) * 100 + "%" }}
                title={`${date(d.day)}: ${n(d.impressions)} gösterim, ${n(d.clicks)} tıklama`}
              />
            ))}
          </div>
          <div className="actions" style={{ justifyContent: "space-between" }}>
            <small>{date(days[0].day)}</small>
            <small>{date(days.at(-1).day)}</small>
          </div>
          <details>
            <summary>Günlük tablo</summary>
            <Table
              head={["Gün", "Gösterim", "Tıklama"]}
              rows={days
                .filter((d) => d.impressions || d.clicks)
                .map((d) => [date(d.day), n(d.impressions), n(d.clicks)])}
            />
          </details>
          <h3>Yerlere göre</h3>
          <Table
            head={["Yer", "Gösterim", "Tıklama", "Oran"]}
            rows={places.map((p) => [
              `${platforms[p.platform]} · ${AD_PLACES[p.placement]?.name || p.placement}`,
              n(p.impressions),
              n(p.clicks),
              rate(p.clicks, p.impressions),
            ])}
          />
        </>
      )}
      <small>
        Bu sayılar uygulamanın kendi sayımıdır. Kazanç ve kesin rakamlar{" "}
        <a href="https://admob.google.com" target="_blank" rel="noreferrer">
          AdMob
        </a>{" "}
        ve{" "}
        <a
          href="https://www.google.com/adsense"
          target="_blank"
          rel="noreferrer"
        >
          AdSense
        </a>{" "}
        hesaplarındadır.
      </small>
    </section>
  );
}
function Table({ head, rows }) {
  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row">{first}</th>
              {rest.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
