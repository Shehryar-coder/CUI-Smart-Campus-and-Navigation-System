// Yeh CUIsmartCampus ka HTTP entry point hai; db load karne se local settings bhi tayyar hoti hain.
const { db, tables: T, init } = require("./db"),
    express = require("express"),
    path = require("path"),
    app = express(),
    jwt = require("jsonwebtoken"),
    bcrypt = require("bcrypt"), { z } = require("zod"),
    route = require("./route");
// Secret key na ho ya bohat chhoti ho to login token sign na karein.
const key = process.env.SECRET;
if (!key || key.length < 32) throw Error("Set SECRET");
// Helmet browser ki hifazat barhata hai; doosre origin ki request sirf configured origin se qabool hoti hai.
app.use(
    require("helmet")(),
    require("cors")({ origin: process.env.ORIGIN || false }),
    express.json({ limit: "16kb" }),
);
// Har client IP ko har endpoint par das minute mein muqarrar requests ki ijazat milti hai.
const limit = (limit) =>
    require("express-rate-limit").rateLimit({
        windowMs: 600000,
        limit,
        message: { error: "Please try again later." },
    });
// Browser ko sirf wohi error paigham bhejein jinhein public dikhana manzoor hai.
const fail = (message, status = 400) => {
    throw Object.assign(Error(message), { publicStatus: status });
};
// Email ko lowercase karein aur password ko bcrypt ki 72-byte had ke andar rakhein.
const str = z.string().trim().min(1).max(240),
    id = z.number().int().positive(),
    email = str.email().toLowerCase(),
    password = z
    .string()
    .min(8)
    .refine((p) => Buffer.byteLength(p) <= 72);
const account = z.object({ email, password, name: str.max(70) });
// Har resource ke likhne layak columns allowlist karein; Zod ghair-maaruf fields hata deta hai.
const schemas = {
    departments: { name: str },
    teachers: {
        name: str,
        department: id,
        profile: z.union([
            z.literal(""),
            str.regex(/^https:\/\/ww2\.comsats\.edu\.pk\//),
        ]),
    },
    courses: { name: str, department: id, credits: id.max(12) },
    semesters: { name: str },
    offerings: { teacher: id, course: id, semester: id },
    reviews: {
        student: id,
        offering: id,
        scores: z.array(id.max(5)).length(8),
        comment: z.string().trim().max(1200).min(10),
        status: z.enum(["published", "hidden"]),
    },
    programs: {
        name: str,
        university: str,
        school: z.number().nonnegative(),
        college: z.number().nonnegative(),
        test: z.number().nonnegative(),
    },
    locations: {
        name: str,
        category: str,
        x: z.number(),
        y: z.number(),
        floor: z.string().max(50),
        verifiedAccess: z.string().max(200),
    },
    edges: {
        start: id,
        end: id,
        meters: z.number().positive(),
        kind: str,
        bidirectional: z.boolean(),
        verifiedAccessible: z.boolean(),
        instructions: z.string().max(240),
    },
    users: { name: str, email, password, role: z.enum(["admin", "student"]) },
};
// Mehfooz account fields bhejein aur token mein sirf account ID aur session version sign karein.
function session(r, u) {
    const { id, name, email, role, version } = u;
    r.json({
        id,
        name,
        email,
        role,
        token: jwt.sign({ id, version }, key, { expiresIn: "8h" }),
    });
}
// Token ki signature aur muddat jaanchein, phir taza user parh kar role ki tabdeeli foran lagu karein.
async function auth(q, r, next) {
    let payload;
    try {
        payload = jwt.verify(q.headers.authorization ? .split(" ")[1], key);
    } catch {
        fail("Sign in to continue.", 401);
    }
    q.user = await T.users.findByPk(payload.id);
    if (!q.user || q.user.version !== payload.version)
        fail("Session expired.", 401);
    next();
}
// Registration hamesha student banati hai; signup form se bheja gaya role qabool na karein.
app.post("/api/register", limit(10), async(q, r) => {
    const u = account.parse(q.body);
    session(
        r,
        await T.users.create({
            ...u,
            role: "student",
            version: 0,
            password: await bcrypt.hash(u.password, 12),
        }),
    );
});
// Email na milne aur password ghalat hone dono surat mein aik hi error dein.
app.post("/api/login", limit(20), async(q, r) => {
    const d = account.omit({ name: true }).parse(q.body),
        u = await T.users.findOne({ where: { email: d.email } });
    if (!u || !(await bcrypt.compare(d.password, u.password)))
        fail("Incorrect email or password.", 401);
    session(r, u);
});
// Account update ke liye mojooda password lein aur version barha kar purane tokens radd karein.
app.put("/api/account", limit(15), auth, async(q, r) => {
    const u = q.user,
        d = account.partial({ password: true }).parse(q.body);
    if (!(await bcrypt.compare(password.parse(q.body.current), u.password)))
        fail("Check current password.");
    if (d.password) d.password = await bcrypt.hash(d.password, 12);
    await u.update({...d, version: u.version + 1 });
    session(r, u);
});
// Model records ko plain data banayein taa-ke SQLite arrays aur boolean apni types rakhein.
const all = (name, opts = {}) =>
    T[name].findAll(opts).then((rows) => rows.map((row) => row.toJSON()));
// Public catalog se accounts chhupayein; reviews mein sirf published aur anonymous fields bhejein.
app.get("/api/data", async(q, r) => {
    const data = {};
    await Promise.all(
        [
            "departments",
            "teachers",
            "courses",
            "semesters",
            "offerings",
            "locations",
            "edges",
            "programs",
            "reviews",
        ].map(
            async(n) =>
            (data[n] = await all(
                n,
                n === "reviews" ?
                {
                    where: { status: "published" },
                    attributes: ["id", "offering", "scores", "comment"],
                    order: [
                        ["id", "DESC"]
                    ],
                } :
                {},
            )),
        ),
    );
    // Buildings ke naqshay static hain; tabdeel hone wale route nodes aur edges SQLite se aate hain.
    r.json({...data, build: require("./seed.json").build });
});
// Review ko login shuda student se jorein; unique index aik hi offering par duplicate rokta hai.
app.post("/api/reviews", limit(25), auth, async(q, r) => {
    if (q.user.role !== "student") fail("Student account required.", 403);
    const d = z
        .object(schemas.reviews)
        .parse({...q.body, student: q.user.id, status: "published" });
    await T.reviews.create(d);
    r.json(true);
});
// Dono location IDs jaanch kar taza graph istemal karein, jis mein admin ki tabdeeliyan bhi shamil hain.
app.get("/api/route", async(q, r) => {
    const result = route(
        await all("locations"),
        await all("edges"),
        id.parse(+q.query.a),
        id.parse(+q.query.b),
        q.query.avoid === "true",
    );
    if (!result)
        fail(
            "No route found. Choose different points or check the stairs setting.",
        );
    r.json(result);
});
// Is prefix ke har route par login aur administrator role dono check hote hain.
app.use("/api/admin", limit(200), auth, (q, r, next) =>
    q.user.role === "admin" ? next() : fail("Administrator required.", 403),
);
// Form ke editable fields bhejein magar saved password aur version wapas na dein.
app.get("/api/admin/:name", async(q, r) => {
    const n = q.params.name;
    if (!Object.hasOwn(schemas, n)) fail("Unknown table");
    r.json({
        fields: Object.keys(schemas[n]),
        rows: await all(
            n,
            n === "users" ? { attributes: { exclude: ["password", "version"] } } : {},
        ),
    });
});
// Darkhwast ki resource ko sirf pehle se maloom schemas ke khilaf qabool karein.
app.post("/api/admin/:name", async(q, r) => {
    const n = q.params.name,
        { action, row } = q.body;
    // Aik transaction mein kaam karein taa-ke validation ya constraint error par sari tabdeeli wapas ho.
    if (!Object.hasOwn(schemas, n)) fail("Unknown table");
    await db.transaction(async(transaction) => {
        const opts = { transaction },
            model = T[n];
        const current =
            action === "create" ?
            null :
            await model.findByPk(id.parse(row.id), { transaction, lock: true });
        if (action !== "create" && !current) fail("Record missing");
        // Mojooda admin ko ghalti se delete ya apna role kam karne se rokein.
        if (
            n === "users" &&
            current ? .id === q.user.id &&
            (action === "delete" || row.role !== "admin")
        )
            fail("Keep your administrator access.");
        if (action === "delete") {
            // User delete se pehle uske reviews mitayein taa-ke purane SQLite schemas mein foreign key na toote.
            if (n === "users")
                await T.reviews.destroy({ where: { student: current.id }, ...opts });
            return current.destroy(opts);
        }
        let schema = z.object(schemas[n]);
        // Doosre fields update karte waqt purana password hash waisa hi rakhein.
        if (n === "users" && current) schema = schema.partial({ password: true });
        const d = schema.parse(row);
        if (n === "users") {
            // Naya password diya ho to uska hash save karein aur admin update par purane tokens radd karein.
            if (d.password) d.password = await bcrypt.hash(d.password, 12);
            d.version = current ? current.version + 1 : 0;
        }
        if (
            // Ghalat admission weights aur aik hi location se shuru-khatam hone wale walkway ko reject karein.
            n === "programs" &&
            Math.abs(d.school + d.college + d.test - 100) > 0.00001
        )
            fail("Weights must total 100.");
        if (n === "edges" && d.start === d.end) fail("Choose different locations.");
        if (current) await current.update(d, opts);
        else await model.create(d, opts);
    });
    r.json(true);
});
// Browser files serve karein, jabke private database aur environment settings alag rehte hain.
const publicDir = path.join(__dirname, "public");
app.use(express.static(publicDir));
app.get("/", (q, r) => {
    r.sendFile(path.join(publicDir, "index.html"));
});
// Constraint aur ghalat input errors ko user ke liye paigham banayein, SQL ki tafseel zahir na karein.
app.use((e, q, r, next) => {
    const duplicate = e.name === "SequelizeUniqueConstraintError";
    if (!duplicate && !e.publicStatus && !e.issues) console.error(e.message);
    r.status(e.publicStatus || 400).json({
        error: e.publicStatus ?
            e.message :
            duplicate ?
            "Already exists. Only one review per course, teacher and semester is allowed." :
            e.issues ?
            e.issues[0].path.join(".") + " — " + e.issues[0].message :
            "Check your values and linked records.",
    });
});
const ready = init();
if (!process.env.VERCEL) {
    ready.then(() => {
        const server = app.listen(
            // Schema aur seed transaction tayyar hone ke baad server sunna shuru kare; tests random port lete hain.
            Number(process.env.PORT ? ? 3000),
            "127.0.0.1",
            () => {
                const port = server.address().port;
                console.log("CUIsmartCampus ready at http://localhost:" + port);
                process.send ? .({ port });
            },
        );
    });
}
module.exports = app;