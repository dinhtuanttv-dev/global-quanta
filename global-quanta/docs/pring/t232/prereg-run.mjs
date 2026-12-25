// T-232 I16WU-r1: chạy kiểm định đặt trước (docs/pring/t231/03_PREREG_I16WU.md) — nêm tăng phá lên, khung ngày, chặng 2022–2024.
// Dùng: node prereg-run.mjs <thư mục ra>   (đọc engine ở ../../backend). Không nạp nến sau 2024-12-31. Chạy MỘT lần sau khi khoá.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const B = path.join(HERE, "../../../backend/src/market/strategies/");
const imp = (p) => import(pathToFileURL(path.join(B, p)).href);
const FX = await imp("pring/fixes.js");
const FIXES = ["I01", "I02", "I04", "I05", "I06", "I10", "I13", "I15", "WARN", "I16WU"];
FX.setPsv2Fixes(FIXES);
const ENGINE = FX.patternEngineVersion();
if (ENGINE !== "pring/P5:I01,I02,I04,I05,I06,I10,I13,I15,I16WU,WARN") throw new Error(`engine sai: ${ENGINE}`);
const V = await imp("pring/validate.js");
const { preparePattern } = await imp("pring/index.js");

const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
// I16WU_DRYRUN=1: chạy thử mã trên 2018–2021 (đã xem ở T-231 S5) để bắt lỗi trước khi khoá — KHÔNG phải kết quả kiểm định.
const DRY = process.env.I16WU_DRYRUN === "1";
const CUT = DRY ? "2021-12-31" : "2024-12-31", FROM = DRY ? "2018-01-01" : "2022-01-01", TO = CUT;
const OUT = process.argv[2] ?? HERE;
const SEED = 20261225, ITERS = 10000, H = 20, LOOKBACK = 30, MAXPOS = 10, NW_LAG = 3, MIN_N = 100;
const YEARS = DRY ? ["2018", "2019", "2020", "2021"] : ["2022", "2023", "2024"];

// ---- dữ liệu (giá ×1000 như T-046 / T-050; floor = sàn để lấy biên độ lịch sử)
const tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
const uni = new Map();
for (const s of tickers) {
  const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${s}.json`), "utf8"));
  const bars = j.rows.filter((r) => r.date <= CUT).map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value, floor: r.floor }));
  if (bars.length < 260) continue;
  const eligRaw = V.eligibility(bars);
  const val = bars.map((b) => (Number(b.value) > 0 ? Number(b.value) : b.close * b.volume)); const v20 = []; let acc = 0;
  for (let t = 0; t < bars.length; t++) { acc += val[t]; if (t >= 20) acc -= val[t - 20]; v20.push(acc / Math.min(t + 1, 20)); }
  uni.set(s, { bars, eligRaw, elig: eligRaw.map((ok, t) => ok && bars[t].date >= FROM), fwd: { [H]: V.forward(bars, H) }, v20 });
}
const bench = V.benchmark([...uni.values()], H);
const calendar = [...new Set([...uni.values()].flatMap((u) => u.bars.map((b) => b.date)))].sort();
const calIdx = new Map(calendar.map((d, i) => [d, i]));
/** Sự kiện thuộc chặng khi phiên t+h (lịch chung) còn ≤ TO. */
const inStage = (date, h) => { const i = calIdx.get(date); const end = calendar[i + h]; return date >= FROM && date <= TO && !!end && end <= TO; };

// ---- sự kiện thật: CONFIRMED, RISING_WEDGE, bull; dedup 20 phiên SAU khi lọc
const raw = [];
for (const [s, u] of uni) for (const e of V.extractEvents(s, u.bars, u.elig)) if (e.kind === "CONFIRMED") raw.push(e);
const bullDays = new Set(raw.filter((e) => e.dir === "bull").map((e) => `${e.symbol}|${e.t}`));
const real = V.dedup(raw.filter((e) => e.type === "RISING_WEDGE" && e.dir === "bull"))
  .map((e) => ({ ...e, x: V.excessOf(e, uni.get(e.symbol), bench, H), v20: uni.get(e.symbol).v20[e.t], pfOk: inStage(e.date, 61) }))
  .filter((e) => e.x != null && inStage(e.date, H));

// ---- đối chứng đà: đóng cửa ≥ đỉnh cao nhất 30 phiên trước, hai phiên liền (ngày thứ hai = sự kiện);
//      không có mô hình Pring tăng CONFIRMED trong [t−20, t]; dedup 20 phiên theo mã
const plac = [];
for (const [s, u] of uni) {
  const b = u.bars; let last = -Infinity;
  const brk = (t) => { if (t < LOOKBACK) return false; let hi = -Infinity; for (let k = t - LOOKBACK; k < t; k++) hi = Math.max(hi, b[k].high); return b[t].close >= hi; };
  for (let t = LOOKBACK + 1; t < b.length; t++) {
    if (!u.elig[t] || !brk(t) || !brk(t - 1)) continue;
    let has = false; for (let k = t - 20; k <= t; k++) if (bullDays.has(`${s}|${k}`)) { has = true; break; }
    if (has || t - last < 20) continue;
    const date = b[t].date; if (!inStage(date, H)) continue;
    const x = V.excessOf({ t, date, dir: "bull" }, u, bench, H); if (x == null) continue;
    last = t; plac.push({ symbol: s, t, date, x });
  }
}

// ---- thống kê (bootstrap khối theo tháng, như T-050)
let seed = SEED; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
const byMonth = (rows) => { const m = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!m.has(k)) m.set(k, [0, 0]); const v = m.get(k); v[0] += r.x; v[1]++; } return m; };
function oneTest(A) { const a = byMonth(A), ks = [...a.keys()].sort(), o = [];
  for (let k = 0; k < ITERS; k++) { let s = 0, n = 0; for (let j = 0; j < ks.length; j++) { const x = a.get(ks[Math.floor(rnd() * ks.length)]); s += x[0]; n += x[1]; } if (n) o.push(s / n); }
  o.sort((p, q) => p - q); return { mean: r3(mean(A.map((r) => r.x))), ci: [r3(o[Math.floor(o.length * 0.025)]), r3(o[Math.floor(o.length * 0.975)])], p: o.filter((v) => v <= 0).length / o.length, months: ks.length }; }
function diffTest(A, Bp) { const a = byMonth(A), b = byMonth(Bp), ks = [...new Set([...a.keys(), ...b.keys()])].sort(), o = [];
  for (let k = 0; k < ITERS; k++) { let sa = 0, na = 0, sb = 0, nb = 0; for (let j = 0; j < ks.length; j++) { const key = ks[Math.floor(rnd() * ks.length)]; const x = a.get(key), y = b.get(key); if (x) { sa += x[0]; na += x[1]; } if (y) { sb += y[0]; nb += y[1]; } } if (na && nb) o.push(sa / na - sb / nb); }
  o.sort((p, q) => p - q); return { diff: r3(mean(A.map((r) => r.x)) - mean(Bp.map((r) => r.x))), ci: [r3(o[Math.floor(o.length * 0.025)]), r3(o[Math.floor(o.length * 0.975)])], p: o.filter((v) => v <= 0).length / o.length, months: ks.length }; }
function holm(ps) { const ord = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]), m = ps.length, pass = new Array(m).fill(false);
  for (let k = 0; k < m; k++) { if (ord[k][0] <= 0.05 / (m - k)) pass[ord[k][1]] = true; else break; } return pass; }

// ---- mô phỏng lệnh luật VN (chép từ T-046 analyze.mjs, chế độ "law"): biên theo sàn lịch sử − 0,5 điểm, T+3 trước 29/08/2022 rồi T+2,5,
//      mua 0,25%, bán 0,35%, dừng ở failLevel, mục tiêu T1, giữ tối đa 60 phiên.
const bandOf = (f) => ({ HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 })[String(f ?? "").toUpperCase()] ?? null;
function sim(u, S, t, { stop, target }) {
  const n = S.n, e = t + 1; if (e >= n) return { skip: "OPEN" };
  const band = (i) => (bandOf(u.bars[i].floor) ?? 0.07) - 0.005;
  const locked = (i, up) => i > 0 && S.L[i] === S.H[i] && (up ? S.C[i] / S.C[i - 1] - 1 >= band(i) : S.C[i] / S.C[i - 1] - 1 <= -band(i));
  if (locked(e, true)) return { skip: "LIMIT_UP" };
  if (!(S.O[e] > stop) || Math.abs(S.O[e] / S.C[t] - 1) > 0.05) return { skip: "GAP" };
  const settle = S.date[e] < "2022-08-29" ? "T3" : "T25";
  const first = settle === "T3" ? e + 3 : e + 2;
  let exitIdx = -1, px = NaN, reason = "", breached = false;
  for (let j = e; j < n; j++) {
    if (j < first) { if (S.L[j] <= stop) breached = true; continue; }
    if (locked(j, false)) continue;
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
  return { trade: { date: S.date[t], netPct: ((px * (1 - 0.0035)) / (S.O[e] * (1 + 0.0025)) - 1) * 100, reason } };
}
const prep = new Map(); const Sof = (s) => { if (!prep.has(s)) prep.set(s, preparePattern(uni.get(s).bars)); return prep.get(s); };
function pf(rows) {
  const tr = [], skips = {};
  for (const e of rows) { if (!e.pfOk || !(e.failLevel > 0) || !(e.targets?.[0] > 0)) { skips.noLevelOrWindow = (skips.noLevelOrWindow ?? 0) + 1; continue; }
    const r = sim(uni.get(e.symbol), Sof(e.symbol), e.t, { stop: e.failLevel, target: e.targets[0] }); if (r.trade) tr.push(r.trade); else skips[r.skip] = (skips[r.skip] ?? 0) + 1; }
  const gw = tr.filter((x) => x.netPct > 0).reduce((s, x) => s + x.netPct, 0), gl = -tr.filter((x) => x.netPct <= 0).reduce((s, x) => s + x.netPct, 0);
  return { n: tr.length, pf: gl > 0 ? r3(gw / gl) : null, meanNetPct: r3(mean(tr.map((x) => x.netPct))), win: r3(tr.filter((x) => x.netPct > 0).length / (tr.length || 1) * 100),
    byReason: tr.reduce((m, x) => ({ ...m, [x.reason]: (m[x.reason] ?? 0) + 1 }), {}), skips };
}
// ---- báo cáo thêm (không phải cổng): chạm T1 / thủng mức thất bại trong 20 phiên, MFE / MAE, danh mục lịch + t Newey–West
function extra(rows) {
  let t1 = 0, fail = 0; const mfe = [], mae = [];
  for (const e of rows) { const b = uni.get(e.symbol).bars, o = b[e.t + 1]?.open; if (!o) continue; let hi = -Infinity, lo = Infinity, gotT1 = false, gotF = false;
    for (let j = e.t + 1; j <= e.t + H && j < b.length; j++) { hi = Math.max(hi, b[j].high); lo = Math.min(lo, b[j].low); if (e.targets?.[0] > 0 && b[j].high >= e.targets[0]) gotT1 = true; if (e.failLevel > 0 && b[j].close <= e.failLevel) gotF = true; }
    mfe.push((hi / o - 1) * 100); mae.push((lo / o - 1) * 100); if (gotT1) t1++; if (gotF) fail++; }
  return { t1Pct: r3((t1 / rows.length) * 100), failClosePct: r3((fail / rows.length) * 100), mfe20: r3(mean(mfe)), mae20: r3(mean(mae)) };
}
const months = []; for (const y of YEARS) for (let m = 1; m <= 12; m++) months.push(`${y}-${String(m).padStart(2, "0")}`);
function calendarSeries(rows) { const g = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
  return months.map((m) => { const z = (g.get(m) ?? []).sort((a, b) => b.v20 - a.v20 || a.symbol.localeCompare(b.symbol)).slice(0, MAXPOS); return z.length ? z.reduce((s, r) => s + r.x, 0) / z.length : 0; }); }
function nwT(series, lag = NW_LAG) { const n = series.length, m = mean(series), d = series.map((v) => v - m);
  let lr = d.reduce((s, v) => s + v * v, 0) / n; for (let l = 1; l <= lag; l++) { let g = 0; for (let t = l; t < n; t++) g += d[t] * d[t - l]; lr += 2 * (1 - l / (lag + 1)) * (g / n); }
  return r3(m / Math.sqrt(lr / n)); }

// ---- chấm
const res = { id: DRY ? "I16WU-r1-DRYRUN-2018-2021" : "I16WU-r1", engine: ENGINE, seed: SEED, iters: ITERS, cut: CUT, stage: [FROM, TO], lookback: LOOKBACK, nReal: real.length, nPlacebo: plac.length };
if (real.length < MIN_N) {
  res.verdict = "KHÔNG ĐỦ MẪU"; res.reason = `n = ${real.length} < ${MIN_N}`;
} else {
  const h1 = oneTest(real), h2 = diffTest(real, plac), [p1, p2] = holm([h1.p, h2.p]);
  const byYear = Object.fromEntries(YEARS.map((y) => { const z = real.filter((e) => e.date.startsWith(y)); return [y, { n: z.length, mean: r3(mean(z.map((e) => e.x))) }]; }));
  const placeboMean = r3(mean(plac.map((r) => r.x)));
  const P = pf(real);
  const gates = {
    g1_n: real.length >= MIN_N,
    g2_H1: p1 && h1.mean > 0,
    g3_H2: p2 && h2.diff > 0,
    g4_pf: P.pf != null && P.pf > 1,
    g5_years: Object.values(byYear).filter((v) => v.n > 0 && v.mean > 0).length >= 2,
  };
  Object.assign(res, { H1: h1, H2: { ...h2, placeboMean }, holm: { H1: p1, H2: p2 }, pf: P, byYear, gates, extra: { ...extra(real), calendarNwT: nwT(calendarSeries(real)) } });
  res.verdict = Object.values(gates).every(Boolean) ? "ĐẠT" : "KHÔNG ĐẠT";
}
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, DRY ? "dryrun-2018-2021.json" : "prereg-result.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
