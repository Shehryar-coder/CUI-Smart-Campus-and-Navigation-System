// Asal HTTP server ko alag child process mein chalayein taa-ke istemal hoti app mutasir na ho.
const { fork } = require("node:child_process");
const fs = require("node:fs"),
  path = require("node:path"),
  { once } = require("node:events");
// Har run ke liye naya temporary folder banayein aur port zero de kar OS se khaali port lein.
const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "campus-"));
const env = {
  ...process.env,
  SMARTCAMPUS_TEST: "1",
  PORT: "0",
  SQLITE_PATH: path.join(dir, "test.db"),
  SECRET: crypto.randomUUID(),
  ADMIN_EMAIL: "admin@campus.local",
  ADMIN_PASSWORD: crypto.randomUUID(),
};
// IPC message ka intezar karein taa-ke requests se pehle server database tayyar kar le.
async function run() {
  const server = fork("./server.js", [], { env });
  try {
    const [{ port }] = await Promise.race([
      once(server, "message"),
      once(server, "exit").then(() => {
        throw Error("Test server exited");
      }),
    ]);
    // Har platform par wohi HTTP tests chalayein aur nakaami npm tak pohanchayein.
    const test = fork("./test.js", [], { env: { ...env, PORT: String(port) } });
    const [code] = await once(test, "exit");
    if (code !== 0) throw Error("Integration tests failed");
    // Server band hone ke baad sirf isi test ka temporary folder saaf karein.
  } finally {
    if (server.exitCode === null && server.kill()) await once(server, "exit");
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}
run();
