// EMA-Z. Dùng: node scripts/ema-z.mjs <gq-research> --check | --run <report.json>
//   --check: chỉ đếm phễu (không tính lợi suất). --run: kiểm định, một lần.
import fs from "node:fs";
import crypto from "node:crypto";
import { P3, prepareStock } from "../src/market/structure/maR3.js";
import { EZ } from "../src/market/structure/emaZones.js";
import { collect, analyse } from "../src/market/structure/emaZonesStudy.js";

const PX_SHA = "40aa60967b8a12b22d2741602946936ea048a30e92461a61f1fe921c97ad1462";
const RAW_SHA = "72ec9022ee3ad9fbff44ec730af8dff3724ac20300055d7856370568e250b9be";
const [root, mode, out] = process.argv.slice(2);
if (!root || !["--check", "--run"].includes(mode) || (mode === "--run" && !out)) throw new Error("Dùng: <gq-research> --check | --run <report.json>");
const LOCK = `${root}/ema-z.run.lock`;
if (mode === "--run" && (fs.existsSync(LOCK) || fs.existsSync(out))) throw new Error("EMA-Z đã chạy: chỉ một lần");

const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const vni = JSON.parse(fs.readFileSync(`${root}/pit-ohlc/VNINDEX.json`)).filter((r) => r[0] >= "2013-01-01" && r[0] <= P3.devEnd);
const dates = vni.map((r) => r[0]), cal = new Map(dates.map((d, i) => [d, i]));
const list = JSON.parse(fs.readFileSync(`${root}/pit-2026-11-12/stocks.json`));
const delisted = new Set(list.filter((x) => String(x.status).toLowerCase() === "delisted").map((x) => x.code));
const stocks = [], hashes = [], rawHashes = [];
for (const f of fs.readdirSync(`${root}/pit-ohlc/px`).sort()) {
  const a = fs.readFileSync(`${root}/pit-ohlc/px/${f}`), b = fs.readFileSync(`${root}/pa-ohlcv/raw/${f}`);
  hashes.push(sha(a)); rawHashes.push(sha(b));
  const code = f.replace(/\.json$/, "");
  const s = prepareStock(code, JSON.parse(a), new Map(JSON.parse(b).filter((r) => r[0] <= P3.devEnd).map((r) => [r[0], r])), cal, delisted.has(code));
  if (s.n >= P3.minSessions) stocks.push(s);
}
if (sha(hashes.join("")) !== PX_SHA || sha(rawHashes.join("")) !== RAW_SHA) throw new Error("Dữ liệu khác bản đã khoá");

if (mode === "--check") {
  console.log(JSON.stringify(collect(stocks, dates, { returns: false }).funnel));
  process.exit(0);
}
const c = vni.map((r) => r[4]);
const up = c.map((v, i) => i >= 49 && v > c.slice(i - 49, i + 1).reduce((a, b) => a + b, 0) / 50);
fs.writeFileSync(LOCK, new Date().toISOString(), { flag: "wx" });
const study = collect(stocks, dates, { vniUp: (d) => up[d] });
const report = { study: "EMA-Z", runAt: new Date().toISOString(), params: EZ, ...analyse(study, dates.length, { first: dates.findIndex((d) => d >= EZ.from), split: dates.findIndex((d) => d >= EZ.split) }) };
fs.writeFileSync(out, JSON.stringify(report, null, 1), { flag: "wx" });
const pct = (x) => (x == null ? "-" : (100 * x).toFixed(2));
for (const x of report.cells) console.log(x.g, x.entry, "n", x.n, "win20", pct(x.win?.[20].suKien), "vs", pct(x.win?.[20].doiChung), "ret20", pct(x.ret20), "d", pct(x.d?.mean), `[${pct(x.d?.lo)};${pct(x.d?.hi)}]`, x.verdict);
console.log("bộ lọc", JSON.stringify(report.chosen.map((x) => ({ name: x.name, lift: pct(x.lift.mean), pHolm: x.pHolm, pass: x.pass }))));
