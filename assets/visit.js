// Signale une visite au Worker « visites » (qui prévient sur Discord).
// Pas de cookie, pas d'identifiant : une seule visite par session d'onglet,
// plus un signal à part quand on arrive depuis un lien du CV (?from=cv / ?from=cv-en).
(function () {
  var ENDPOINT = "https://visites.martinlacroix151.workers.dev/";

  if (!/^https:$/.test(location.protocol) || navigator.webdriver) return; // ni en local, ni pour les robots pilotés
  if (!navigator.sendBeacon) return;

  var from = new URLSearchParams(location.search).get("from");
  var kind = from === "cv" || from === "cv-en" ? "cv:" + from : "visit";
  var key = "visit-sent:" + kind;

  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, "1");
  } catch (e) { /* stockage indisponible : on envoie quand même */ }

  var body = JSON.stringify({
    page: location.pathname + location.hash,
    from: kind === "visit" ? "" : from,
    ref: document.referrer
  });
  navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain" }));
})();
