import { ui as _ui, t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import { LanguagePicker } from "../i18n";
import React from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronRight,
  CircleHelp,
  Heart,
  Layers3,
  Library,
  LockKeyhole,
  Moon,
  ShieldCheck,
  Sun,
  TrendingUp,
} from "lucide-react";
import { useApp } from "../App";
import ScanArtwork from "../ScanArtwork";
import { LegalLinks } from "../screens/Legal";
import Logo from "../Logo";
import heroSmall from "../assets/landing/skyline-orange-480.jpg";
import heroLarge from "../assets/landing/skyline-orange-960.jpg";

import "./landing.css";

const features = [
  {
    icon: Library,
    title: "Katalog araması",
    text: "Model, yıl, seri, renk ve ürün koduyla kataloğu keşfet. Aynı modelin farklı çeşitlerini karşılaştır.",
  },
  {
    icon: Layers3,
    title: "Fiziksel kopyalar",
    text: "Aynı çeşidin kartonetli ve kartonetsiz kopyalarını ayrı sakla. Kondisyon, alış tarihi, fiyat ve kişisel notlarını ekle.",
  },
  {
    icon: Heart,
    title: "İstek listeleri",
    text: "Favorilerini seç, almak istediklerini biriktir. Takaslıkların ya da özel seçkilerin için kendi listelerini oluştur.",
  },
  {
    icon: TrendingUp,
    title: "İstatistikler",
    text: "Marka ve yıl dağılımlarını, araç adetlerini ve alış kayıtlarını incele. Serilerindeki sahip olduğun ve eksik araçları keşfet.",
  },
];

export default function LandingPage({ notice, dismissNotice }) {
  useHCTranslation(["common","landingpage"]);

  const { session, dark, setTheme } = useApp();
  const authError = new URLSearchParams(location.search).has("authError");
  return (
    <div className="landing-page">
      <a className="skip" href="#landing-main">{_t("m_0a89f3cb")}</a>
      <header className="landing-header" id="giris">
        <a
          className="brand landing-brand"
          href="#"
          aria-label={_t("m_a8dd155e")}
        >
          <Logo alt="" />
        </a>
        <nav className="landing-links" aria-label={_t("m_f80fdca8")}>
          <a href="#ozellikler">{_t("m_0b289b97")}</a>
          <a href="#nasil-calisir">{_t("m_5941876c")}</a>
          <a href="#merak-edilenler">{_t("m_82f6d485")}</a>
        </nav>
        <nav className="landing-auth" aria-label={_t("m_15d4c2bd")}>
          <LanguagePicker />
          {session.google && (
            <a
              className="button primary landing-google-login"
              href={"/auth/google?returnUrl="+encodeURIComponent(location.pathname+location.search+location.hash)}
            >
              <GoogleIcon />{_t("m_f3c89726")}</a>
          )}
          {!session.google && (
            <span className="landing-login-pending">{_t("m_890edac3")}</span>
          )}
        </nav>
      </header>
      <main id="landing-main" tabIndex={-1}>
        {(authError || (session.googleEnabled && !session.google)) && (
          <div className="landing-notice">
            {authError && (
              <p className="error" role="alert">{_t("m_9a6f0b24")}</p>
            )}
            {session.googleEnabled && !session.google && (
              <p className="warning" role="status">{_t("m_9e667e00")}</p>
            )}
          </div>
        )}
        <section className="landing-hero" aria-labelledby="landing-heading">
          <div className="landing-hero-copy">
            <h1 id="landing-heading">{_t("m_64b316ae")}<br />
              <span>{_t("m_154fc9df")}</span>
            </h1>
            <p className="landing-lead">{_t("m_89d1210f")}</p>
            <div className="landing-hero-actions">
              <a className="button primary" href="#ozellikler">{_t("m_51038520")}<ArrowDown size={17} />
              </a>
              <a className="landing-text-link" href="#nasil-calisir">{_t("m_5941876c")}<ArrowUpRight size={17} />
              </a>
            </div>
            <div className="landing-trust">
              <span>
                <Check size={15} />{_t("m_49c029fe")}</span>
              <span>
                <LockKeyhole size={14} />{_t("m_07ca270b")}</span>
            </div>
          </div>
          <div className="landing-hero-visual">
            <span className="landing-hero-scan">
              <img
                className="landing-hero-image"
                src={heroLarge}
                srcSet={`${heroSmall} 480w, ${heroLarge} 960w`}
                sizes="(min-width: 1000px) 540px, (min-width: 600px) 600px, 90vw"
                width="960"
                height="960"
                alt={_t("m_144dd2c1")}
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
            <h2 id="features-heading">{_t("m_332510a8")}</h2>
            <p>{_t("m_947b218c")}</p>
          </div>
          <div className="landing-feature-grid">
            {features.map(({ icon: Icon, title, text }) => (
              <article className="landing-feature" key={title}>
                <Icon size={25} aria-hidden="true" />
                <h3>{_ui(title)}</h3>
                <p>{_ui(text)}</p>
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
          </div>
          <div className="landing-recognition-copy">
            <h2 id="recognition-heading">{_t("m_756266a2")}</h2>
            <p>{_t("m_997fb780")}</p>
            <ul>
              <li>
                <Check />{_t("m_161a3aae")}</li>
              <li>
                <Check />{_t("m_29f64aa4")}</li>
              <li>
                <Check />{_t("m_787efd51")}</li>
            </ul>
            {session.mock && (
              <p className="landing-demo-note">
                <CircleHelp size={16} />{_t("m_6cf568bb")}</p>
            )}
            <a href="#nasil-calisir" className="landing-text-link">{_t("m_6e1b8049")}<ArrowUpRight size={17} />
            </a>
          </div>
        </section>
        <section
          id="nasil-calisir"
          className="landing-how"
          aria-labelledby="how-heading"
        >
          <div className="landing-section-heading">
            <h2 id="how-heading">{_t("m_5941876c")}</h2>
          </div>
          <div className="landing-steps">
            {[
              {
                icon: Library,
                title: _t("m_5cacdbd4"),
                text: _t("m_5745da84"),
              },
              {
                icon: CheckCheck,
                title: _t("m_d19c8a0e"),
                text: _t("m_358c7dd4"),
              },
              {
                icon: Heart,
                title: _t("m_f4e9482c"),
                text: _t("m_8320a39b"),
              },
            ].map(({ icon: Icon, title, text }, i) => (
              <article key={title}>
                <div className="landing-step-number">
                  0{i + 1}
                  <Icon size={21} />
                </div>
                <h3>{_ui(title)}</h3>
                <p>{_ui(text)}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="landing-privacy">
          <ShieldCheck size={28} />
          <div>
            <h2>{_t("m_e71ffe3a")}</h2>
            <p>{_t("m_cdb01830")}</p>
          </div>
        </section>
        <section
          id="merak-edilenler"
          className="landing-faq"
          aria-labelledby="faq-heading"
        >
          <div>
            <h2 id="faq-heading">{_t("m_85f8e99e")}</h2>
          </div>
          <div className="landing-faq-list">
            {[
              {
                q: _t("m_1bbb3428"),
                a: _t("m_65fee3b4"),
              },
              {
                q: _t("m_5b999727"),
                a: _t("m_00a0be85"),
              },
              {
                q: _t("m_89b1c3f1"),
                a: _t("m_7790dc47"),
              },
            ].map(({ q, a }) => (
              <details key={q}>
                <summary>
                  {_ui(q)}
                  <ChevronRight size={18} />
                </summary>
                <p>{_ui(a)}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="landing-final">
          <h2>{_t("m_31cf48ba")}</h2>
          <a className="button primary" href="#giris">{_t("m_15d4c2bd")}<ArrowUpRight size={18} />
          </a>
          <div className="landing-final-line" />
        </section>
      </main>
      <footer className="landing-footer">
        <a className="brand" href="#" aria-label={_t("m_a8dd155e")}>
          <Logo alt="" />
        </a>
        <p>{_t("m_6ab25111")}</p>
        <div className="landing-footer-actions">
          <a href="/tr/">{_t("m_505e7df3")}</a>
          <a href="/en/" lang="en" hrefLang="en">{_t("m_1b9ae0bb")}</a>
          <a href="#pro">{_t("m_2fefe73a")}</a>
          <a href="#help">{_t("m_570d662f")}</a>
          <LegalLinks />
          <button
            className="icon-button"
            aria-label={_t("m_88dddd11")}
            onClick={() => setTheme(dark ? "light" : "dark")}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </footer>
      {notice && (
        <div className="toast" role="status">
          {notice}
          <button
            className="icon-button"
            onClick={dismissNotice}
            aria-label={_t("m_90ff9319")}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function GoogleIcon() {
  useHCTranslation(["common","landingpage"]);

  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.6 12.2c0-.7-.1-1.5-.2-2.2H12v4.1h5.4a4.6 4.6 0 0 1-2 3v2.6h3.4c2-1.9 2.8-4.4 2.8-7.5ZM12 22c2.7 0 5-.9 6.8-2.5l-3.4-2.6c-.9.6-2 1-3.4 1a6 6 0 0 1-5.7-4.1H2.8v2.7A10 10 0 0 0 12 22ZM6.3 13.8A6 6 0 0 1 6 12c0-.6.1-1.2.3-1.8V7.5H2.8A10 10 0 0 0 2 12c0 1.6.4 3.1.8 4.5l3.5-2.7ZM12 6.1c1.5 0 2.8.5 3.9 1.5l3-3A9.8 9.8 0 0 0 12 2a10 10 0 0 0-9.2 5.5l3.5 2.7A6 6 0 0 1 12 6.1Z"
      />
    </svg>
  );
}
