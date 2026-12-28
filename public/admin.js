import {
  $,
  page,
  data,
  api,
  refresh,
  esc,
  options,
  notify,
  dialog,
  by,
} from "./core.js";
// User URL khud khole tab bhi admin endpoints JWT aur account role server par check karte hain.
const tables = [
  "reviews",
  "users",
  "teachers",
  "departments",
  "courses",
  "semesters",
  "offerings",
  "locations",
  "edges",
  "programs",
];
const foreign = {
  student: "users",
  department: "departments",
  teacher: "teachers",
  course: "courses",
  semester: "semesters",
  start: "locations",
  end: "locations",
  offering: "offerings",
};
const numeric = ["credits", "school", "college", "test", "meters", "x", "y"];
const flags = ["bidirectional", "verifiedAccessible"];
const choices = { role: ["student", "admin"], status: ["published", "hidden"] };
export function admin() {
  page.innerHTML = `<h1>Administration</h1><div class="row filters"><select aria-label="Table">${tables.map((t) => `<option>${t}</option>`).join("")}</select><input type="search" placeholder="Filter records"><button>New record</button></div><p>Only enter verified accessibility information.</p><div id="records"></div>`;
  const select = $(".filters select"),
    search = $(".filters input"),
    records = $("#records"),
    add = $(".filters button");
  let fields, rows, table;
  // Chuni hui table reload karein aur navigation ke baad aane wale purane response ko nazarandaz karein.
  async function load() {
    const name = select.value;
    add.disabled = true;
    records.textContent = "Loading…";
    const result = await api("admin/" + name);
    if (select.value !== name || !records.isConnected) return;
    table = name;
    fields = result.fields;
    rows = result.rows;
    add.disabled = false;
    search.oninput = filter;
    filter();
  }
  function filter() {
    // Record values mein search lafz dhoond kar sirf milte julte cards render karein.
    const matches = rows.filter((r) =>
      JSON.stringify(r).toLowerCase().includes(search.value.toLowerCase()),
    );
    records.innerHTML =
      matches
        .map(
          (row) =>
            `<article class="panel"><b>#${row.id}</b> ${fields
              .filter((k) => k !== "password")
              .map((k) => `<span>${k}: ${esc(row[k])}</span>`)
              .join(
                " · ",
              )}<div><button class="plain" data-edit="${row.id}">Edit</button><button class="plain" data-delete="${row.id}">Delete</button></div></article>`,
        )
        .join("") || "No records found.";
  }
  async function save(action, row) {
    // Tabdeeli server ko bhejein, shared public data taza karein aur table dobara load karein.
    await api("admin/" + table, { action, row });
    await refresh();
    await load();
    notify("Saved.");
  }
  // Aik delegated click handler se mojooda aur naye records ke edit/delete buttons sambhalein.
  records.onclick = (e) => {
    const { edit, delete: remove } = e.target.dataset;
    if (edit) editor(rows.find((r) => r.id === +edit));
    if (remove && confirm("Delete record #" + remove + "?"))
      save("delete", { id: +remove });
  };
  // Server allowlist ke mutabiq fields banayein; foreign keys naamon ke select se chunein.
  async function editor(row = {}) {
    const lists = { ...data };
    if (table === "reviews") lists.users = (await api("admin/users")).rows;
    const inputs = fields
      .map((k) => {
        const v = row[k],
          list = lists[foreign[k]];
        let control;
        if (list)
          control = `<select required name="${k}">${options(list, v, (o) => o.id + " · " + (k === "offering" ? [by("teachers", o.teacher).name, by("courses", o.course).name, by("semesters", o.semester).name].join(" / ") : o.name || o.comment))}</select>`;
        else if (choices[k])
          control = `<select name="${k}">${choices[k].map((x) => `<option ${x === v ? "selected" : ""}>${x}</option>`).join("")}</select>`;
        else if (flags.includes(k))
          control = `<input type="checkbox" name="${k}" ${(v ?? k === "bidirectional") ? "checked" : ""}>`;
        else if (k === "comment")
          control = `<textarea name="comment" required>${esc(v)}</textarea>`;
        else if (numeric.includes(k))
          control = `<input type="number" step="any" required name="${k}" value="${esc(v)}">`;
        else
          control = `<input type="${k === "password" ? "password" : "text"}" name="${k}" value="${esc(v ?? (k === "scores" ? "5,5,5,5,5,5,5,5" : ""))}">`;
        return `<label>${k}${k === "scores" ? " (eight comma-separated ratings)" : k === "password" && row.id ? " (blank keeps current password)" : ""}${control}</label>`;
      })
      .join("");
    dialog(row.id ? "Edit #" + row.id : "New record", inputs, (form) => {
      // FormData strings deta hai; validation se pehle numbers, arrays aur checkbox ko asal types dein.
      const body = { ...row };
      for (const k of fields) {
        if (k === "password" && !form[k] && row.id) continue;
        body[k] = flags.includes(k)
          ? !!form[k]
          : numeric.includes(k) || foreign[k]
            ? Number(form[k])
            : k === "scores"
              ? form[k].split(",").map(Number)
              : form[k];
      }
      return save(row.id ? "update" : "create", body);
    });
  }
  select.onchange = () => {
    search.value = "";
    search.oninput = null;
    load();
  };
  add.onclick = () => editor();
  load();
}
