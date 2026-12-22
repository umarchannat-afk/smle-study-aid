// Runs before the first paint: saved theme and language, and a hint when the browser is too old to load the app.
try {
  var s = JSON.parse(localStorage.getItem("sa:prefs") || "{}"), r = document.documentElement;
  r.dataset.theme = s.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  if (s.reduceMotion) r.dataset.motion = "reduce";
  r.lang = r.dataset.locale = s.interfaceLanguage === "ar" ? "ar" : "en";
  r.dir = r.lang === "ar" ? "rtl" : "ltr";
} catch (e) {
  document.documentElement.dataset.theme = "light";
}
setTimeout(function () {
  var p = document.getElementById("splash-text");
  if (p && p.textContent === "Med Nexus…") p.textContent = document.documentElement.lang === "ar" ? "ما زال التحميل جاريًا. إذا لم يفتح خلال دقيقة فحدّث متصفحك." : "Still loading. If it does not open within a minute, update your browser.";
}, 12000);
