// The only script of the pages that the server writes. They work without it; it adds printing and, when measurement is
// switched on, the cookie question. React and Google are not loaded for anyone who does not need them.
for (const b of document.querySelectorAll("[data-print]")) {
  b.hidden = false;
  b.addEventListener("click", () => print());
}
fetch("/api/v1/config", { headers: { "X-HotCollect": "1" } })
  .then((r) => (r.ok ? r.json() : null))
  .then((config) => config?.analytics && import("./publicMeasure.js"))
  // Without the settings nothing is measured, and the page is complete as it is.
  .catch(() => {});
