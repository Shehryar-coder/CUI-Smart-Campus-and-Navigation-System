// Database aur credentials ke paths project se liye jate hain taa-ke yeh public folder mein na hon.
const fs = require("node:fs");
const path = require("node:path");
const envFile = path.join(__dirname, ".env");
const randomKey = () => require("node:crypto").randomBytes(32).toString("hex");
// Sirf nayi installation par secret file banti hai; tests apne aarzi secrets khud dete hain.
if (!fs.existsSync(envFile) && !process.env.SMARTCAMPUS_TEST && !process.env.VERCEL) {
    fs.writeFileSync(
        envFile,
        "SECRET=" + randomKey() + "\nADMIN_PASSWORD=" + randomKey() + "\n", { mode: 0o600, flag: "wx" },
    );
    console.log(
        "Initial admin login: admin@campus.local (see ADMIN_PASSWORD in .env)",
    );
}
require("dotenv").config({ path: envFile, quiet: true });
// Sequelize SQLite tables sambhalta hai aur bcrypt pehle admin ka password hash karta hai.
const { Sequelize, DataTypes: D } = require("sequelize"),
    seed = require("./seed.json"),
    bcrypt = require("bcrypt");
const env = process.env;
// Purana SQLite file name barqarar hai taa-ke backup database dobara istemal ho sake.
const storage =
    env.SQLITE_PATH ||
    (process.env.VERCEL ?
        path.join("/tmp", "smartcampus.db") :
        path.join(__dirname, "database", "smartcampus.db"));
fs.mkdirSync(path.dirname(storage), { recursive: true });
// Foreign keys lazmi rakhein aur transaction shuru hote hi write lock hasil karein.
const db = new Sequelize({
    dialect: "sqlite",
    dialectModule: require("sqlite3"),
    storage,
    // ...baqi jo code pehle se likha hai usay waisa hi rehne dein
});
const tables = {};
// Har table ke lazmi columns banayein aur zarurat par milay huay columns ko unique rakhein.
function table(name, fields, unique = []) {
    const attributes = {};
    for (const [key, t] of Object.entries(fields))
        attributes[key] = { type: t, allowNull: false };
    tables[name] = db.define(name, attributes, {
        timestamps: false,
        freezeTableName: true,
        indexes: unique.length ? [{ unique: true, fields: unique }] : [],
    });
}
const S = D.STRING,
    I = D.INTEGER,
    F = D.DOUBLE,
    B = D.BOOLEAN;
// Version barhane se purane login tokens radd ho jate hain; tokens database mein save nahi hote.
table(
    "users", {
        name: S,
        email: S,
        password: S,
        role: D.ENUM("student", "admin"),
        version: I,
    }, ["email"],
);
// Departments teachers aur courses ke academic records ko aapas mein jorte hain.
table("departments", { name: S }, ["name"]);
table("teachers", { name: S, department: I, profile: S });
table("courses", { name: S, department: I, credits: I });
table("semesters", { name: S }, ["name"]);
// Offering ek teacher, course aur semester ke khaas combination ko pehchanta hai.
table("offerings", { teacher: I, course: I, semester: I }, [
    "teacher",
    "course",
    "semester",
]);
// Har student ek offering par aik review de sakta hai; scores teachers.js ke aath criteria ke mutabiq hain.
table(
    "reviews", {
        student: I,
        offering: I,
        scores: D.JSON,
        comment: D.STRING(1200),
        status: D.ENUM("published", "hidden"),
    }, ["student", "offering"],
);
// Program ke weights percentages hain; API check karti hai ke teeno ka majmua 100 ho.
table("programs", { university: S, name: S, school: F, college: F, test: F }, [
    "university",
    "name",
]);
// Map coordinates metres mein hain aur y ki barhti hui value janub ki taraf jati hai.
table("locations", {
    name: S,
    category: S,
    x: F,
    y: F,
    floor: S,
    verifiedAccess: S,
});
// Edges mein fasla, rukh, raaste ki qisam aur tasdeeq shuda maloomat rakhi jati hai.
table("edges", {
    start: I,
    end: I,
    meters: F,
    kind: S,
    bidirectional: B,
    verifiedAccessible: B,
    instructions: S,
});
// Har foreign key ko parent table se jorein.
for (const [key, target] of Object.entries({
        department: "departments",
        teacher: "teachers",
        course: "courses",
        semester: "semesters",
        student: "users",
        offering: "offerings",
        start: "locations",
        end: "locations",
    }))
    for (const model of Object.values(tables))
        if (model.rawAttributes[key])
            model.belongsTo(tables[target], {
                foreignKey: key,
                as: key + "Record",
                onDelete: "RESTRICT",
            });
        // WAL likhai ke dauran parhne deta hai; sync missing tables banata hai aur purana data nahi mitata.
async function init() {
    await db.query("PRAGMA journal_mode=WAL");
    await db.sync();
    // Purane installs se review reports ka table bhi hata dein.
    await db.query('DROP TABLE IF EXISTS "flags"');
    const insert = (name, rows, transaction) =>
        tables[name].bulkCreate(rows, { transaction });
    // Khali catalog ko aik transaction mein bharein; mojooda installation ki tabdeeliyan mehfooz rahengi.
    if (!(await tables.departments.count()))
        await db.transaction(async(t) => {
            // Department ki tartib faculty seed mein diye gaye numeric references se milti hai.
            await insert(
                "departments", ["Computer Science", "Mathematics", "Electrical Engineering"].map(
                    (name) => ({ name }),
                ),
                t,
            );
            // Faculty seed ke mukhtasar tuples ko wazeh database columns mein tabdeel karein.
            await insert(
                "teachers",
                seed.teachers.map(([name, department, profile]) => ({
                    name,
                    department,
                    profile,
                })),
                t,
            );
            // Har department ke liye misaali tor par do courses banayein.
            await insert(
                "courses", [
                    "Programming Fundamentals",
                    "Data Structures",
                    "Calculus",
                    "Linear Algebra",
                    "Circuit Analysis",
                    "Digital Logic",
                ].map((name, i) => ({
                    name,
                    department: 1 + Math.floor(i / 2),
                    credits: 3,
                })),
                t,
            );
            // Offerings assign karne se pehle misaali semesters banayein.
            await insert(
                "semesters", ["Fall 2025", "Spring 2026", "Fall 2026"].map((name) => ({ name })),
                t,
            );
            // Har teacher ko uske department ke courses aur misaali semesters se jorein.
            await insert(
                "offerings",
                seed.teachers.flatMap(([, d], i) => [1, 2, 3].flatMap((semester) => [2 * d - 1, 2 * d].map((course) => ({
                    teacher: i + 1,
                    semester,
                    course,
                })), ), ),
                t,
            );
            // Admission aggregate ke liye tabdeel kiye ja sakne wale misaali weights rakhein.
            await insert(
                "programs", ["Computer Science", "Electrical Engineering", "Mathematics"].map(
                    (name) => ({
                        university: "CUI Islamabad",
                        name,
                        school: 10,
                        college: 40,
                        test: 50,
                    }),
                ),
                t,
            );
            // Source IDs barqarar rakhein kyun ke walkway ke start aur end unhi ko refer karte hain.
            await insert(
                "locations",
                seed.loc.map(([id, name, category, x, y]) => ({
                    id,
                    name,
                    category,
                    x,
                    y,
                    floor: "",
                    verifiedAccess: "",
                })),
                t,
            );
            // Dono simton ke raaste seed karein, magar accessibility ko tasdeeq shuda na samjhein.
            await insert(
                "edges",
                seed.edges.map(([start, end, meters, kind]) => ({
                    start,
                    end,
                    meters,
                    kind,
                    bidirectional: true,
                    verifiedAccessible: false,
                    instructions: "",
                })),
                t,
            );
        });
    // Sirf tab pehla administrator banayein jab database mein koi account mojood na ho.
    if (env.ADMIN_PASSWORD && !(await tables.users.count()))
        await tables.users.create({
            name: "Administrator",
            role: "admin",
            email: env.ADMIN_EMAIL || "admin@campus.local",
            version: 0,
            password: await bcrypt.hash(env.ADMIN_PASSWORD, 12),
        });
}
module.exports = { tables, db, init };