// Dijkstra positive faslon wale graph mein metres ke hisaab se sab se chhota raasta dhoondta hai.
module.exports = function route(nodes, edges, a, b, avoid) {
  // Har location ko ID se dhoondne ka index aur har node ke outgoing edges ki list banayein.
  const points = new Map(nodes.map((n) => [n.id, n])),
    adj = new Map(nodes.map((n) => [n.id, []]));
  if (!points.has(a) || !points.has(b) || a === b) return null;
  // Darkhwast par seedhiyon wale edges hata dein; ulta edge sirf do-tarfa raaste ka banta hai.
  for (const e of edges) {
    if (avoid && /step|stair/i.test(e.kind)) continue;
    adj.get(e.start).push(e);
    if (e.bidirectional)
      adj.get(e.end).push({ ...e, start: e.end, end: e.start });
  }
  // Ab tak ka kam tareen fasla aur har node tak pohanchane wala edge yaad rakhein.
  const dist = { [a]: 0 },
    prev = {},
    pending = new Set([a]);
  // Abhi process na hue nodes mein sab se qareebi chunein; positive faslay par uska behtareen kharcha final hota hai.
  while (pending.size) {
    let u;
    for (const id of pending) if (!u || dist[id] < dist[u]) u = id;
    if (u === b) break;
    pending.delete(u);
    // Har outgoing edge ka naya fasla jaanchein aur sirf chhota raasta mile to endpoint update karein.
    for (const e of adj.get(u)) {
      const d = dist[u] + e.meters;
      if (d < (dist[e.end] ?? Infinity)) {
        dist[e.end] = d;
        prev[e.end] = e;
        pending.add(e.end);
      }
    }
  }
  // Predecessor na milne ka matlab hai ke manzil tak koi connected raasta nahi.
  if (!prev[b]) return null;
  const path = [b],
    steps = [];
  // Manzil se peeche chalte hue har predecessor jor kar mukammal route tayyar karein.
  while (path[0] !== a) path.unshift(prev[path[0]].start);
  for (const id of path.slice(1)) {
    const e = prev[id],
      p = points.get(e.start),
      q = points.get(id);
    // Screen ka y ulta aur axes tabdeel karke zero ko north banayein, phir qareebi compass rukh chunein.
    const angle = Math.atan2(q.x - p.x, p.y - q.y);
    const direction = [
      "north",
      "northeast",
      "east",
      "southeast",
      "south",
      "southwest",
      "west",
      "northwest",
    ][(Math.round((angle * 4) / Math.PI) + 8) % 8];
    // Di hui hidayat generated label par tarjeeh leti hai; route ke aakhir ka andaaza bhi wazeh rahe.
    const label =
      e.instructions ||
      (e.kind === "approximate approach"
        ? "Approximate approach"
        : (e.kind === "steps" ? "Take steps " : "Walk ") + direction);
    // Musalsal segments ki hidayat aik jaisi ho to unka fasla mila dein.
    if (steps.at(-1)?.label === label) steps.at(-1).meters += e.meters;
    else steps.push({ label, meters: e.meters });
  }
  // Har minute 75 metre ki raftaar se waqt ka andaaza lagayein aur aglay poore minute tak round up karein.
  return {
    path,
    steps,
    meters: Math.round(dist[b]),
    minutes: Math.ceil(dist[b] / 75),
  };
};
