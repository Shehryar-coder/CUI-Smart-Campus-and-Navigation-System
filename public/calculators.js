import { $, page, data, options } from "./core.js";
// Tamam hisaab browser mein hota hai; HTML constraints khaali ya ghalat scores ko rokte hain.
const modes = [
  "GPA",
  "CGPA",
  "Target CGPA",
  "Internal marks",
  "Admission aggregate",
];
const number = (label, value, max = 100, min = 0, step = "any") =>
  `<label>${label}<input type="number" required min="${min}" max="${max}" step="${step}" value="${value}"></label>`;
export function calculators() {
  // Calculator tabs banayein aur click par mutaliqa calculator screen kholein.
  page.innerHTML = `<h1>Calculators</h1><div class="tabs">${modes.map((m, i) => `<button data-mode="${i}">${m}</button>`).join("")}</div><section class="panel calc"></section>`;
  for (const tab of page.querySelectorAll("[data-mode]"))
    tab.onclick = () => show(+tab.dataset.mode);
  show(0);
}
function show(mode) {
  // Chune gaye mode ke fields banayein, active tab mark karein aur natija live update karein.
  const box = $(".calc"),
    semester = mode === 1,
    target = mode === 2,
    internal = mode === 3;
  for (const tab of page.querySelectorAll("[data-mode]"))
    tab.setAttribute("aria-pressed", tab.dataset.mode == mode);
  box.innerHTML = `<h2>${modes[mode]} calculator</h2><div id="fields"></div><output aria-live="polite"></output>`;
  const fields = $("#fields"),
    out = $("output");
  // Course aur semester dono ka GPA credits ke mutabiq weighted formula se nikalein.
  if (mode < 2) {
    const unit = semester ? "semester" : "course";
    fields.innerHTML = `<p>Enter credits and ${semester ? "semester GPAs" : "grade points"} on a 4.0 scale.</p><div id="rows"></div><button class="outline">+ Add ${unit}</button>`;
    function add() {
      // Nayi course ya semester row banayein aur remove button ko hisaab dobara chalane se jorein.
      const row = document.createElement("div");
      row.className = "grade";
      row.innerHTML = `<label>${semester ? "Semester" : "Course"}<input placeholder="Optional name"></label>${number("Credits", 3, semester ? 40 : 12, 1, 1)}${number(semester ? "GPA" : "Points", 4, 4)}<button class="plain" aria-label="Remove ${unit}">×</button>`;
      $("#rows").append(row);
      $("button", row).onclick = () => {
        row.remove();
        update();
      };
      update();
    }
    $("#fields > button").onclick = add;
    add();
    add();
  } else if (target) {
    fields.innerHTML =
      number("Current CGPA", 3, 4) +
      number("Completed credits", 60, 500, 1, 1) +
      number("Target CGPA", 3.1, 4) +
      number("Upcoming credits", 15, 500, 1, 1);
  } else if (internal) {
    // Internal scores percentages hain; unke contributions ko 100 par dobara scale kiye baghair jorein.
    fields.innerHTML =
      "<p>Adjust sample weights to match your course outline.</p>" +
      ["Quizzes", "Assignments", "Midterm"]
        .map(
          (name, i) =>
            `<div class="row">${number(name + " (%)", 80)}${number("Weight (%)", [15, 10, 25][i])}</div>`,
        )
        .join("");
  } else {
    // Program ke coefficients administrator ke database records se hasil hote hain.
    fields.innerHTML =
      `<label>University and program<select>${options(data.programs, null, (v) => v.university + " · " + v.name)}</select></label><p>Sample weights · confirm with admissions.</p>` +
      ["Matric / O Level", "Intermediate / A Level", "Entry test"]
        .map((l) => number(l + " (%)", 80))
        .join("") +
      '<p id="weights"></p>';
  }
  fields.oninput = update;
  update();
  function update() {
    // Har input tabdeeli par values validate kar ke chune hue calculator ka taza natija nikalein.
    const inputs = [...fields.querySelectorAll("input[type=number]")];
    for (const b of fields.querySelectorAll(".grade button"))
      b.disabled = inputs.length <= 2;
    if (inputs.some((v) => !v.validity.valid)) {
      out.value = "Check the highlighted values.";
      return;
    }
    const values = inputs.map((v) => v.valueAsNumber);
    if (mode < 2) {
      let credits = 0,
        quality = 0;
      for (let i = 0; i < values.length; i += 2) {
        credits += values[i];
        quality += values[i] * values[i + 1];
      }
      out.value =
        modes[mode] +
        " " +
        (quality / credits).toFixed(2) +
        " · " +
        credits +
        " credits";
    } else if (target) {
      // Maujooda quality points ko target se minus karein aur target kam na rehne dene ke liye upar round karein.
      const [current, completed, goal, next] = values,
        required = (goal * (completed + next) - current * completed) / next;
      out.value =
        required > 4.00000001
          ? "Unreachable next semester · requires " +
            required.toFixed(3) +
            " GPA (maximum 4.00)"
          : "Required GPA · " +
            (Math.ceil(Math.max(0, required) * 100 - 1e-8) / 100).toFixed(2);
    } else {
      const program = data.programs.find(
        (p) => p.id === Number($("select", fields)?.value),
      );
      if (!internal && !program) {
        out.value = "No program available";
        return;
      }
      const weights = internal
        ? [values[1], values[3], values[5]]
        : [program.school, program.college, program.test];
      const total = weights.reduce((s, w) => s + w, 0);
      if (!internal)
        $("#weights").textContent =
          "Weights in order: " + weights.join("% · ") + "%";
      const score = weights.reduce(
        (sum, w, i) => sum + (w * values[internal ? i * 2 : i]) / 100,
        0,
      );
      out.value =
        total <= 0 || total > 100.00001
          ? "Weights must total more than 0 and at most 100."
          : internal
            ? "Internal marks · " +
              score.toFixed(2) +
              " / " +
              Number(total.toFixed(4))
            : "Aggregate · " + score.toFixed(2) + "%";
    }
  }
}
