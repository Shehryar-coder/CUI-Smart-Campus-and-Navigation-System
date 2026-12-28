import { $, page, data, api, esc, options } from "./core.js";
export function campusMap() {
  // Junctions route ke darmiyani nodes hain; students ko sirf naam wali jagah chunne dein.
  const points = data.locations
    .filter((n) => n.category !== "junction")
    .sort((a, b) => a.name.localeCompare(b.name));
  const index = new Map(data.locations.map((p) => [p.id, p]));
  const xy = (id) => [index.get(id).x, index.get(id).y];
  function select(id, title, initial) {
    // Location select banayein aur pehli martaba munasib default jagah select karein.
    return `<label>${title}<select required id="${id}"><option value="">Choose location</option>${options(points, points.find((n) => n.name === initial)?.id, (n) => n.name + (n.floor ? " · " + n.floor : ""))}</select><span></span></label>`;
  }
  page.innerHTML = `<h1>Campus map</h1><div class="split"><section class="panel"><form><fieldset>
 ${select("start", "A · Starting point", "Gate 1")}<button id="swap" class="plain" type="button">⇄ Swap points</button>
 ${select("end", "B · Destination", "Junaid Zaidi Library")}
 <label><input type="checkbox" id="avoid"> Avoid mapped stairs</label><p>Final approaches are estimates. Indoor routes and step-free access are unverified.</p><button>Find route →</button>
 </fieldset></form><div id="directions" aria-live="polite"></div></section>
 <section class="panel map"><svg viewBox="300 450 480 640" role="img" aria-label="Campus walking routes">
 ${data.build.map((p) => `<polygon points="${p.join(" ")}" fill="#33483c" stroke="#54695c"/>`).join("")}
 ${data.edges.map((e) => `<polyline points="${[xy(e.start), xy(e.end)].join(" ")}" stroke="${e.kind === "steps" ? "#dfac68" : "#6b8072"}" stroke-width="${e.kind === "service" ? 5 : 2}"/>`).join("")}
 ${points.map((n) => `<circle cx="${n.x}" cy="${n.y}" r="4" fill="#89de8a"><title>${esc(n.name)}</title></circle>`).join("")}
 ${points
   .filter((n) =>
     [
       "Gate 1",
       "Gate 3",
       "Academic Block III",
       "Junaid Zaidi Library",
       "Academic Block II",
       "COMSATS University Mosque",
       "Old Cafe COMSATS",
       "Student Service Center (Cafe)",
     ].includes(n.name),
   )
   .map(
     (n) =>
       `<text x="${n.x}" y="${n.y + 20}" text-anchor="middle" font-size="11" fill="white" stroke="#121b12" stroke-width="3" paint-order="stroke">${esc(n.name)}</text>`,
   )
   .join("")}
 <g id="path"></g><g id="pins"></g></svg><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors · ODbL</a> · North up</section></div>`;
  // Asal map ko barqarar rakhein; sirf selected markers aur calculate shuda path badlein.
  const a = $("#start"),
    b = $("#end"),
    form = $("form", page),
    steps = $("#directions"),
    line = $("#path");
  function reset() {
    // Purana route hata kar selected points, verified note aur alag A/B markers dobara dikhayein.
    steps.textContent = "";
    line.innerHTML = "";
    $("#pins").innerHTML = [a, b]
      .map((el, i) => {
        const point = index.get(+el.value);
        el.nextElementSibling.textContent = point?.verifiedAccess || "";
        return point
          ? `<g transform="translate(${xy(point.id)})"><circle r="13" fill="${i ? "#ffbd62" : "#54fa67"}"/><text text-anchor="middle" y="5" font-weight="800">${i ? "B" : "A"}</text></g>`
          : "";
      })
      .join("");
    b.setCustomValidity(
      a.value === b.value ? "Choose two different places." : "",
    );
  }
  form.onchange = reset;
  $("#swap").onclick = () => {
    [a.value, b.value] = [b.value, a.value];
    reset();
  };
  reset();
  // Server selected IDs par Dijkstra chalata hai; nakaami par seedhiyon wala route khud se na chunein.
  form.onsubmit = async (e) => {
    e.preventDefault();
    form.elements[0].disabled = true;
    try {
      const r = await api(
        "route?" +
          new URLSearchParams({
            a: a.value,
            b: b.value,
            avoid: $("#avoid").checked,
          }),
      );
      line.innerHTML = `<polyline points="${r.path.map(xy).join(" ")}" stroke="#52ff60" stroke-width="5" stroke-linejoin="round" fill="none"/>`;
      steps.innerHTML = `<h2>${r.meters} m · ≈ ${r.minutes} min</h2><ol>${r.steps.map((s) => `<li>${esc(s.label)} · ${Math.round(s.meters)} m</li>`).join("")}</ol>Arrive at ${esc(index.get(+b.value).name)}`;
    } catch (error) {
      steps.textContent = error.message;
    } finally {
      form.elements[0].disabled = false;
    }
  };
}
