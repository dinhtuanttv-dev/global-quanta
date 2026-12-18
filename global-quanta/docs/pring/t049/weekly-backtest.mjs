// Backtest ngoài mẫu PCF-1W: bảng CHỈ 2014–2021, phát lại pringWeeklyForecast mỗi 4 tuần trong 2022–2024 (nến ≤ t), so với CONFIRMED tuần thật.
// Dùng: node weekly-backtest.mjs <thư mục evw>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)); const B = path.join(HERE, "../../../backend/src/market/strategies/");
const { pringWeeklyForecast } = await import(pathToFileURL(path.join(B, "pring/insightTask.js")).href);
const { transitionProbs } = await import(pathToFileURL(path.join(B, "pring/insight.js")).href);
const { FORECAST_TABLE_W } = await import(pathToFileURL(path.join(B, "pring/forecastTableW.js")).href);
const { weeklyBars } = await import(pathToFileURL(path.join(B, "patternScan.js")).href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const H = FORECAST_TABLE_W.horizon, BIN = FORECAST_TABLE_W.bin, NB = H / BIN, M = FORECAST_TABLE_W.smoothing, CATS = FORECAST_TABLE_W.categories, ALL = [...CATS, "none"], cat = (e) => `${e.dir}:${e.group}`;
let ev = []; for (const f of fs.readdirSync(process.argv[2])) ev.push(...JSON.parse(fs.readFileSync(path.join(process.argv[2], f), "utf8")));
const by = new Map(); for (const e of ev) { if (!by.has(e.symbol)) by.set(e.symbol, []); by.get(e.symbol).push(e); } for (const a of by.values()) a.sort((p, q) => p.t - q.t);
const rows = []; for (const a of by.values()) for (let i = 0; i < a.length; i++) { const e = a[i]; if (e.date > "2021-12-31" || e.t + H > e.n - 1) continue; const nx = a.slice(i + 1).find((q) => q.t > e.t && q.key !== e.key); const w = nx && nx.t - e.t <= H ? nx.t - e.t : null; rows.push({ from: cat(e), next: w ? cat(nx) : "none", w }); }
const from = {}; for (const f of CATS) from[f] = { n: 0, none: 0, next: Object.fromEntries(CATS.map((c) => [c, Array(NB).fill(0)])) };
for (const r of rows) { const T = from[r.from]; T.n++; if (r.next === "none") T.none++; else T.next[r.next][Math.ceil(r.w / BIN) - 1]++; }
const marginal = Object.fromEntries(ALL.map((c) => [c, rows.filter((r) => r.next === c).length / rows.length]));
const TT = { ...FORECAST_TABLE_W, marginal, from };
const pooled = { n: 0, none: 0, next: Object.fromEntries(CATS.map((c) => [c, Array(NB).fill(0)])) }; for (const f of CATS) { pooled.n += from[f].n; pooled.none += from[f].none; for (const c of CATS) from[f].next[c].forEach((x, b) => (pooled.next[c][b] += x)); }
const TP = { ...TT, from: Object.fromEntries(CATS.map((f) => [f, pooled])) };
const dirOf = (p) => { const o = { bull: 0, bear: 0, none: p.none }; for (const c of CATS) o[c.split(":")[0]] += p[c]; return o; };
let n = 0, mism = 0, s9 = 0, k9 = 0, s3 = 0, k3 = 0;
for (const [s, evs] of by) { const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${s}.json`), "utf8"));
  const all = j.rows.filter((r) => r.date <= "2024-12-31").map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
  const wkAll = weeklyBars(all), widx = new Map(wkAll.map((w, i) => [w.date, i]));
  for (let wi = 0; wi < wkAll.length; wi += 4) { const wd = wkAll[wi].date; if (wd < "2022-01-01") continue;
    const pre = all.filter((b) => b.date <= wd); const r = pringWeeklyForecast(pre, TT); const nx = r?.forecast?.next; if (!nx) continue;
    const t = widx.get(r.dataAsOf), k = nx.from.barsAgo, left = H - k; if (t == null || t + left > wkAll.length - 1) continue;
    const last = evs.filter((e) => e.t <= t).at(-1); if (!last || cat(last) !== nx.from.cat || last.date !== nx.from.date) mism++;
    const nxt = evs.find((e) => e.t > t && e.t <= t + left && e.key !== last?.key); const y = nxt ? cat(nxt) : "none";
    const p = transitionProbs(nx.from.cat, k, TT).p, q = transitionProbs(nx.from.cat, k, TP).p; n++;
    for (const c of ALL) { s9 += (p[c] - (c === y ? 1 : 0)) ** 2; k9 += (q[c] - (c === y ? 1 : 0)) ** 2; }
    const pd = dirOf(p), qd = dirOf(q), yd = y === "none" ? "none" : y.split(":")[0]; for (const c of ["bull", "bear", "none"]) { s3 += (pd[c] - (c === yd ? 1 : 0)) ** 2; k3 += (qd[c] - (c === yd ? 1 : 0)) ** 2; } } }
console.log(JSON.stringify({ forecasts: n, fromMismatch: mism, vsBaseK: { brierSkill9: +(1 - s9 / k9).toFixed(4), brierSkillDir: +(1 - s3 / k3).toFixed(4) } }));
