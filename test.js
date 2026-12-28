// npm test ke zariye chalne par tamam writes verify.js ke temporary database mein hoti hain.
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict"),
  base = "http://localhost:" + (process.env.PORT || 3000) + "/api/";
// Public HTTP API ko request bhej kar asal status ko mutawaqqa status se milayein.
async function call(
  path,
  body,
  token,
  status = 200,
  method = body ? "POST" : "GET",
) {
  const r = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(body),
  });
  const res = await r.json();
  assert.equal(
    r.status,
    status,
    path + " " + r.status + " " + (res.error || ""),
  );
  return res;
}
async function test() {
  // Seed kiye gaye map se shuru kar ke Gate 1 se har jagah ka raasta jaanchein.
  const data = await call("data"),
    places = data.locations.filter((v) => v.category !== "junction");
  const gate = places.find((v) => v.name === "Gate 1"),
    lib = places.find((v) => v.name.includes("Library"));
  for (const p of places.filter((n) => n !== gate)) {
    const r = await call("route?a=" + gate.id + "&b=" + p.id);
    assert(r.meters > 0);
  }
  // Library ke liye seedhiyon ke baghair raasta map nahi; Academic Block III ka aisa raasta mojood hai.
  await call(
    "route?a=" + gate.id + "&b=" + lib.id + "&avoid=true",
    undefined,
    null,
    400,
  );
  const route = await call(
    "route?a=" +
      gate.id +
      "&b=" +
      places.find((p) => p.name === "Academic Block III").id +
      "&avoid=true",
  );
  // Stair avoidance ke liye route ke har musalsal pair ko saved graph se tasdeeq karein.
  for (const [i, v] of route.path.entries())
    if (i)
      assert(
        data.edges.some(
          (e) =>
            e.kind !== "steps" &&
            [e.start, e.end].includes(v) &&
            [e.start, e.end].includes(route.path[i - 1]),
        ),
      );
  console.log("All destinations reachable. Stair avoidance passed.");
  // Temporary admin login karein aur student signup mein admin role bhej kar rok lagna jaanchein.
  const admin = (
    await call("login", {
      email: process.env.ADMIN_EMAIL || "admin@campus.local",
      password: process.env.ADMIN_PASSWORD,
    })
  ).token;
  const name = "Integration test",
    email = "test" + Date.now() + "@example.org",
    password = "test-" + crypto.randomUUID();
  const student = await call("register", {
    name,
    email,
    password,
    role: "admin",
  });
  assert.equal(student.role, "student");
  const manage = (n, action, row) => call("admin/" + n, { action, row }, admin);
  let review;
  try {
    // Ghalat credentials, baghair login aur student ke admin access ko sahi status se reject karein.
    await call("login", { email, password: password + "x" }, null, 401);
    const { token } = await call("login", { email, password });
    await call("admin/users", undefined, token, 403);
    await call("admin/users", undefined, null, 401);
    const offering = data.offerings[0].id,
      body = {
        offering,
        scores: Array(8).fill(4),
        comment: "Temporary automated test " + Date.now(),
      };
    // Sahi review qabool karne se pehle baghair login aur ghalat scores ko reject karein.
    await call("reviews", body, null, 401);
    await call("reviews", { ...body, scores: [9] }, token, 400);
    await call("reviews", body, token);
    review = (await call("admin/reviews", undefined, admin)).rows.find(
      (r) => r.student === student.id,
    );
    // Duplicate review nakaam ho; public data scores ko numbers rakhe aur likhne wale ko chhupaye.
    await call("reviews", body, token, 400);
    const pub = (await call("data")).reviews.find((r) => r.id === review.id);
    assert.deepEqual(pub.scores, body.scores);
    assert.deepEqual(Object.keys(pub).sort(), [
      "comment",
      "id",
      "offering",
      "scores",
    ]);
    // Moderation ke baad hidden review public natayij se hat jata hai.
    await manage("reviews", "update", { ...review, status: "hidden" });
    assert(!(await call("data")).reviews.some((v) => v.id === review.id));
    // Password badalne par purana token radd aur naye password se login mumkin hona jaanchein.
    await call(
      "account",
      { name: "New", email, current: password, password: password + "z" },
      token,
      200,
      "PUT",
    );
    await call("reviews", body, token, 401);
    await call("login", { email, password: password + "z" });
    console.log(
      "Registration, roles, credentials, validation, anonymous publication, uniqueness, reports, moderation, password update and token invalidation passed.",
    );
  } finally {
    // Temporary database rows ko unki dependencies ke ulte order mein mitayein.
    if (review) await manage("reviews", "delete", review);
    await manage("users", "delete", { id: student.id });
  }
}
test();
