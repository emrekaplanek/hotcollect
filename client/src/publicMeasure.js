import { consent, saveConsent } from "./consent.js";
import { trackPage } from "./analytics.js";
import { siteConfig, subscribeSite } from "./site.js";

const TEXT = {
  tr: [
    "Çerez tercihin",
    "Zorunlu çerezler siteyi çalıştırır. İzin verirsen hangi sayfaların okunduğunu Google Analytics ile sayarız.",
    "Kabul et",
    "Reddet",
  ],
  en: [
    "Your cookie choice",
    "Necessary cookies run the site. If you agree, we count which pages are read with Google Analytics.",
    "Accept",
    "Reject",
  ],
};
function ask(version) {
  if (document.querySelector(".consent")) return;
  const [title, text, yes, no] = TEXT[document.documentElement.lang] || TEXT.tr;
  const box = document.createElement("section");
  box.className = "consent";
  box.setAttribute("aria-label", title);
  const p = document.createElement("p");
  p.textContent = text;
  const actions = document.createElement("div");
  for (const [label, analytics] of [
    [yes, true],
    [no, false],
  ]) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", () => {
      // Advertising and preferences are asked about in the app; an answer here never switches them on.
      saveConsent(
        { analytics, advertising: false, preferences: false },
        version,
      );
      box.remove();
      // What a page may load is fixed when it is served.
      if (analytics) location.reload();
    });
    actions.append(button);
  }
  box.append(p, actions);
  document.body.append(box);
}
subscribeSite(() => {
  const { analytics, consentVersion } = siteConfig();
  if (!analytics) return;
  if (consent().version !== consentVersion) ask(consentVersion);
  else trackPage();
});
