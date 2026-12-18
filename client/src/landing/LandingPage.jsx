import React from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Camera,
  Check,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  Heart,
  Layers3,
  Library,
  LockKeyhole,
  Moon,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
} from "lucide-react";
import { useApp } from "../App";
import ScanArtwork from "../ScanArtwork";
import Logo from "../Logo";
import heroSmall from "../assets/landing/skyline-orange-480.jpg";
import heroLarge from "../assets/landing/skyline-orange-960.jpg";

import "./landing.css";

const features = [
  {
    icon: Library,
    title: "Katalog araması",
    text: "Model, yıl, seri, renk ve ürün koduyla kataloğu keşfet. Aynı modelin farklı çeşitlerini karşılaştır.",
    tag: "KATALOG KEŞFİ",
  },
  {
    icon: Layers3,
    title: "Fiziksel kopyalar",
    text: "Aynı çeşidin kartonetli ve kartonetsiz kopyalarını ayrı sakla. Kondisyon, alış tarihi, fiyat ve kişisel notlarını ekle.",
    tag: "KİŞİSEL KOLEKSİYON",
  },
  {
    icon: Heart,
    title: "İstek listeleri",
    text: "Favorilerini seç, almak istediklerini biriktir. Takaslıkların ya da özel seçkilerin için kendi listelerini oluştur.",
    tag: "SANA ÖZEL LİSTELER",
  },
  {
    icon: TrendingUp,
    title: "İstatistikler",
    text: "Marka ve yıl dağılımlarını, araç adetlerini ve alış kayıtlarını incele. Serilerindeki sahip olduğun ve eksik araçları keşfet.",
    tag: "İSTATİSTİKLER VE SERİLER",
  },
];

export default function LandingPage({ notice, dismissNotice }) {
  const { session, theme, setTheme } = useApp();
  const authError = new URLSearchParams(location.search).has("authError");
  return (
    <div className="landing-page">
      <a className="skip" href="#landing-main">
        İçeriğe geç
      </a>
      <header className="landing-header" id="giris">
        <a
          className="brand landing-brand"
          href="#"
          aria-label="HotCollect ana sayfa"
        >
          <Logo alt="" />
        </a>
        <nav className="landing-links" aria-label="Sayfa bölümleri">
          <a href="#ozellikler">Özellikler</a>
          <a href="#nasil-calisir">Nasıl çalışır?</a>
          <a href="#merak-edilenler">Merak edilenler</a>
        </nav>
        <nav className="landing-auth" aria-label="Giriş seçenekleri">
          {session.google && (
            <a
              className="button primary landing-google-login"
              href="/auth/google"
            >
              <GoogleIcon />
              Google ile giriş yap
            </a>
          )}
          {!session.google && (
            <span className="landing-login-pending">Giriş hazırlanıyor</span>
          )}
        </nav>
      </header>
      <main id="landing-main" tabIndex={-1}>
        {(authError || (session.googleEnabled && !session.google)) && (
          <div className="landing-notice">
            {authError && (
              <p className="error" role="alert">
                Google girişi tamamlanamadı. Sağ üstteki giriş düğmesinden
                tekrar deneyebilirsin.
              </p>
            )}
            {session.googleEnabled && !session.google && (
              <p className="warning" role="status">
                Google girişi için sunucu yapılandırması tamamlanmalı.
              </p>
            )}
          </div>
        )}
        <section className="landing-hero" aria-labelledby="landing-heading">
          <div className="landing-hero-copy">
            <h1 id="landing-heading">
              Küçük araçlar.
              <br />
              <span>Büyük bir tutku.</span>
            </h1>
            <p className="landing-lead">
              Katalogda araç ara, fiziksel kopyalarını kaydet ve listelerini
              düzenle.
            </p>
            <div className="landing-hero-actions">
              <a className="button primary" href="#ozellikler">
                HotCollect’i keşfet
                <ArrowDown size={17} />
              </a>
              <a className="landing-text-link" href="#nasil-calisir">
                Nasıl çalışır?
                <ArrowUpRight size={17} />
              </a>
            </div>
            <div className="landing-trust">
              <span>
                <Check size={15} />
                Kartonetli & kartonetsiz
              </span>
              <span>
                <LockKeyhole size={14} />
                Sana özel koleksiyon
              </span>
            </div>
          </div>
          <div className="landing-hero-visual">
            <div className="landing-art-header">
              <span className="landing-live-dot" />
              DİJİTAL GARAJIN<span>HC / 01</span>
            </div>
            <span className="landing-hero-scan">
              <img
                className="landing-hero-image"
                src={heroLarge}
                srcSet={`${heroSmall} 480w, ${heroLarge} 960w`}
                sizes="(min-width: 1000px) 540px, (min-width: 600px) 600px, 90vw"
                width="960"
                height="960"
                alt="Turuncu X-ışınlı Skyline R34 illüstrasyonu"
                fetchPriority="high"
                decoding="async"
              />
              <span className="scan-artwork-beam" aria-hidden="true" />
              <span className="scan-artwork-grid" aria-hidden="true" />
            </span>
          </div>
        </section>
        <section
          id="ozellikler"
          className="landing-features"
          aria-labelledby="features-heading"
        >
          <div className="landing-section-heading">
            <h2 id="features-heading">Koleksiyon yönetimi</h2>
            <p>
              İlk aracından en özel parçana kadar, koleksiyonunun her adımında
              yanında.
            </p>
          </div>
          <div className="landing-feature-grid">
            {features.map(({ icon: Icon, title, text, tag }, index) => (
              <article className="landing-feature" key={tag}>
                <div className="landing-feature-top">
                  <Icon size={25} />
                  <span>0{index + 1}</span>
                </div>
                <p className="landing-feature-tag">{tag}</p>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section
          className="landing-recognition"
          aria-labelledby="recognition-heading"
        >
          <div className="landing-scan-visual">
            <div className="landing-scan-frame">
              <ScanArtwork
                type="Carded"
                sizes="(max-width: 599px) 42vw, 240px"
              />
              <ScanArtwork
                type="Loose"
                sizes="(max-width: 599px) 42vw, 240px"
              />
            </div>
            <div className="landing-scan-label">
              <ScanLine size={18} />
              <span>FOTOĞRAFTAN KEŞFE</span>
            </div>
            <div className="landing-angle-badge">
              <Camera size={17} />
            </div>
          </div>
          <div className="landing-recognition-copy">
            <h2 id="recognition-heading">Fotoğrafla tanıma</h2>
            <p>
              Kamera ya da galeriyle başla. Görsel çekim rehberleriyle aracını
              kadraja al; yapay zekâ gözlemlerini katalog adaylarıyla
              karşılaştır.
            </p>
            <ul>
              <li>
                <Check />
                Kartonetli ve kartonetsiz araçlar için ayrı çekim akışları.
              </li>
              <li>
                <Check />
                Renk, jant ve seri gibi ayırt edici detaylarla karşılaştırma.
              </li>
              <li>
                <Check />
                Koleksiyonuna eklemeden önce son seçim her zaman sende.
              </li>
            </ul>
            {session.mock && (
              <p className="landing-demo-note">
                <CircleHelp size={16} />
                Görsel tanıma bu ortamda demo modunda; gerçek araç analizi etkin
                değil.
              </p>
            )}
            <a href="#nasil-calisir" className="landing-text-link">
              Keşif akışını incele
              <ArrowUpRight size={17} />
            </a>
          </div>
        </section>
        <section
          id="nasil-calisir"
          className="landing-how"
          aria-labelledby="how-heading"
        >
          <div className="landing-section-heading">
            <h2 id="how-heading">Nasıl çalışır?</h2>
          </div>
          <div className="landing-steps">
            {[
              {
                icon: Library,
                title: "Aracını keşfet",
                text: "Katalogda ara veya fotoğrafla tanıma akışından başla.",
              },
              {
                icon: CheckCheck,
                title: "Doğru çeşidi seç",
                text: "Yıl, renk, jant ve seri detaylarını karşılaştır. Aracını sen onayla.",
              },
              {
                icon: Heart,
                title: "Koleksiyonuna ekle",
                text: "Koleksiyonuna ekle, fiziksel kopyalarını kaydet ya da özel bir listeye al.",
              },
            ].map(({ icon: Icon, title, text }, i) => (
              <article key={title}>
                <div className="landing-step-number">
                  0{i + 1}
                  <Icon size={21} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="landing-privacy">
          <ShieldCheck size={28} />
          <div>
            <h2>Gizlilik</h2>
            <p>
              Kişisel fotoğrafların varsayılan olarak paylaşılmaz. Görsel analiz
              ve genel katalog fotoğrafı katkısı için izinleri sen yönetirsin.
            </p>
          </div>
          <span>ÖNCE SENİN KONTROLÜN.</span>
        </section>
        <section
          id="merak-edilenler"
          className="landing-faq"
          aria-labelledby="faq-heading"
        >
          <div>
            <h2 id="faq-heading">Sık sorulan sorular</h2>
          </div>
          <div className="landing-faq-list">
            {[
              {
                q: "Aynı araçtan birden fazla varsa?",
                a: "Her çeşit koleksiyonunda yalnızca bir kez listelenir. Her fiziksel kopyanın kondisyonunu, ambalajını ve alış bilgilerini ayrı kaydedebilirsin.",
              },
              {
                q: "Sadece kartonetli araçlar için mi?",
                a: "Kartonetli ve kartonetsiz araçlarını yönetebilirsin. Fotoğraf akışında da iki tür için ayrı seçim ve görsel çekim rehberleri bulunur.",
              },
              {
                q: "Telefondan kullanabilir miyim?",
                a: "Evet. HotCollect mobil, tablet ve masaüstü tarayıcılarına uyumlu bir web uygulamasıdır. Kamera desteği cihazına, tarayıcına ve verdiğin izne bağlıdır.",
              },
            ].map(({ q, a }) => (
              <details key={q}>
                <summary>
                  {q}
                  <ChevronRight size={18} />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="landing-final">
          <h2>Hesabına giriş yap</h2>
          <a className="button primary" href="#giris">
            Giriş seçenekleri
            <ArrowUpRight size={18} />
          </a>
          <div className="landing-final-line" />
        </section>
      </main>
      <footer className="landing-footer">
        <a className="brand" href="#" aria-label="HotCollect ana sayfa">
          <Logo alt="" />
        </a>
        <p>Bağımsız bir koleksiyon uygulaması.</p>
        <div className="landing-footer-actions">
          <a href="#help">Yardım ve Gizlilik</a>
          <button
            className="icon-button"
            aria-label="Temayı değiştir"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </footer>
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button
            className="icon-button"
            onClick={dismissNotice}
            aria-label="Bildirimi kapat"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4.1h5.4a4.6 4.6 0 0 1-2 3v2.6h3.4c2-1.9 2.8-4.4 2.8-7.5ZM12 22c2.7 0 5-.9 6.8-2.5l-3.4-2.6c-.9.6-2 1-3.4 1a6 6 0 0 1-5.7-4.1H2.8v2.7A10 10 0 0 0 12 22ZM6.3 13.8A6 6 0 0 1 6 12c0-.6.1-1.2.3-1.8V7.5H2.8A10 10 0 0 0 2 12c0 1.6.4 3.1.8 4.5l3.5-2.7ZM12 6.1c1.5 0 2.8.5 3.9 1.5l3-3A9.8 9.8 0 0 0 12 2a10 10 0 0 0-9.2 5.5l3.5 2.7A6 6 0 0 1 12 6.1Z"
      />
    </svg>
  );
}
