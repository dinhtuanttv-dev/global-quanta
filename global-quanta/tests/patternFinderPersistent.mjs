// One isolated, time-limited staging run. No registration with arbitrary credentials.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { randomUUID, createHash } from "node:crypto";
import express from "../backend/node_modules/express/index.js";
import { createAuthService } from "../backend/src/auth/authService.js";
import { createFinder } from "../backend/src/market/patternFinder/service.js";
import { mountFinder } from "../backend/src/market/patternFinder/routes.js";
import { fetchDaily } from "../backend/src/market/patternFinder/recovery.js";
const { origin, runId, expires, digests } = JSON.parse(readFileSync("run.json", "utf8"));
if (!readFileSync("/proc/self/mountinfo", "utf8").includes(" /data ")) throw Error("Volume required");
const db = new DatabaseSync("/data/pf-test.sqlite");
db.exec(
  "PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS docs (bucket TEXT, id TEXT, doc TEXT NOT NULL, PRIMARY KEY(bucket,id))",
);
const put = db.prepare("INSERT OR REPLACE INTO docs VALUES(?,?,?)");
const store = {
  async getKv(k) {
    const r = db.prepare("SELECT doc FROM docs WHERE bucket='kv' AND id=?").get(k);
    return r && { value: JSON.parse(r.doc) };
  },
  async setKv(k, v) {
    put.run("kv", k, JSON.stringify(v));
  },
  async selectRows(t, { eq = {} }) {
    return db
      .prepare("SELECT doc FROM docs WHERE bucket=?")
      .all(t)
      .map((r) => JSON.parse(r.doc))
      .filter((r) => Object.entries(eq).every(([k, v]) => r[k] === v));
  },
  async upsertRows(t, rows, key) {
    for (const r of rows) put.run(t, r[key], JSON.stringify(r));
  },
};
const auth = createAuthService({ store, log: { info() {}, warn() {}, error() {} } });
const [head, bench, ...rows] = gunzipSync(readFileSync("market.gz")).toString().trim().split("\n").map(JSON.parse);
const raw = {
  universe: head.universe,
  benchBars: bench.bars,
  seriesOf: new Map(
    rows.filter((r) => r.ticker).map((r) => [r.ticker, r.bars.filter((b) => !b.partial && b.date <= head.day)]),
  ),
};

let live = 0,
  failed = 0;
async function recovery(symbol, from, to, signal) {
  for (let attempt = 0; attempt < 2 && !signal.aborted; attempt++)
    try {
      const data = await fetchDaily(symbol, from, to, AbortSignal.any([signal, AbortSignal.timeout(4000)]));
      live++;
      return data;
    } catch {
      if (!attempt) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  failed++;
  throw Error("Secondary source unavailable");
}
const features = { finderWatch: true, finderHistory: true, finderAdvanced: true, patternFinder: true };
const finder = createFinder({ store, features, load: async () => raw, recovery, day: () => head.day });
const app = express(),
  boot = randomUUID();
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (Date.now() > expires) return res.sendStatus(410);
  if (req.headers.origin && req.headers.origin !== origin) return res.sendStatus(403);
  res.set({
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization,content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "64kb" }));
app.get("/ready", (_, res) => res.json({ boot, runId, day: head.day, live, failed }));
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    res.status(e.statusCode || 500).json({ error: "stage request failed" });
  }
};
app.post(
  "/session",
  handle(async (req, res) => {
    const { password } = req.body;
    const i = digests.indexOf(createHash("sha256").update(String(password)).digest("hex"));
    if (i < 0) return res.sendStatus(401);
    const email = "pf-" + digests[i].slice(0, 16) + "@example.invalid";
    if (!(await store.selectRows("pf_test", { eq: { email } })).length) {
      await auth.createUser({ email, password });
      await store.upsertRows("pf_test", [{ email }], "email");
    }
    const result = await auth.login({ email, password, ip: req.ip });
    res.json({ access: result.access_token });
  }),
);
const router = express.Router();
mountFinder(
  router,
  () => ({ finder, features }),
  handle,
  async (h) => (await auth.verifyAccess(h)).userId,
);
app.use("/api/market", router);
app.listen(8080, "0.0.0.0", () => console.log("READY", boot, head.day, raw.seriesOf.size));
setTimeout(() => process.exit(0), Math.max(1, expires - Date.now())).unref();
