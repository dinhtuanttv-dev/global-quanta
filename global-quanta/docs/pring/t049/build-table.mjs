// Bảng chuyển tiếp mô hình Pring (PCF-1): CONFIRMED tiếp theo trong 60 phiên. Chỉ đếm chuỗi sự kiện, KHÔNG dùng lợi suất. Nến ≤ 31/12/2024.
import fs from "node:fs"; import path from "node:path";
const H = 60, BIN = 5, NB = H / BIN, M = 10;
let ev = []; for (const f of fs.readdirSync("evfull")) ev.push(...JSON.parse(fs.readFileSync(path.join("evfull", f), "utf8")));
const by = new Map(); for (const e of ev) { if (!by.has(e.symbol)) by.set(e.symbol, []); by.get(e.symbol).push(e); }
const CATS = ["bull:G1", "bull:G2", "bull:G3", "bull:G4", "bear:G1", "bear:G2", "bear:G3", "bear:G4"];
const cat = (e) => `${e.dir}:${e.group ?? "G?"}`;
const rows = [];
for (const a of by.values()) { a.sort((p, q) => p.t - q.t); for (let i = 0; i < a.length; i++) { const e = a[i]; if (!CATS.includes(cat(e)) || e.t + H > e.n - 1) continue;
  const nx = a.slice(i + 1).find((q) => q.t > e.t && q.key !== e.key && CATS.includes(cat(q)));
  const w = nx && nx.t - e.t <= H ? nx.t - e.t : null; rows.push({ date: e.date, from: cat(e), next: w ? cat(nx) : "none", w }); } }
const ALL = [...CATS, "none"];
function count(rs) { const t = {}; for (const f of CATS) t[f] = { n: 0, none: 0, next: Object.fromEntries(CATS.map((c) => [c, Array(NB).fill(0)])) };
  for (const r of rs) { const T = t[r.from]; T.n++; if (r.next === "none") T.none++; else T.next[r.next][Math.ceil(r.w / BIN) - 1]++; } return t; }
const marg = (rs) => Object.fromEntries(ALL.map((c) => [c, rs.filter((r) => r.next === c).length / rs.length]));
function probs(T, pi, k = 0) { // P(next = c trong (k, H] | chưa có sự kiện trong (0, k])
  const kb = Math.floor(k / BIN); let early = 0; for (const c of CATS) for (let b = 0; b < kb; b++) early += T.next[c][b];
  const N = T.n - early; const raw = {}; for (const c of CATS) raw[c] = T.next[c].slice(kb).reduce((s, x) => s + x, 0); raw.none = T.none;
  return Object.fromEntries(ALL.map((c) => [c, (raw[c] + M * pi[c]) / (N + M)])); }
const train = rows.filter((r) => r.date <= "2021-12-31"), test = rows.filter((r) => r.date >= "2022-01-01");
const Ttr = count(train), piTr = marg(train);
const brier = (p, y) => ALL.reduce((s, c) => s + (p[c] - (c === y ? 1 : 0)) ** 2, 0);
const dir3 = (p, from) => { const d = from.split(":")[0]; let same = 0, opp = 0; for (const c of CATS) (c.startsWith(d) ? (same += p[c]) : (opp += p[c])); return { same, opp, none: p.none }; };
const y3 = (y, from) => (y === "none" ? "none" : y.split(":")[0] === from.split(":")[0] ? "same" : "opp");
let bM = 0, bB = 0, b3M = 0, b3B = 0, ll = 0, llB = 0;
for (const r of test) { const p = probs(Ttr[r.from], piTr), q = piTr; bM += brier(p, r.next); bB += brier(q, r.next); ll += -Math.log(p[r.next]); llB += -Math.log(q[r.next]);
  const p3 = dir3(p, r.from), q3 = dir3(q, r.from), y = y3(r.next, r.from); for (const k of ["same", "opp", "none"]) { b3M += (p3[k] - (k === y ? 1 : 0)) ** 2; b3B += (q3[k] - (k === y ? 1 : 0)) ** 2; } }
const skill = { holdout: "2022-01-01..2024-12-31", train: "2014-01-01..2021-12-31", nTrain: train.length, nTest: test.length,
  brierSkill9: +(1 - bM / bB).toFixed(4), brierSkillDir: +(1 - b3M / b3B).toFixed(4), logLossGain: +((llB - ll) / test.length).toFixed(4) };
console.log(skill);
const final = count(rows), piAll = marg(rows);
const table = { engine: "pring-forecast/PCF-1", horizon: H, bin: BIN, smoothing: M, categories: CATS, built: "2026-12-18", dataTo: "2024-12-31",
  source: "Sự kiện CONFIRMED của engine pring/P4 (validate.extractEvents) trên 267 mã snapshot 15/12/2026, nến ≤ 31/12/2024; chỉ đếm chuỗi, không dùng lợi suất.",
  label: "Mô tả, chưa kiểm định", n: rows.length, marginal: Object.fromEntries(Object.entries(piAll).map(([k, v]) => [k, +v.toFixed(4)])), skill, from: final };
fs.writeFileSync("forecastTable.json", JSON.stringify(table));
console.log("rows", rows.length, "bytes", JSON.stringify(table).length);
for (const f of CATS) { const p = probs(final[f], piAll); const d = dir3(p, f); console.log(f, final[f].n, "same", d.same.toFixed(2), "opp", d.opp.toFixed(2), "none", d.none.toFixed(2)); }
