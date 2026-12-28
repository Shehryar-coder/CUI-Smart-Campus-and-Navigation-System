// Native modules screens ko alag rakhte hain aur public data ka aik shared snapshot istemal karte hain.
import {
  $,
  user,
  account,
  page,
  modal,
  refresh,
  notify,
  data,
} from "./core.js";
import { calculators } from "./calculators.js";
import { directory, profile } from "./teachers.js";
import { campusMap } from "./map.js";
import { admin } from "./admin.js";

// Har card ka URL aur naam desktop aur mobile navigation dono mein istemal hota hai.
const tools = [
  [
    "calculators",
    "Calculators",
    "Plan your GPA, target grades, internal marks and admission aggregate.",
    "Open calculators",
    "M5 2h14v20H5z M8 6h8v3H8z M9 13h.1 M12 13h.1 M15 13h.1 M9 17h.1 M12 17h.1 M15 17h.1",
  ],
  [
    "teachers",
    "Teacher reviews",
    "Explore faculty profiles, read anonymous reviews and rate your teachers.",
    "Browse teachers",
    "M3 21v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2 M9.5 3a4 4 0 1 0 .01 0 M16 4q6 3 0 7 M18 14q4 1 4 7",
  ],
  [
    "map",
    "Campus map",
    "Choose two campus locations and follow step-by-step walking directions.",
    "Find a route",
    "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3z M9 2v17 M15 5v17",
  ],
];
function home() {
  // Library ki tasveer map kholti hai jahan library pehle se destination chuni hoti hai.
  page.innerHTML = `<section class="hero">
    <div class="intro">
      <small>COMSATS UNIVERSITY ISLAMABAD</small>
      <h1>CUI Smart Campus <span>and Navigation</span></h1>
      <p>Calculate your grades, explore teacher reviews and find your way around campus.</p>
      <a class="outline" href="#/calculators">Calculate GPA <span aria-hidden="true">→</span></a>
    </div>
    <a class="landmark" href="#/map" aria-label="Find Junaid Zaidi Library on the campus map">
      <img src="junaid-zaidi-library.jpg" alt="Junaid Zaidi Library at COMSATS University Islamabad" fetchpriority="high">
      <span class="caption">
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.7"/></svg>
        Junaid Zaidi Library <span aria-hidden="true">↗</span>
      </span>
    </a>
  </section>
 <section class="cards tools">${tools.map(([path, name, description, action, icon]) => `<a class="panel tool" href="#/${path}"><div class="row"><svg viewBox="0 0 24 24" width="36" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icon}"/></svg><span>↗</span></div><h2>${name}</h2><p>${description}</p><strong>${action} →</strong></a>`).join("")}</section>`;
}
// Login ya route badalne par navigation dobara banayein; admin data Express mein bhi mehfooz hai.
function navigation() {
  const links = [["", "Home"], ...tools];
  if (user?.role === "admin") links.push(["admin", "Admin"]);
  $("#nav").innerHTML = links
    .map(
      ([path, name]) =>
        `<a href="#/${path}" ${(location.hash.split("/")[1] || "") === path ? 'aria-current="page"' : ""}>${name}</a>`,
    )
    .join("");
  $("#account").textContent = user ? "Account" : "Log in";
}
function menu(open) {
  // Mobile menu ko khol band karke screen reader ki expanded state bhi update karein.
  $("#nav").classList.toggle("open", open);
  $("#menu").setAttribute("aria-expanded", String(open));
}
$("#menu").onclick = () => menu(!$("#nav").classList.contains("open"));
$("#nav").onclick = () => menu(false);
$("#account").onclick = () => {
  menu(false);
  account();
};
// Hash routes direct links aur browser Back button chalate hain; server rewrite darkar nahi hoti.
function render() {
  navigation();
  menu(false);
  modal.close();
  window.scrollTo(0, 0);
  if (!data) return;
  const [, path, id] = location.hash.split("/");
  document.body.classList.toggle("home", !path);
  if (path === "calculators") calculators();
  else if (path === "teachers") id ? profile(+id) : directory();
  else if (path === "map") campusMap();
  else if (path === "admin" && user?.role === "admin") admin();
  else home();
}
window.addEventListener("hashchange", render);
window.addEventListener("sessionchange", () => {
  navigation();
  if (!user && location.hash === "#/admin") location.hash = "#/";
});
// Async request ka unhandled error notice box mein dikhayein.
window.addEventListener("unhandledrejection", (event) =>
  notify(event.reason.message),
);
// Pehle catalog load karein; nakaami par server check aur reload ka rasta dikhayein.
refresh()
  .then(render)
  .catch(() => {
    page.innerHTML =
      "<p>Campus data unavailable. Check the server and reload.</p><button>Retry</button>";
    $("button", page).onclick = () => location.reload();
  });
