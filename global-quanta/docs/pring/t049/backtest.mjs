// Backtest ngược T-049: phát lại engine thật (buildPringInsight) trên tiền tố nến <= t, 2022–2024, bảng CHỈ 2014–2021.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; // Chạy từ thư mục có evfull/ (đầu ra extract-full.mjs): node backtest.mjs 100 <shard> <nShard> <out.json>, rồi backtest-merge.mjs.
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const loadBars = (sym) => JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${sym}.json`), "utf8")).rows.filter((r) => r.date <= "2025-03-31")
  .map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
const P = "C:/Users/HP/gq-pi/global-quanta/backend/src/market/strategies/pring/";
const { preparePattern } = await import(pathToFileURL(P + "index.js").href);
const { buildPringInsight, transitionProbs } = await import(pathToFileURL(P + "insight.js").href);
const { eligibility } = await import(pathToFileURL(P + "validate.js").href);
const { FORECAST_TABLE } = await import(pathToFileURL(P + "forecastTable.js").href);
const H = 60, BIN = 5, NB = 12, M = 10;
const CATS = FORECAST_TABLE.categories, ALL = [...CATS, "none"], cat = (e) => `${e.dir}:${e.group}`;
let ev = []; for (const f of fs.readdirSync("evfull")) ev.push(...JSON.parse(fs.readFileSync(path.join("evfull", f), "utf8")));
const by = new Map(); for (const e of ev) { if (!CATS.includes(cat(e))) continue; if (!by.has(e.symbol)) by.set(e.symbol, []); by.get(e.symbol).push(e); }
for (const a of by.values()) a.sort((p, q) => p.t - q.t);
// bảng train-only, cùng cấu trúc FORECAST_TABLE
const rows = []; for (const a of by.values()) for (let i = 0; i < a.length; i++) { const e = a[i]; if (e.date > "2021-12-31" || e.t + H > e.n - 1) continue;
  const nx = a.slice(i + 1).find((q) => q.t > e.t && q.key !== e.key); const w = nx && nx.t - e.t <= H ? nx.t - e.t : null; rows.push({ from: cat(e), next: w ? cat(nx) : "none", w }); }
const from = {}; for (const f of CATS) from[f] = { n: 0, none: 0, next: Object.fromEntries(CATS.map((c) => [c, Array(NB).fill(0)])) };
for (const r of rows) { const T = from[r.from]; T.n++; if (r.next === "none") T.none++; else T.next[r.next][Math.ceil(r.w / BIN) - 1]++; }
const marginal = Object.fromEntries(ALL.map((c) => [c, rows.filter((r) => r.next === c).length / rows.length]));
const TT = { ...FORECAST_TABLE, n: rows.length, marginal, from, dataTo: "2021-12-31" };
// nền có điều kiện theo k: gộp mọi "from" thành một hàng
const pooled = { n: 0, none: 0, next: Object.fromEntries(CATS.map((c) => [c, Array(NB).fill(0)])) };
for (const f of CATS) { pooled.n += from[f].n; pooled.none += from[f].none; for (const c of CATS) from[f].next[c].forEach((x, b) => (pooled.next[c][b] += x)); }
const TP = { ...TT, from: Object.fromEntries(CATS.map((f) => [f, pooled])) };
const SK = { m9: 0, m3: 0, ll: 0 };
const syms = [...by.keys()].sort(); const step = Math.max(1, Math.floor(syms.length / Number(process.argv[2] || 100))); const SH = Number(process.argv[3] ?? 0), NSH = Number(process.argv[4] ?? 1); const pick = syms.filter((_, i) => i % step === 0).filter((_, i) => i % NSH === SH);
const S9 = { m: 0, b: 0 }, S3 = { m: 0, b: 0 }, LL = { m: 0, b: 0 }; let n = 0, mism = 0, nForm = 0, formHit = 0, nTrap = 0, rel = Array.from({ length: 10 }, () => ({ p: 0, y: 0, n: 0 })); const ms = [];
for (const s of pick) { const bars = loadBars(s); const idx = new Map(bars.map((b, i) => [b.date, i])); const evs = by.get(s);
  for (let t = 300; t < bars.length; t += 20) { const d = bars[t].date; if (d < "2022-01-01" || d > "2024-12-31") continue;
    const pre = bars.slice(0, t + 1); const S = preparePattern(pre); const t0 = performance.now(); const r = buildPringInsight(S, { table: TT, eligible: eligibility(pre) }); ms.push(performance.now() - t0);
    if (r.context.bullTrap) nTrap++;
    for (const f of r.forecast.forming) { nForm++; const hit = evs.find((e) => e.type === f.type && e.dir === f.dir && idx.get(e.date) > t && idx.get(e.date) <= t + 20); if (hit) formHit++; }
    const nx = r.forecast.next; if (!nx) continue; const k = nx.from.barsAgo, left = H - k; if (left <= 0) continue;
    // đối chiếu "from" với sổ nghiên cứu: CONFIRMED gần nhất <= t
    const last = evs.filter((e) => idx.get(e.date) <= t).at(-1); if (!last || cat(last) !== nx.from.cat || last.date !== nx.from.date) { mism++; if (mism <= 6) console.log("MISM", s, d, "engine", nx.from.cat, nx.from.date, nx.from.label, "| research", last && cat(last), last && last.date, last && last.type, "| sameDay", evs.filter((e) => e.date === nx.from.date).map((e) => cat(e) + " " + e.type).join(","));}
    const nxt = evs.find((e) => idx.get(e.date) > t && idx.get(e.date) <= t + left && e.key !== (last && last.key));
    const endIdx = bars.findLastIndex((b) => b.date <= "2024-12-31"); if (t + left > endIdx) continue; const y = nxt ? cat(nxt) : "none";
    const p = transitionProbs(nx.from.cat, k, TT).p, q = marginal, qk = transitionProbs(nx.from.cat, k, TP).p; n++;
    for (const c of ALL) { S9.m += (p[c] - (c === y ? 1 : 0)) ** 2; S9.b += (q[c] - (c === y ? 1 : 0)) ** 2; }
    LL.m -= Math.log(p[y]); LL.b -= Math.log(q[y]); SK.ll -= Math.log(qk[y]); for (const c of ALL) SK.m9 += (qk[c] - (c === y ? 1 : 0)) ** 2;
    const dirOf = (pp) => { const o = { bull: 0, bear: 0, none: pp.none }; for (const c of CATS) o[c.split(":")[0]] += pp[c]; return o; };
    const pd = dirOf(p), qd = dirOf(q), yd = y === "none" ? "none" : y.split(":")[0];
    const kd = dirOf(qk); for (const c of ["bull", "bear", "none"]) SK.m3 += (kd[c] - (c === yd ? 1 : 0)) ** 2;
    for (const c of ["bull", "bear", "none"]) { S3.m += (pd[c] - (c === yd ? 1 : 0)) ** 2; S3.b += (qd[c] - (c === yd ? 1 : 0)) ** 2; }
    const bi = Math.min(9, Math.floor(pd.bull * 10)); rel[bi].p += pd.bull; rel[bi].y += yd === "bull" ? 1 : 0; rel[bi].n++; } }
ms.sort((a, b) => a - b);
if (process.argv[5]) fs.writeFileSync(process.argv[5], JSON.stringify({ n, mism, S9, S3, LL, SK, nForm, formHit, nTrap, rel, ms, syms: pick.length }));
console.log(JSON.stringify({ symbols: pick.length, forecasts: n, fromMismatch: mism, brierSkill9: +(1 - S9.m / S9.b).toFixed(4), brierSkillDir: +(1 - S3.m / S3.b).toFixed(4), logLossGain: +((LL.b - LL.m) / n).toFixed(4), vsBaseK: { brierSkill9: +(1 - S9.m / SK.m9).toFixed(4), brierSkillDir: +(1 - S3.m / SK.m3).toFixed(4), logLossGain: +((SK.ll - LL.m) / n).toFixed(4) },
  forming: { n: nForm, confirmedWithin20: +(formHit / nForm).toFixed(3) }, bullTrapSnapshots: nTrap, msP50: +ms[ms.length >> 1].toFixed(0), msP95: +ms[Math.floor(ms.length * 0.95)].toFixed(0) }, null, 1));
console.log("reliability P(bull):", rel.filter((r) => r.n).map((r, i) => `${(r.p / r.n).toFixed(2)}→${(r.y / r.n).toFixed(2)} (n${r.n})`).join("  "));
