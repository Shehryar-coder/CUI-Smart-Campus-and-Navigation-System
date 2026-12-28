import {
  $,
  page,
  data,
  options,
  by,
  esc,
  user,
  account,
  api,
  refresh,
  notify,
  dialog,
  modal,
} from "./core.js";
// Is fehrist ki tartib review ke aath scores se milti hai; aakhri score kul tajurbe ka hai.
const criteria = [
  "Teaching quality",
  "Course organization",
  "Assessment clarity",
  "Grading",
  "Attendance",
  "Punctuality",
  "Communication",
  "Overall experience",
];
const reviews = (id) =>
  data.reviews.filter((r) => by("offerings", r.offering)?.teacher === id);
const mean = (list, i = 7) =>
  list.length
    ? (list.reduce((s, r) => s + r.scores[i], 0) / list.length).toFixed(1)
    : "—";
const department = (t) => esc(by("departments", t.department).name);
const offering = (o) =>
  by("courses", o.course).name + " · " + by("semesters", o.semester).name;
// Teacher profile se directory par wapas aane par search aur department filter yaad rakhein.
let search = "",
  dept = "";
export function directory() {
  // Search aur department ke mutabiq teachers ki directory aur unke review averages dikhayein.
  page.innerHTML = `<h1>Teacher reviews</h1><div class="filters row"><input aria-label="Search teachers" placeholder="Search teachers" value="${esc(search)}"><select aria-label="Department"><option value="">All departments</option>${options(data.departments, dept)}</select></div><p id="count"></p><div class="cards"></div>`;
  $(".filters").oninput = filter;
  filter();
  function filter() {
    search = $(".filters input").value;
    dept = $(".filters select").value;
    const list = data.teachers.filter(
      (t) =>
        (!dept || t.department == dept) &&
        t.name.toLowerCase().includes(search.trim().toLowerCase()),
    );
    $("#count").textContent =
      list.length + " teachers · Sample course assignments";
    $(".cards").innerHTML = list
      .map((t) => {
        const rs = reviews(t.id);
        return `<a class="tool panel" href="#/teachers/${t.id}"><div class="row"><b class="avatar">${esc(
          t.name
            .split(/\s+/)
            .slice(0, 2)
            .map((x) => x[0])
            .join(""),
        )}</b>↗</div><h2>${esc(t.name)}</h2><p>${department(t)}</p><strong>★ ${mean(rs)} · ${rs.length} reviews</strong></a>`;
      })
      .join("");
  }
}
// Browser meter rating ka taqseem aur har score ki tadaad chart library ke baghair dikhata hai.
export function profile(id) {
  // Teacher profile, uske review scores aur anonymous comments tayyar karein.
  const t = by("teachers", id);
  if (!t) {
    directory();
    return;
  }
  const rs = reviews(id);
  page.innerHTML = `<a href="#/teachers">← All teachers</a><h1>${esc(t.name)}</h1><p>${department(t)} ${t.profile?.startsWith("https://ww2.comsats.edu.pk/") ? `· <a href="${esc(t.profile)}" target="_blank" rel="noopener">CUI profile ↗</a>` : ""}</p>
 <button id="write">Write a review</button>
 <div class="split"><section class="panel"><h2>${mean(rs)} / 5 · ${rs.length} reviews</h2>
 ${criteria.map((c, i) => `<p class="row">${c}<b>${mean(rs, i)}</b></p>`).join("")}
 <h3>Overall ratings</h3>${[5, 4, 3, 2, 1]
   .map((n) => {
     const count = rs.filter((r) => r.scores[7] === n).length;
     return `<div class="row">${n} ★ <meter aria-label="${n} stars" min="0" max="${rs.length || 1}" value="${count}"></meter> ${count}</div>`;
   })
   .join("")}</section><div>
 ${rs.map((r) => `<article class="panel"><b>Anonymous · ${r.scores[7]} ★</b><p>${esc(offering(by("offerings", r.offering)))}</p><div class="comment">${esc(r.comment)}</div></article>`).join("") || "<p>No reviews yet. Be the first to share your experience.</p>"}</div></div>`;
  $("#write").onclick = () =>
    user ? write(id) : account("login", () => write(id));
}
function write(id) {
  // Review form sirf student ko dikhayein aur us teacher ke offerings tak choices mahdood rakhein.
  if (user.role !== "student")
    return notify("Only student accounts can review.");
  const courses = data.offerings.filter((o) => o.teacher === id);
  if (!courses.length) return notify("No courses are listed for this teacher.");
  // Har criterion radio group hai; keyboard arrows aur star par click dono se rating chuni ja sakti hai.
  dialog(
    "Write a review",
    `<label>Course and semester · sample offerings<select required name="offering">${options(courses, null, offering)}</select></label>
 ${criteria.map((c, i) => `<div class="row rating" role="group" aria-label="${c}">${c}<div>${[1, 2, 3, 4, 5].map((n) => `<label><input type="radio" required name="score${i}" aria-label="${c} ${n}" value="${n}"><span>★</span></label>`).join("")}</div></div>`).join("")}
 <label>Anonymous review<textarea name="comment" minlength="10" maxlength="1200" required placeholder="At least 10 characters"></textarea></label>`,
    async (form) => {
      await api("reviews", {
        offering: +form.offering,
        comment: form.comment,
        scores: criteria.map((_, i) => +form["score" + i]),
      });
      await refresh();
      if (location.hash === "#/teachers/" + id) profile(id);
      notify("Review published anonymously.");
    },
    "Submit review",
  );
}
