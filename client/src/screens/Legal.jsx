import { t as _t, ui as _ui, getCulture } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useState } from "react";
import { useSite } from "../site";
import { CookieChoices } from "../CookieConsent";

// The texts describe what the application really does (docs/PRIVACY.md). Who runs it, where and how to reach them
// comes from the admin panel; whatever is still missing is shown as missing, never invented.
const P = ({ children }) => <p>{children}</p>;
const List = ({ items }) => (
  <ul>
    {items.map((x, i) => (
      <li key={i}>{x}</li>
    ))}
  </ul>
);

function owner(site) {
  const blank = (name) => _t("m_e5eeb1ec", {p0: name});
  return {
    brand: site.brand || "HotCollect",
    company: site.company || blank(_t("m_7bf2213d")),
    // Optional: a private person need not publish a home address here.
    address: site.address,
    email: site.email || blank(_t("m_4fea323d")),
    domain: site.domain || location.hostname,
  };
}
const Contact = ({ o }) => (
  <section>
    <h2>{_t("m_24b530a6")}</h2>
    <P>
      {o.company}
      <br />
      {o.address && <>{o.address}<br /></>}
      {o.email}
    </P>
  </section>
);

function Privacy({ o }) {
  useHCTranslation(["common","legal"]);

  return (
    <>
      <section>
        <h2>{_t("m_20ada417")}</h2>
        <P>{_t("m_88e05a79", {p0: o.brand, p1: o.domain, p2: " ", p3: o.company})}</P>
      </section>
      <section>
        <h2>{_t("m_23bf49dd")}</h2>
        <List
          items={[
            _t("m_25e7abd0"),
            _t("privacy.profile"),
            _t("m_7c9c829b"),
            _t("m_e7a24f1d"),
            _t("privacy.content"),
            _t("m_ad7fe2b1"),
            _t("m_7d1e7820"),
            _t("m_b37c8e8e"),
            _t("m_929a9037"),
            _t("m_229dfb84"),
          ]}
        />
      </section>
      <section>
        <h2>{_t("m_c28d02b7")}</h2>
        <P>{_t("m_fec728ed")}</P>
        <P>{_t("privacy.cardText")}</P>
        <P>{_t("m_ba016787")}</P>
      </section>
      <section>
        <h2>{_t("m_705ba635")}</h2>
        <List
          items={[
            _t("m_abbedd90"),
            _t("m_f72474ef"),
            _t("privacy.hosting"),
            _t("privacy.avatar"),
            _t("m_9a5c0a08"),
            _t("m_e877c195"),
            _t("m_817e3a16"),
            _t("m_aa8037db"),
          ]}
        />
        <P>{_t("m_f0c5e6e7")}</P>
      </section>
      <section>
        <h2>{_t("m_bd1f65ba")}</h2>
        <P>{_t("m_8b943ca5")}</P>
        <P>{_t("m_aaa21bca")}</P>
      </section>
    </>
  );
}

// Google shows its revocation dialog only after the consent API is ready.
function GooglePrivacyChoices() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (location.hostname !== "hotcollect.app") return;
    let mounted = true;
    const fc = (window.googlefc ||= {});
    (fc.callbackQueue ||= []).push({
      CONSENT_API_READY: () => { if (mounted) setReady(true); },
    });
    return () => { mounted = false; };
  }, []);
  if (!ready) return null;
  return <button type="button" onClick={() => window.googlefc?.showRevocationMessage?.()}>
    {_t("m_a313eebe")}
  </button>;
}

function Cookies() {
  useHCTranslation(["common","legal"]);

  return (
    <>
      <section>
        <h2>{_t("m_6d311954")}</h2>
        <P>{_t("m_a08615b1")}</P>
        <List
          items={[
            _t("m_ffb9322b"),
            _t("m_d3224b31"),
            _t("m_d2c82ade"),
            _t("m_f4e6fd20"),
          ]}
        />
      </section>
      <section>
        <h2>{_t("m_f9c49b72")}</h2>
        <P>{_t("m_7612b577")}</P>
      </section>
      <section>
        <h2>{_t("m_8e378c7d")}</h2>
        <P>{_t("m_19453f14")}</P>
      </section>
      <section>
        <h2>{_t("m_ccd30948")}</h2>
        <P>{_t("m_a038077e")}</P>
      </section>
      <GooglePrivacyChoices />
      <a className="button" href="/#cookie-preferences">{_t("m_a313eebe")}</a>
    </>
  );
}

function Terms({ o }) {
  useHCTranslation(["common","legal"]);

  return (
    <>
      <section>
        <h2>{_t("m_800fe3e6")}</h2>
        <P>{_t("m_3ad2a9ae", {p0: o.brand})}</P>
      </section>
      <section>
        <h2>{_t("m_72608578")}</h2>
        <List
          items={[
            _t("m_45112e75"),
            _t("m_6b77ed5b"),
            _t("m_8204394e"),
          ]}
        />
      </section>
      <section>
        <h2>{_t("rules.title")}</h2>
        <List
          items={[
            _t("rules.respect"),
            _t("rules.unsafe"),
            _t("rules.privacy"),
            _t("rules.spam"),
            _t("rules.report"),
          ]}
        />
      </section>
      <section>
        <h2>{_t("m_cc9b8bbc")}</h2>
        <P>{_t("m_11c69547")}</P>
      </section>
      <section>
        <h2>{_t("m_a4359702")}</h2>
        <P>{_t("m_5971d299")}{" "}
          <a href="/#pro">{_t("m_c022c19d")}</a>{" "}{_t("m_36206abd")}</P>
      </section>
    </>
  );
}

function Kvkk({ o }) {
  useHCTranslation(["common","legal"]);

  return (
    <>
      <section>
        <h2>{_t("m_b8fc7d70")}</h2>
        <P>{_t("m_55901b02", {p0: o.company})}</P>
      </section>
      <section>
        <h2>{_t("m_a71680cc")}</h2>
        <List
          items={[
            _t("m_c5340e42"),
            _t("m_79aa7a8e"),
            _t("m_83859a2d"),
            _t("m_4f1b8687"),
            _t("m_c4ec8c61"),
            _t("m_ebfb4fa1"),
          ]}
        />
      </section>
      <section>
        <h2>{_t("m_8ad95844")}</h2>
        <P>{_t("m_f306dd9b")}</P>
      </section>
      <section>
        <h2>{_t("m_6d49f0ce")}</h2>
        <P>{_t("m_1bd31662")}{" "}
          <a href="/#privacy">{_t("m_85d17fc4")}</a>{_t("m_24c595b8")}</P>
      </section>
      <section>
        <h2>{_t("m_be23bfad")}</h2>
        <P>{_t("m_3311f5b2", {p0: o.email})}</P>
      </section>
    </>
  );
}

const PAGES = {
  privacy: ["Gizlilik politikası", Privacy],
  cookies: ["Çerez politikası", Cookies],
  terms: ["Kullanım koşulları", Terms],
  kvkk: ["KVKK aydınlatma metni", Kvkk],
  "cookie-preferences": ["Çerez tercihleri", null],
};
export const LEGAL = Object.keys(PAGES);

export function LegalLinks() {
  useHCTranslation(["common","legal"]);

  return LEGAL.map((id) => (
    <a key={id} href={`/${getCulture()==="tr-TR"?"tr":"en"}/app#${id}`}>
      {_ui(PAGES[id][0])}
    </a>
  ));
}

export default function Legal({ page, notify }) {
  useHCTranslation(["common","legal"]);

  const { site } = useSite();
  const [title, Text] = PAGES[page];
  const o = owner(site);
  return (
    <article className="legal">
      <div className="page-heading">
        <h1>{_ui(title)}</h1>
      </div>
      {Text ? (
        <>
          <Text o={o} />
          {page !== "cookies" && <Contact o={o} />}
        </>
      ) : (
        <section className="panel">
          <p>{_t("m_56670d78")}{" "}<a href="/#cookies">{_t("m_d2d6e17c")}</a>.
          </p>
          <CookieChoices
            saved={() => notify(_t("m_2fa36939"))}
          />
        </section>
      )}
    </article>
  );
}
