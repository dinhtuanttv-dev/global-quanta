// T-046 chẩn đoán H1–H10 trên sự kiện Pring 2022–2024 (đã trích bằng extract.mjs). node analyze.mjs <evDir> <out.json>
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { loadBars, WIN } from "./extract.mjs";

const B = "C:/Users/HP/gq-c7/global-quanta/backend/src/market/strategies/";
const V = await import(pathToFileURL(B + "pring/validate.js").href);
const { bootstrapCi } = await import(pathToFileURL(B + "vnBacktest.js").href);
const { preparePattern } = await import(pathToFileURL(B + "pring/index.js").href);
const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const [evDir, outFile] = process.argv.slice(2);

const r2 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 100) / 100);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const sd = (a) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, a.length - 1)); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ci = (rows) => bootstrapCi(rows.map((r) => ({ entryDate: r.date, netPct: r.x })), { iters: 2000 });
const st = (rows) => { const xs = rows.map((r) => r.x); const c = rows.length >= 10 ? ci(rows) : null; return { n: xs.length, mean: r2(mean(xs)), median: r2([...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]), hit: r2(xs.filter((v) => v > 0).length / xs.length * 100), ci: c?.mean ?? null, days: c?.clusters ?? null, p: V.clusterP(rows, 1) }; };
/** Bootstrap cụm ngày cho hiệu hai nhóm (A − B) hoặc hiệu cặp (field d). */
function diffCi(A, Bs, iters = 2000, seed = 5) {
  const cl = (rows) => { const m = new Map(); for (const r of rows) { if (!m.has(r.date)) m.set(r.date, []); m.get(r.date).push(r.x); } return [...m.values()]; };
  const ca = cl(A), cb = cl(Bs), rnd = rng(seed), ds = [];
  const draw = (c) => { let s = 0, n = 0; for (let k = 0; k < c.length; k++) for (const v of c[Math.floor(rnd() * c.length)]) { s += v; n++; } return s / n; };
  for (let k = 0; k < iters; k++) ds.push(draw(ca) - draw(cb));
  ds.sort((a, b) => a - b);
  return { diff: r2(mean(A.map((r) => r.x)) - mean(Bs.map((r) => r.x))), ci: [r2(ds[Math.floor(0.025 * iters)]), r2(ds[Math.floor(0.975 * iters)])] };
}

// ------------------------------------------------------------------ dữ liệu
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const H = [5, 20];
const uni = new Map();
for (const sym of tickers) {
  const bars = loadBars(sym); if (bars.length < 260) continue;
  const elig = V.eligibility(bars).map((ok, t) => ok && bars[t].date >= WIN.from && bars[t].date <= WIN.to);
  uni.set(sym, { bars, elig, fwd: Object.fromEntries(H.map((h) => [h, V.forward(bars, h)])), idx: new Map(bars.map((b, i) => [b.date, i])) });
}
const bench = Object.fromEntries(H.map((h) => [h, V.benchmark([...uni.values()], h)]));
const vni = JSON.parse(fs.readFileSync(path.join(SNAP, "vnindex.json"), "utf8")).rows;
const vniMa = new Map(); { let s = 0; vni.forEach((r, i) => { s += r.close; if (i >= 200) s -= vni[i - 200].close; if (i >= 199) vniMa.set(r.date, r.close > s / 200 ? "up" : "down"); }); }
// lợi suất ngày TB của tập mã (đóng cửa → đóng cửa) cho danh mục theo lịch
const mkt = new Map();
for (const u of uni.values()) for (let t = 1; t < u.bars.length; t++) { if (!u.elig[t - 1]) continue; const d = u.bars[t].date, a = mkt.get(d) ?? [0, 0]; a[0] += u.bars[t].close / u.bars[t - 1].close - 1; a[1]++; mkt.set(d, a); }

let events = [];
for (const f of fs.readdirSync(evDir).filter((x) => x.startsWith("ev-"))) events.push(...JSON.parse(fs.readFileSync(path.join(evDir, f), "utf8")));
const raw = events.length;
const boByKey = new Map(events.filter((e) => e.kind === "BREAKOUT").map((e) => [`${e.symbol}|${e.key}`, e]));
events = V.dedup(events);
const withX = (rows, h = 20, fee = true) => rows.map((e) => { const x = V.excessOf(e, uni.get(e.symbol), bench[h], h); return x == null ? null : { ...e, x: fee ? x : x + (e.dir === "bull" ? 0.6 : 0) }; }).filter(Boolean);
const conf = events.filter((e) => e.kind === "CONFIRMED" && e.group);
const bullE = conf.filter((e) => e.dir === "bull"), bearE = conf.filter((e) => e.dir === "bear");
const bull = withX(bullE), bullGross = withX(bullE, 20, false), bear = withX(bearE);
const out = { window: WIN, raw, dedup: events.length, nBull: bull.length, nBear: bear.length, byGroup: {} };

// ------------------------------------------------------------------ H1, H2
out.H1 = {
  gross: st(bullGross), net: st(bull),
  placeboNet: V.placebo(bull, uni, bench[20], 20, 1, 200),
  byGroupNet: Object.fromEntries(["G1", "G2", "G3", "G4"].map((g) => [g, st(bull.filter((r) => r.group === g))])),
  bearNet: st(bear.map((r) => ({ ...r, x: -r.x }))), // dấu đảo: > 0 nghĩa là cảnh báo giảm đúng
  h5Gross: st(withX(bullE, 5, false)),
  byYearNet: Object.fromEntries(["2022", "2023", "2024"].map((y) => [y, st(bull.filter((r) => r.date.startsWith(y)))])),
};
// danh mục theo lịch: mỗi tín hiệu giữ T+1 mở → T+20 đóng, trừ lợi suất TB tập mã, phí 0,6% ngày vào
{
  const daily = new Map();
  for (const r of bull) {
    const u = uni.get(r.symbol), e = r.t + 1;
    for (let j = e; j <= r.t + 20 && j < u.bars.length; j++) {
      const ret = j === e ? u.bars[e].close / u.bars[e].open - 1 : u.bars[j].close / u.bars[j - 1].close - 1;
      const m = mkt.get(u.bars[j].date); const ex = ret - (m ? m[0] / m[1] : 0) - (j === e ? 0.006 : 0);
      const d = u.bars[j].date, a = daily.get(d) ?? [0, 0]; a[0] += ex; a[1]++; daily.set(d, a);
    }
  }
  const months = new Map();
  for (const d of [...mkt.keys()].filter((d) => d >= WIN.from && d <= WIN.to).sort()) { const a = daily.get(d); const v = a ? a[0] / a[1] : 0; const k = d.slice(0, 7); months.set(k, (months.get(k) ?? 0) + v); }
  const ms = [...months.values()].map((v) => v * 100), T = ms.length, m = mean(ms);
  const L = 3; let s = ms.reduce((acc, x) => acc + (x - m) ** 2, 0) / T;
  for (let l = 1; l <= L; l++) { let g = 0; for (let i = l; i < T; i++) g += (ms[i] - m) * (ms[i - l] - m); s += 2 * (1 - l / (L + 1)) * g / T; }
  out.H1.calendar = { months: T, meanPctPerMonth: r2(m), nwT: r2(m / Math.sqrt(s / T)), positiveMonths: ms.filter((x) => x > 0).length };
}
out.H2 = { grossCi: out.H1.gross.ci, netCi: out.H1.net.ci, feePct: 0.6 };

// ------------------------------------------------------------------ mô phỏng lệnh: luật VN theo chế độ (H3, H4, H9)
const bandOf = (f) => ({ HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 })[String(f ?? "").toUpperCase()] ?? null;
function sim(u, S, t, { stop, target }, mode) {
  const n = S.n, e = t + 1; if (e >= n) return { skip: "OPEN" };
  const band = (i) => (mode.histBand ? (bandOf(u.bars[i].floor) ?? 0.07) - 0.005 : 0.065);
  const locked = (i, up) => mode.limits && i > 0 && S.L[i] === S.H[i] && (up ? S.C[i] / S.C[i - 1] - 1 >= band(i) : S.C[i] / S.C[i - 1] - 1 <= -band(i));
  if (locked(e, true)) return { skip: "LIMIT_UP" };
  if (!(S.O[e] > stop) || Math.abs(S.O[e] / S.C[t] - 1) > 0.05) return { skip: "GAP" };
  const settle = mode.settle === "law" ? (S.date[e] < "2022-08-29" ? "T3" : "T25") : mode.settle;
  const first = settle === "T3" ? e + 3 : settle === "T25" ? e + 2 : e + 1;
  let exitIdx = -1, px = NaN, reason = "", breached = false, blocked = 0;
  for (let j = e; j < n; j++) {
    if (j < first) { if (S.L[j] <= stop) breached = true; continue; }
    if (locked(j, false)) { blocked++; continue; }
    if (j === first && settle === "T25") {
      if (breached || S.L[j] <= stop) { exitIdx = j; px = Math.min(stop, S.C[j]); reason = "STOP"; break; }
      if (S.C[j] >= target) { exitIdx = j; px = target; reason = "TARGET"; break; }
    } else {
      if (j === first && breached) { exitIdx = j; px = Math.min(S.O[j], stop); reason = "STOP"; break; }
      if (S.L[j] <= stop) { exitIdx = j; px = Math.min(S.O[j], stop); reason = "STOP"; break; }
      if (S.H[j] >= target) { exitIdx = j; px = Math.max(S.O[j], target); reason = "TARGET"; break; }
    }
    if (j - e + 1 >= 60) { if (j + 1 < n) { exitIdx = j + 1; px = S.O[j + 1]; } else { exitIdx = j; px = S.C[j]; } reason = "TIME"; break; }
  }
  if (exitIdx < 0) return { skip: "OPEN" };
  const net = (px * (1 - 0.0035)) / (S.O[e] * (1 + 0.0025)) - 1;
  return { trade: { date: S.date[t], entryDate: S.date[e], netPct: net * 100, R: net / ((S.O[e] - stop) / S.O[e]), reason, bars: exitIdx - e + 1, blocked, entryNominal: u.bars[e].closeNominal } };
}
const summ = (tr) => { if (!tr.length) return { n: 0 }; const w = tr.filter((x) => x.netPct > 0), gw = w.reduce((a, x) => a + x.netPct, 0), gl = -tr.filter((x) => x.netPct <= 0).reduce((a, x) => a + x.netPct, 0); const c = bootstrapCi(tr, { iters: 2000 }); return { n: tr.length, win: r2(w.length / tr.length * 100), mean: r2(mean(tr.map((x) => x.netPct))), median: r2([...tr.map((x) => x.netPct)].sort((a, b) => a - b)[Math.floor(tr.length / 2)]), pf: gl > 0 ? r2(gw / gl) : null, expR: r2(mean(tr.map((x) => x.R))), ci: c?.mean ?? null, pfCi: c?.pf ?? null, byReason: tr.reduce((m, x) => ({ ...m, [x.reason]: (m[x.reason] ?? 0) + 1 }), {}) }; };
const MODES = {
  engine: { limits: true, histBand: false, settle: "T25" },      // vnBacktest hiện tại: 6,5% chung, T+2,5 mọi giai đoạn
  law: { limits: true, histBand: true, settle: "law" },           // luật thật: biên theo sàn lịch sử, T+3 trước 29/08/2022
  noLimits: { limits: false, histBand: true, settle: "law" },     // bỏ trần/sàn, giữ T+
  free: { limits: false, histBand: true, settle: "T1" },          // giả định: bán được từ T+1, không trần/sàn
};
const Scache = new Map(); const Sof = (sym) => { if (!Scache.has(sym)) Scache.set(sym, preparePattern(uni.get(sym).bars)); return Scache.get(sym); };
const simRes = {};
for (const [name, mode] of Object.entries(MODES)) {
  const trades = [], skips = {};
  for (const e of bullE) {
    if (!(e.failLevel > 0) || !(e.targets?.[0] > 0)) { skips.NO_PLAN = (skips.NO_PLAN ?? 0) + 1; continue; }
    const r = sim(uni.get(e.symbol), Sof(e.symbol), e.t, { stop: e.failLevel, target: e.targets[0] }, mode);
    if (r.skip) { skips[r.skip] = (skips[r.skip] ?? 0) + 1; continue; }
    trades.push({ ...r.trade, symbol: e.symbol, group: e.group });
  }
  simRes[name] = { ...summ(trades), skips, blockedDays: trades.reduce((a, x) => a + x.blocked, 0), tradesBlocked: trades.filter((x) => x.blocked > 0).length, _trades: trades };
}
out.sim = Object.fromEntries(Object.entries(simRes).map(([k, v]) => { const { _trades, ...rest } = v; return [k, rest]; }));
out.simByYearLaw = Object.fromEntries(["2022", "2023", "2024"].map((y) => [y, summ(simRes.law._trades.filter((x) => x.date.startsWith(y)))]));

// H3: tín hiệu bị bỏ vì khoá trần (biên theo sàn lịch sử) so với vào được — dùng x (giả định vào được ở mở cửa T+1)
{
  const lockedUp = (e) => { const u = uni.get(e.symbol), S = Sof(e.symbol), i = e.t + 1; if (i >= S.n) return false; const b = (bandOf(u.bars[i].floor) ?? 0.07) - 0.005; return S.L[i] === S.H[i] && S.C[i] / S.C[i - 1] - 1 >= b; };
  const sk = bull.filter(lockedUp), ok = bull.filter((r) => !lockedUp(r));
  out.H3 = { signals: bull.length, limitUpAtEntry: sk.length, pct: r2(sk.length / bull.length * 100), skippedMean: r2(mean(sk.map((r) => r.x))), takenMean: r2(mean(ok.map((r) => r.x))), diff: sk.length >= 10 ? diffCi(sk, ok) : null,
    lawTradesBlockedAtExit: simRes.law.tradesBlocked, lawBlockedDays: simRes.law.blockedDays, lawVsNoLimits: { law: out.sim.law.mean, noLimits: out.sim.noLimits.mean, lawPf: out.sim.law.pf, noLimitsPf: out.sim.noLimits.pf } };
}
// H4: T+ — so luật thật với giả định bán được từ T+1
out.H4 = { lawPf: out.sim.law.pf, lawMean: out.sim.law.mean, freePf: out.sim.free.pf, freeMean: out.sim.free.mean, noLimitsPf: out.sim.noLimits.pf, preT3: summ(simRes.law._trades.filter((x) => x.entryDate < "2022-08-29")), postT2: summ(simRes.law._trades.filter((x) => x.entryDate >= "2022-08-29")) };

// H5: lô 100 — vốn 100 triệu, 5 vị thế × 20 triệu
{
  const per = 20_000_000, idle = [], cant = [];
  for (const tr of simRes.law._trades) { const px = tr.entryNominal; const lot = px * 100; if (lot > per) { cant.push(tr); continue; } const sh = Math.floor(per / lot) * 100; idle.push(1 - (sh * px) / per); }
  out.H5 = { trades: simRes.law._trades.length, meanIdlePct: r2(mean(idle) * 100), p95IdlePct: r2([...idle].sort((a, b) => a - b)[Math.floor(idle.length * 0.95)] * 100), cannotBuy: cant.length, effectOnMeanPct: r2(out.sim.law.mean * (1 - mean(idle))) };
}
// H6: số P3 đọc lại + cửa sổ này
{
  const P3 = (await import(pathToFileURL(B + "pring/validation.js").href)).PRING_VALIDATION;
  out.H6 = { p3: Object.fromEntries(["G1", "G2", "G3", "G4"].map((g) => [g, { is: P3.H1[g].is?.mean, isN: P3.H1[g].is?.n, oos: P3.H1[g].oos?.mean, oosN: P3.H1[g].oos?.n }])), p3TradesIs: P3.C?.C8_trades?.is, p3TradesOos: P3.C?.C8_trades?.oos, diag2022_24: out.H1.byGroupNet };
}
// H7: nhận dạng trễ
{
  const pairs = [], moved = [], pre = [];
  for (const r of bull) {
    const bo = boByKey.get(`${r.symbol}|${r.key}`); const u = uni.get(r.symbol);
    if (bo) { const xb = V.excessOf({ ...bo, dir: "bull" }, u, bench[20], 20); if (xb != null) pairs.push({ date: r.date, x: xb - r.x, bo: xb, cf: r.x }); }
    const S = Sof(r.symbol), e = r.t + 1;
    if (e < S.n && r.level > 0 && r.targets?.[0] > r.level) moved.push((S.O[e] / r.level - 1) / (r.targets[0] / r.level - 1));
    if (r.t >= 20) { const pr = (u.bars[r.t].close / u.bars[r.t - 20].close - 1) * 100; pre.push(pr); }
  }
  const zero = pairs.map((p) => ({ date: p.date, x: 0 }));
  const srt = [...moved].sort((a, b) => a - b);
  out.H7 = { pairs: pairs.length, breakoutEntryMean: r2(mean(pairs.map((p) => p.bo))), confirmEntryMean: r2(mean(pairs.map((p) => p.cf))), diff: diffCi(pairs.map((p) => ({ date: p.date, x: p.x })), zero),
    movedToT1Median: r2(srt[Math.floor(srt.length / 2)] * 100), movedToT1P75: r2(srt[Math.floor(srt.length * 0.75)] * 100), pre20dMedianPct: r2([...pre].sort((a, b) => a - b)[Math.floor(pre.length / 2)]),
    fwd5Gross: out.H1.h5Gross };
}
// H8: ô nhóm × chế độ × thanh khoản; BH
{
  const liq = (r) => { const u = uni.get(r.symbol); let s = 0; for (let i = r.t - 19; i <= r.t; i++) s += u.bars[i].value; return s / 20; };
  const lv = bull.map((r) => liq(r)).sort((a, b) => a - b), c1 = lv[Math.floor(lv.length / 3)], c2 = lv[Math.floor(2 * lv.length / 3)];
  const cells = new Map();
  for (const r of bull) { const k = `${r.group}|${vniMa.get(r.date) ?? "?"}|${(v => (v < c1 ? "L" : v < c2 ? "M" : "H"))(liq(r))}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(r); }
  const rows = [...cells].map(([k, rs]) => ({ k, ...st(rs), years: ["2022", "2023", "2024"].map((y) => r2(mean(rs.filter((r) => r.date.startsWith(y)).map((r) => r.x)))) }));
  const q = V.bhQ(rows.map((r) => (r.n >= 10 ? r.p : null)));
  rows.forEach((r, i) => { r.q = q[i]; });
  const regime = Object.fromEntries(["up", "down"].map((g) => [g, st(bull.filter((r) => vniMa.get(r.date) === g))]));
  out.H8 = { cells: rows.sort((a, b) => (a.q ?? 9) - (b.q ?? 9)), regime, liqCuts: [c1, c2].map((v) => r2(v / 1e9)), passing: rows.filter((r) => r.q != null && r.q < 0.1 && r.mean > 0 && r.years.filter((y) => y != null && y > 0).length >= 2).map((r) => r.k) };
}
// H9: sàn/biên và giá danh nghĩa
{
  const diffEntry = bullE.filter((e) => { const u = uni.get(e.symbol), S = Sof(e.symbol), i = e.t + 1; if (i >= S.n) return false; const eq = S.L[i] === S.H[i], ch = S.C[i] / S.C[i - 1] - 1; const a = eq && ch >= 0.065, b = eq && ch >= (bandOf(u.bars[i].floor) ?? 0.07) - 0.005; return a !== b; }).length;
  const nomOk = (e) => uni.get(e.symbol).bars[e.t].closeNominal >= 5000;
  const nomRows = bull.filter(nomOk);
  const floors = {}; for (const e of bullE) { const f = uni.get(e.symbol).bars[e.t].floor ?? "null"; floors[f] = (floors[f] ?? 0) + 1; }
  // nhảy giá điều chỉnh vượt biên + 1% (dấu hiệu dữ liệu sai) trong 20 phiên sau tín hiệu
  let jumps = 0; for (const e of bullE) { const u = uni.get(e.symbol); for (let j = e.t + 1; j <= e.t + 20 && j < u.bars.length; j++) { const b = bandOf(u.bars[j].floor) ?? 0.15; if (Math.abs(u.bars[j].close / u.bars[j - 1].close - 1) > b + 0.01) { jumps++; break; } } }
  out.H9 = { entryLimitFlagDiffers: diffEntry, pct: r2(diffEntry / bullE.length * 100), engineVsLaw: { engine: out.sim.engine, law: { n: out.sim.law.n, mean: out.sim.law.mean, pf: out.sim.law.pf } },
    nominalFilter: { kept: nomRows.length, of: bull.length, droppedPct: r2((1 - nomRows.length / bull.length) * 100), stat: st(nomRows) }, floorsAtSignal: floors, signalsWithJumpOverBand: jumps };
}
// H10: MDE (80% power, α 5% hai phía) theo SE bootstrap cụm
{
  const se = (c) => (c ? (c[1] - c[0]) / 3.92 : null);
  out.H10 = { net: { n: out.H1.net.n, clusters: out.H1.net.days, sd: r2(sd(bull.map((r) => r.x))), se: r2(se(out.H1.net.ci)), mde: r2(2.8 * se(out.H1.net.ci)) },
    byGroup: Object.fromEntries(Object.entries(out.H1.byGroupNet).map(([g, s]) => [g, { n: s.n, mean: s.mean, mde: r2(2.8 * se(s.ci)) }])),
    trades: { n: out.sim.law.n, mde: r2(2.8 * se(out.sim.law.ci)) } };
}
fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ nBull: out.nBull, H1: { gross: out.H1.gross, net: out.H1.net, placebo: out.H1.placeboNet, cal: out.H1.calendar }, sim: Object.fromEntries(Object.entries(out.sim).map(([k, v]) => [k, { n: v.n, mean: v.mean, pf: v.pf, ci: v.ci }])) }, null, 1));
