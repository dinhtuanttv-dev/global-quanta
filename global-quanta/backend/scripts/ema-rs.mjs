// EMA-RS. Dùng: node scripts/ema-rs.mjs <gq-research> --run <report.json>. Một lần.
import fs from "node:fs";
import crypto from "node:crypto";
import { P3, prepareStock } from "../src/market/structure/maR3.js";
import { EZ } from "../src/market/structure/emaZones.js";
import { collect } from "../src/market/structure/emaZonesStudy.js";
import { RS, context, enrich, analyse, general } from "../src/market/structure/emaRs.js";

const PX_SHA = "40aa60967b8a12b22d2741602946936ea048a30e92461a61f1fe921c97ad1462";
const RAW_SHA = "72ec9022ee3ad9fbff44ec730af8dff3724ac20300055d7856370568e250b9be";
const [root, mode, out] = process.argv.slice(2);
if (!root || mode !== "--run" || !out) throw new Error("Dùng: <gq-research> --run <report.json>");
const LOCK = `${root}/ema-rs.run.lock`;
if (fs.existsSync(LOCK) || fs.existsSync(out)) throw new Error("EMA-RS đã chạy: chỉ một lần");

const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const vni = JSON.parse(fs.readFileSync(`${root}/pit-ohlc/VNINDEX.json`)).filter((r) => r[0] >= "2013-01-01" && r[0] <= P3.devEnd);
const dates = vni.map((r) => r[0]), cal = new Map(dates.map((d, i) => [d, i])), index = vni.map((r) => r[4]);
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

fs.writeFileSync(LOCK, new Date().toISOString(), { flag: "wx" });
const sma50 = index.map((_, i) => (i >= 49 ? index.slice(i - 49, i + 1).reduce((a, b) => a + b, 0) / 50 : Infinity));
const raw = collect(stocks, dates, { vniUp: (d) => index[d] > sma50[d] });
const ctx = context(stocks, index), events = enrich(stocks, raw.events, ctx);
const opts = { days: dates.length, first: dates.findIndex((d) => d >= EZ.from), split: dates.findIndex((d) => d >= EZ.split) };
const main = analyse(events, opts);
const report = { study: "EMA-RS", runAt: new Date().toISOString(), params: RS, ...main, general: general(events, main.chosen, main.K, ctx, dates.length, opts.split) };
fs.writeFileSync(out, JSON.stringify(report, null, 1), { flag: "wx" });
console.log(JSON.stringify(report.counts), "chọn:", report.chosen.join("+") || "không", "K", report.K, report.result.verdict);
