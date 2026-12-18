// PCF-1W: bảng chuyển tiếp mô hình Pring khung TUẦN. Chân trời 26 tuần, ô 2 tuần, làm trơn Dirichlet 10 — chọn trước, không dò
// (≈ nửa năm, tương ứng 60 phiên ngày × hệ số thưa sự kiện tuần). Nến ≤ 31/12/2024; chỉ đếm chuỗi, không lợi suất.
// Dùng: node weekly-table.mjs <thư mục evw> -> ghi backend/src/market/strategies/pring/forecastTableW.js
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const H = 26, BIN = 2, NB = H / BIN, M = 10;
const dir = process.argv[2]; let ev = []; for (const f of fs.readdirSync(dir)) ev.push(...JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
const CATS = ["bull:G1", "bull:G2", "bull:G3", "bull:G4", "bear:G1", "bear:G2", "bear:G3", "bear:G4"], ALL = [...CATS, "none"];
const cat = (e) => `${e.dir}:${e.group}`;
const by = new Map(); for (const e of ev) { if (!CATS.includes(cat(e))) continue; if (!by.has(e.symbol)) by.set(e.symbol, []); by.get(e.symbol).push(e); }
const rows = [];
for (const a of by.values()) { a.sort((p, q) => p.t - q.t); for (let i = 0; i < a.length; i++) { const e = a[i]; if (e.t + H > e.n - 1) continue;
  const nx = a.slice(i + 1).find((q) => q.t > e.t && q.key !== e.key); const w = nx && nx.t - e.t <= H ? nx.t - e.t : null;
  rows.push({ date: e.date, from: cat(e), next: w ? cat(nx) : "none", w }); } }
function count(rs) { const t = {}; for (const f of CATS) t[f] = { n: 0, none: 0, next: Object.fromEntries(CATS.map((c) => [c, Array(NB).fill(0)])) };
  for (const r of rs) { const T = t[r.from]; T.n++; if (r.next === "none") T.none++; else T.next[r.next][Math.ceil(r.w / BIN) - 1]++; } return t; }
const marg = (rs) => Object.fromEntries(ALL.map((c) => [c, rs.filter((r) => r.next === c).length / rs.length]));
const probs = (T, pi) => { const raw = {}; for (const c of CATS) raw[c] = T.next[c].reduce((s, x) => s + x, 0); raw.none = T.none; return Object.fromEntries(ALL.map((c) => [c, (raw[c] + M * pi[c]) / (T.n + M)])); };
const train = rows.filter((r) => r.date <= "2021-12-31"), test = rows.filter((r) => r.date >= "2022-01-01");
const Ttr = count(train), piTr = marg(train);
const dir3 = (p, from) => { const d = from.split(":")[0]; let same = 0, opp = 0; for (const c of CATS) (c.startsWith(d) ? (same += p[c]) : (opp += p[c])); return { same, opp, none: p.none }; };
const y3 = (y, from) => (y === "none" ? "none" : y.split(":")[0] === from.split(":")[0] ? "same" : "opp");
let bM = 0, bB = 0, b3M = 0, b3B = 0, ll = 0, llB = 0;
for (const r of test) { const p = probs(Ttr[r.from], piTr), q = piTr;
  for (const c of ALL) { bM += (p[c] - (c === r.next ? 1 : 0)) ** 2; bB += (q[c] - (c === r.next ? 1 : 0)) ** 2; } ll -= Math.log(p[r.next]); llB -= Math.log(q[r.next]);
  const p3 = dir3(p, r.from), q3 = dir3(q, r.from), y = y3(r.next, r.from); for (const k of ["same", "opp", "none"]) { b3M += (p3[k] - (k === y ? 1 : 0)) ** 2; b3B += (q3[k] - (k === y ? 1 : 0)) ** 2; } }
const skill = { holdout: "2022-01-01..2024-12-31", train: "2014-01-01..2021-12-31", nTrain: train.length, nTest: test.length,
  brierSkill9: +(1 - bM / bB).toFixed(4), brierSkillDir: +(1 - b3M / b3B).toFixed(4), logLossGain: +((llB - ll) / test.length).toFixed(4) };
const piAll = marg(rows);
const table = { engine: "pring-forecast/PCF-1W", timeframe: "W", horizon: H, bin: BIN, smoothing: M, categories: CATS, built: "2026-12-18", dataTo: "2024-12-31",
  source: "Sự kiện CONFIRMED khung tuần của engine pring/P4 (weeklyBars, eligibility ngày cuối tuần) trên snapshot 15/12/2026, nến ≤ 31/12/2024; chỉ đếm chuỗi, không dùng lợi suất.",
  label: "Mô tả, chưa kiểm định", n: rows.length, marginal: Object.fromEntries(Object.entries(piAll).map(([k, v]) => [k, +v.toFixed(4)])), skill, from: count(rows) };
const target = path.join(HERE, "../../../backend/src/market/strategies/pring/forecastTableW.js");
fs.writeFileSync(target, `// FILE SINH TỰ ĐỘNG — docs/pring/t049/weekly-table.mjs (PCF-1W, khung tuần). Không sửa tay.\nexport const FORECAST_TABLE_W = Object.freeze(${JSON.stringify(table)});\n`);
console.log(JSON.stringify({ rows: rows.length, skill, marginal: table.marginal }, null, 1));
