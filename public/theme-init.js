// Applies the saved light/dark theme before the app renders, so there is no flash.
// External file because the CSP (script-src 'self') blocks inline scripts.
// Keep the key and logic in sync with src/lib/theme.tsx.
(function () {
  var pref = "system";
  try { pref = localStorage.getItem("kontomate-theme") || localStorage.getItem("finassist-theme") || "system"; } catch (e) { /* storage blocked */ }
  var dark = pref === "dark" || (pref !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", dark ? "#0f1115" : "#f5f5f2");
})();
