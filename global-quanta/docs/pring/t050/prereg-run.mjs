// T-050 BT-BR-r1: chạy bản ghi trước (prereg-BT-BR.md) trên 2014–2021. Không nạp nến sau 2021-12-31.
// Dùng: node prereg-run.mjs <thư mục ra>   (chạy từ bất kỳ đâu; đọc engine ở ../../../backend)
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const imp = (p) => import(pathToFileURL(path.join(B, p)).href);
const V = await imp("pring/validate.js");
const { simulateVnTrade, summarizeTrades } = await imp("vnBacktest.js");
const { preparePattern } = await imp("pring/index.js");
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const CUT = "2021-12-31", FROM = "2014-01-01";
const STAGES = [{ id: "S1", from: "2014-01-01", to: "2017-12-31" }, { id: "S2", from: "2018-01-01", to: "2021-12-31" }];
const OUT = process.argv[2] ?? HERE; const SEED = 20261218, ITERS = 10000, H = 20, MAXPOS = 10, NW_LAG = 3;

// ---- dữ liệu
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const uni = new Map();
for (const s of tickers) {
  const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${s}.json`), "utf8"));
  const bars = j.rows.filter((r) => r.date <= CUT).map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value }));
  if (bars.length < 260) continue;
  const eligRaw = V.eligibility(bars);
  const val = bars.map((b) => (Number(b.value) > 0 ? Number(b.value) : b.close * b.volume)); const v20 = []; let acc = 0;
  for (let t = 0; t < bars.length; t++) { acc += val[t]; if (t >= 20) acc -= val[t - 20]; v20.push(acc / Math.min(t + 1, 20)); }
  uni.set(s, { bars, eligRaw, elig: eligRaw.map((ok, t) => ok && bars[t].date >= FROM), fwd: { [H]: V.forward(bars, H) }, idx: new Map(bars.map((b, i) => [b.date, i])), v20 });
}
const bench = V.benchmark([...uni.values()], H);
const calendar = [...new Set([...uni.values()].flatMap((u) => u.bars.map((b) => b.date)))].sort();
const calIdx = new Map(calendar.map((d, i) => [d, i]));
// stage hợp lệ khi phiên t+h (theo lịch chung) còn trong chặng
const stageOf = (date, h) => { const i = calIdx.get(date); const end = calendar[i + h]; return STAGES.find((s) => date >= s.from && end && end <= s.to)?.id ?? null; };

// ---- độ rộng: % mã đủ ĐK (eligibility) có đóng cửa > MA50; breadthChg10 = br(d) − br(10 phiên trước)
const cross = new Map();
for (const u of uni.values()) { let s = 0; const C = u.bars.map((b) => b.close);
  for (let t = 0; t < C.length; t++) { s += C[t]; if (t >= 50) s -= C[t - 50]; if (t < 49 || !u.eligRaw[t]) continue; const d = u.bars[t].date; const a = cross.get(d) ?? [0, 0]; a[1]++; if (C[t] > s / 50) a[0]++; cross.set(d, a); } }
const bd = [...cross.keys()].sort(); const br = new Map(bd.map((d) => [d, cross.get(d)[0] / cross.get(d)[1]]));
const bchg = new Map(bd.map((d, i) => [d, i >= 10 ? br.get(d) - br.get(bd[i - 10]) : NaN]));

// ---- sự kiện (trừ họ hs ở cả hai vai)
const raw = [];
for (const [s, u] of uni) for (const e of V.extractEvents(s, u.bars, u.elig)) if (e.kind === "CONFIRMED" && e.group && e.family !== "hs") raw.push(e);
const bearsBy = new Map(); for (const e of raw.filter((e) => e.dir === "bear")) { if (!bearsBy.has(e.symbol)) bearsBy.set(e.symbol, []); bearsBy.get(e.symbol).push(e); }
const bullDays = new Set(raw.filter((e) => e.dir === "bull").map((e) => `${e.symbol}|${e.t}`));
const bull = V.dedup(raw.filter((e) => e.dir === "bull")).map((e) => {
  const u = uni.get(e.symbol); const bs = (bearsBy.get(e.symbol) ?? []).filter((b) => b.t <= e.t && b.t >= e.t - 20);
  const bear = bs.at(-1) ?? null;
  return { ...e, x: V.excessOf(e, u, bench, H), lag: bear ? e.t - bear.t : null, bc: bchg.get(e.date), stage: stageOf(e.date, H), stagePf: stageOf(e.date, 61), v20: u.v20[e.t] };
}).filter((e) => e.x != null && e.stage);
// giả dược khớp trễ: ngày-mã đủ ĐK t = b.t + L (L 1–20) sau mỗi tín hiệu bán, không có tín hiệu mua Pring trong [t−20, t]
const plac = [];
for (const [s, bs] of bearsBy) { const u = uni.get(s);
  for (const b of bs) for (let L = 1; L <= 20; L++) { const t = b.t + L; if (t >= u.bars.length || !u.elig[t]) continue;
    let has = false; for (let k = t - 20; k <= t; k++) if (bullDays.has(`${s}|${k}`)) { has = true; break; } if (has) continue;
    const date = u.bars[t].date, x = V.excessOf({ t, date, dir: "bull" }, u, bench, H), stage = stageOf(date, H); if (x == null || !stage) continue;
    plac.push({ symbol: s, t, date, L, x, stage }); } }

// ---- thống kê
let seed = SEED; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const byMonth = (rows) => { const m = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!m.has(k)) m.set(k, [0, 0]); const v = m.get(k); v[0] += r.x * (r.w ?? 1); v[1] += r.w ?? 1; } return m; };
const wmean = (rows) => { let s = 0, n = 0; for (const r of rows) { s += r.x * (r.w ?? 1); n += r.w ?? 1; } return n ? s / n : NaN; };
// chênh (A − B) có trọng số; p một phía = tỷ lệ bootstrap tháng GHÉP cho chênh ≤ 0
function diffTest(A, Bp) { const a = byMonth(A), b = byMonth(Bp), ks = [...new Set([...a.keys(), ...b.keys()])].sort(); const o = [];
  for (let k = 0; k < ITERS; k++) { let sa = 0, na = 0, sb = 0, nb = 0; for (let j = 0; j < ks.length; j++) { const key = ks[Math.floor(rnd() * ks.length)]; const x = a.get(key), y = b.get(key); if (x) { sa += x[0]; na += x[1]; } if (y) { sb += y[0]; nb += y[1]; } } if (na && nb) o.push(sa / na - sb / nb); }
  o.sort((p, q) => p - q); return { diff: wmean(A) - wmean(Bp), ci: [o[Math.floor(o.length * 0.025)], o[Math.floor(o.length * 0.975)]], p: o.filter((v) => v <= 0).length / o.length, months: ks.length }; }
function meanTest(series) { const o = []; for (let k = 0; k < ITERS; k++) { let s = 0; for (let j = 0; j < series.length; j++) s += series[Math.floor(rnd() * series.length)]; o.push(s / series.length); }
  o.sort((p, q) => p - q); const m = series.reduce((s, v) => s + v, 0) / series.length; return { mean: m, ci: [o[Math.floor(ITERS * 0.025)], o[Math.floor(ITERS * 0.975)]], p: o.filter((v) => v <= 0).length / ITERS, months: series.length }; }
function matchWeights(real, pl) { const cr = new Map(), cp = new Map(); for (const e of real) cr.set(e.lag, (cr.get(e.lag) ?? 0) + 1); for (const r of pl) cp.set(r.L, (cp.get(r.L) ?? 0) + 1);
  return pl.filter((r) => cr.has(r.L)).map((r) => ({ ...r, w: cr.get(r.L) / cp.get(r.L) })); }
// danh mục lịch: mỗi tháng tối đa 10 tín hiệu (GTGD TB20 cao nhất, rồi mã), TB x; tháng không có tín hiệu = 0 (tiền mặt)
function calendarSeries(rows, months) { const g = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  return months.map((m) => { const z = (g.get(m) ?? []).sort((a, b) => b.v20 - a.v20 || a.symbol.localeCompare(b.symbol)).slice(0, MAXPOS); return z.length ? z.reduce((s, r) => s + r.x, 0) / z.length : 0; }); }
function nwT(series, lag = NW_LAG) { const n = series.length, m = series.reduce((s, v) => s + v, 0) / n, d = series.map((v) => v - m);
  let g0 = d.reduce((s, v) => s + v * v, 0) / n, lr = g0; for (let l = 1; l <= lag; l++) { let g = 0; for (let t = l; t < n; t++) g += d[t] * d[t - l]; g /= n; lr += 2 * (1 - l / (lag + 1)) * g; }
  return m / Math.sqrt(lr / n); }
const pf = (rows) => { const tr = []; for (const e of rows) { if (!e.stagePf || !(e.failLevel > 0) || !(e.targets?.[0] > 0)) continue; const r = simulateVnTrade(preparePattern(uni.get(e.symbol).bars), e.t, { stop: e.failLevel, target: e.targets[0], maxHold: 60 }); if (r.trade) tr.push(r.trade); } const s = summarizeTrades(tr); return { n: s.n, pf: s.profitFactor, avgNetPct: s.avgNetPct }; };
const monthsOf = (st) => { const s = STAGES.find((x) => x.id === st); const out = []; for (let y = +s.from.slice(0, 4); y <= +s.to.slice(0, 4); y++) for (let m = 1; m <= 12; m++) out.push(`${y}-${String(m).padStart(2, "0")}`); return out; };

const res = { id: "BT-BR-r1", seed: SEED, iters: ITERS, cut: CUT, nBull: bull.length, nPlacebo: plac.length, stages: {} };
for (const st of ["S1", "S2"]) {
  const B1 = bull.filter((e) => e.stage === st), P1 = plac.filter((r) => r.stage === st), months = monthsOf(st);
  const bt1Real = B1.filter((e) => e.lag != null && e.lag >= 1 && e.lag <= 20), bt2Real = bt1Real.filter((e) => e.lag <= 5);
  const bt1 = { n: bt1Real.length, nPlacebo: P1.length, ...diffTest(bt1Real, matchWeights(bt1Real, P1)), pf: pf(bt1Real), nwT: nwT(calendarSeries(bt1Real, months)) };
  const bt2 = { n: bt2Real.length, nPlacebo: P1.filter((r) => r.L <= 5).length, ...diffTest(bt2Real, matchWeights(bt2Real, P1.filter((r) => r.L <= 5))), pf: pf(bt2Real), nwT: nwT(calendarSeries(bt2Real, months)) };
  const kept = B1.filter((e) => Number.isFinite(e.bc) && e.bc > 0);
  const d = calendarSeries(kept, months).map((v, i) => v - calendarSeries(B1, months)[i]);
  const br1 = { n: B1.length, nKept: kept.length, ...meanTest(d), pf: pf(kept), pfAll: pf(B1), nwT: nwT(calendarSeries(kept, months)), nwTdiff: nwT(d) };
  res.stages[st] = { BT1: bt1, BT2: bt2, BR1: br1 };
}
// quy tắc dừng + Holm (chặng 2), như prereg-BT-BR.md mục 5
const S1 = res.stages.S1, S2 = res.stages.S2;
const stopBT = S1.BT1.diff <= 0 && S1.BT2.diff <= 0, stopBR = S1.BR1.mean <= 0;
const p = { BT1: stopBT ? 1 : S2.BT1.p, BT2: stopBT ? 1 : S2.BT2.p, BR1: stopBR ? 1 : S2.BR1.p };
const order = Object.entries(p).sort((a, b) => a[1] - b[1]); const holm = {}; let blocked = false;
order.forEach(([k, v], i) => { const thr = 0.05 / (3 - i); holm[k] = { p: v, thr, pass: !blocked && v <= thr }; if (!holm[k].pass) blocked = true; });
const sign = (k) => k === "BR1" ? S1.BR1.mean > 0 && S2.BR1.mean > 0 : S1[k].diff > 0 && S2[k].diff > 0;
res.stop = { BT: stopBT, BR: stopBR }; res.holm = holm;
res.verdict = Object.fromEntries(["BT1", "BT2", "BR1"].map((k) => { const s2 = S2[k]; const gates = { sign: sign(k), holm: holm[k].pass, pf: (s2.pf.pf ?? 0) > 1, nw: s2.nwT >= 2 };
  return [k, { ...gates, pass: Object.values(gates).every(Boolean) }]; }));
fs.writeFileSync(path.join(OUT, "prereg-result.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
