// MA-r3. Dùng: node scripts/ma-r3.mjs <gq-research> --check | --power | --run <report.json>
//   --check: số mã trong rổ và số kỳ. --power: chỉ sai số chuẩn và mức phát hiện. --run: kiểm định (một lần).
import fs from "node:fs";
import crypto from "node:crypto";
import { P3, prepareStock } from "../src/market/structure/maR3.js";
import { buildStudy, powerGate, analyse, describe } from "../src/market/structure/maR3Study.js";

const PX_SHA = "40aa60967b8a12b22d2741602946936ea048a30e92461a61f1fe921c97ad1462";
const RAW_SHA = "72ec9022ee3ad9fbff44ec730af8dff3724ac20300055d7856370568e250b9be";
const [root, mode, out] = process.argv.slice(2);
if (!root || !["--check", "--power", "--run"].includes(mode) || (mode === "--run" && !out)) throw new Error("Dùng: <gq-research> --check | --power | --run <report.json>");
if (mode === "--run" && fs.existsSync(out)) throw new Error("Đã có báo cáo: MA-r3 chỉ chạy một lần");

// chốt chạy một lần: cố định theo dữ liệu, không phụ thuộc tên báo cáo
const LOCK = `${root}/ma-r3.run.lock`;
if (mode === "--run" && fs.existsSync(LOCK)) throw new Error(`MA-r3 đã chạy (${LOCK})`);
const sha = (x) => crypto.createHash("sha256").update(x).digest("hex");
const vni = JSON.parse(fs.readFileSync(`${root}/pit-ohlc/VNINDEX.json`)).filter((r) => r[0] >= "2013-01-01" && r[0] <= P3.devEnd);
const cal = new Map(vni.map((r, i) => [r[0], i]));
const list = JSON.parse(fs.readFileSync(`${root}/pit-2026-11-12/stocks.json`));
const delisted = new Set(list.filter((x) => String(x.status).toLowerCase() === "delisted").map((x) => x.code));
const stocks = [], hashes = [], rawHashes = [], rows = { total: 0, dropped: 0 };
for (const f of fs.readdirSync(`${root}/pit-ohlc/px`).sort()) {
  const a = fs.readFileSync(`${root}/pit-ohlc/px/${f}`), b = fs.readFileSync(`${root}/pa-ohlcv/raw/${f}`);
  hashes.push(sha(a)); rawHashes.push(sha(b));
  const code = f.replace(/\.json$/, "");
  const raw = new Map(JSON.parse(b).filter((r) => r[0] <= P3.devEnd).map((r) => [r[0], r]));
  const s = prepareStock(code, JSON.parse(a), raw, cal, delisted.has(code));
  rows.total += s.rowsTotal; rows.dropped += s.rowsDropped;
  if (s.n >= P3.minSessions) stocks.push(s);
}
const data = { px: sha(hashes.join("")), raw: sha(rawHashes.join("")), files: hashes.length, used: stocks.length, delistedListed: delisted.size, sessions: vni.length, rows };
if (data.px !== PX_SHA || data.raw !== RAW_SHA) throw new Error(`Dữ liệu khác bản đã khoá: ${data.px} ${data.raw}`);

const study = buildStudy(stocks, vni.length);
const years = {};
for (const s of study.decisions.values()) (years[vni[s.d][0].slice(0, 4)] ||= []).push(s.names.length);
const universe = Object.fromEntries(Object.entries(years).map(([y, v]) => [y, { min: Math.min(...v), median: [...v].sort((a, b) => a - b)[v.length >> 1], max: Math.max(...v) }]));
const info = { data, firstSignal: vni[study.t0][0], periods: study.periods.length, decisions: study.decisions.size, skipped: [...study.decisions.values()].filter((s) => !s.ok).length, universe, delistedInUniverse: new Set([...study.decisions.values()].flatMap((s) => s.names.filter((x) => x.s.delisted).map((x) => x.code))).size };
console.log(JSON.stringify(info));
if (mode === "--check") process.exit(0);

const gate = powerGate(study);
console.log("sức kiểm", JSON.stringify(gate));
if (gate.excess.mde > 0.008) console.log("CẢNH BÁO: MDE của S0 − rổ > 0,8% mỗi kỳ, G2 có thể trượt vì thiếu mẫu");
if (mode === "--power" || !gate.pass) process.exit(0);

fs.writeFileSync(LOCK, new Date().toISOString(), { flag: "wx" });
const main = analyse(study);
const c = vni.map((r) => r[4]);
const vniUp = new Map(c.map((v, i) => [i, i >= 199 ? v > c.slice(i - 199, i + 1).reduce((a, b) => a + b, 0) / 200 : null]));
const report = { study: "MA-r3", runAt: new Date().toISOString(), params: P3, ...info, power: gate, main, descriptive: describe(study, { vniUp }) };
fs.writeFileSync(out, JSON.stringify(report, null, 1), { flag: "wx" });
console.log(main.verdict, JSON.stringify(main.gates), "IC", main.ic.mean.toFixed(4), "excess%", (100 * main.excess.mean).toFixed(3), "vsMom%", (100 * main.vsMom.mean).toFixed(3));
