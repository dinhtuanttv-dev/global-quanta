// T-235 · đo MÔ TẢ "Bản tin tổng hợp" — nhãn Tầng 1 gộp từ các nhóm độc lập. Mô tả, chưa kiểm định.
// Chỉ nến ≤ 2021-12-31 (bộ phát triển, chặng 2018–2021). Engine nạp NGUYÊN BẢN từ repo (esbuild bundle ra thư mục tạm).
//
// ===================== LUẬT CHỐT TRƯỚC KHI CHẠY (không đổi sau khi xem kết quả) =====================
// Mẫu: lịch phiên chung, lấy mỗi 5 phiên (chỉ số lịch % 5 == 0), ngày trong [2018-01-01, 2021-12-31] và ngày t+20 phiên ≤ 2021-12-31;
//      mã có nến tại ngày đó và đủ điều kiện V.eligibility (≥260 nến, giá ≥ 5.000đ, GTGD TB20 ≥ 5 tỷ).
// Nhóm CẤU TRÚC (MTF v3, analyze3 → context3At(a,t).D.stage — khung Ngày): S2 → tăng; S4 → giảm; S1/S3/NA → trung tính.
//      analyze3 khai báo nhân quả (EMA/SMA/ATR một chiều, sóng dùng confirmedIndex) — kiểm chứng bằng so sánh chuỗi cắt tại t (PIT_CHECK).
// Nhóm GIAI ĐOẠN (Wyckoff Pro, wyckoffProScreen(bars[0..t]) — engine mặc định WY_SCREEN_ENGINE, khung Ngày .D):
//      status ≠ "failed" và side "long" (accumulation / re-accumulation) → tăng; side "short" (distribution / re-distribution) → giảm;
//      side null / không có cấu trúc / status "failed" → trung tính.
// Nhóm ĐỘNG LƯỢNG–KL (thay dòng tiền vì không có dữ liệu khối ngoại): EMA50 ngày của MTF v3 (a.D.r.ema50[t]); KL20/KL60 = TB khối lượng
//      20 phiên / TB 60 phiên tới t. close > EMA50 và KL20/KL60 ≥ 1 → tăng; close < EMA50 và KL20/KL60 ≥ 1 → giảm; còn lại → trung tính.
// Nhóm MÔ HÌNH (Pattern Scanner): KHÔNG dùng (bỏ để giữ thời gian chạy; ghi trong báo cáo).
// Nhãn Tầng 1: Thuận tăng = ≥2 nhóm tăng và 0 nhóm giảm; Thuận giảm = ≥2 nhóm giảm và 0 nhóm tăng; Mâu thuẫn = có cả tăng và giảm;
//      Chưa rõ = còn lại (0 hoặc 1 nhóm có hướng).
// Kết quả y = lợi suất vượt chuẩn T+20 (%) = (đóng t+20 / mở t+1 − 1) − TB cùng ngày của tập mã đủ điều kiện (V.forward, V.benchmark),
//      KHÔNG trừ phí, không đổi dấu theo nhãn.
// KTC 95%: (a) bootstrap khối THÁNG (chính, vì cửa sổ 20 phiên của các mẫu cách 5 phiên chồng nhau), (b) bootstrap cụm ngày
//      vnBacktest.bootstrapCi (như V.stat). SEED cố định.
// =====================================================================================================
// Dùng: node measure.mjs <thư mục ra> [số mã tối đa — lấy mẫu ngẫu nhiên có seed]
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";

const ROOT = "C:/Users/HP/gq-quant-rb/global-quanta/";
const req = createRequire(path.join(ROOT, "package.json"));
const { build } = req("esbuild");
const B = path.join(ROOT, "backend/src/market/strategies/");
const imp = (p) => import(pathToFileURL(path.join(B, p)).href);
const V = await imp("pring/validate.js");
const { bootstrapCi } = await imp("vnBacktest.js");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "t235-bt-"));
const entry = path.join(tmp, "entry.ts");
fs.writeFileSync(entry, `export { analyze3, context3At } from ${JSON.stringify(path.join(ROOT, "src/lib/quant-core/mtf3/index.ts").replace(/\\/g, "/"))};
export { wyckoffProScreen, WY_SCREEN_ENGINE, WY_SCREEN_VERSION } from ${JSON.stringify(path.join(ROOT, "src/lib/quant-core/wyckoffPro/screen.ts").replace(/\\/g, "/"))};
export { MTF3_VERSION } from ${JSON.stringify(path.join(ROOT, "src/lib/quant-core/mtf3/version.ts").replace(/\\/g, "/"))};`);
const out = path.join(tmp, "eng.mjs");
await build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const E = await import(pathToFileURL(out).href);
fs.rmSync(tmp, { recursive: true, force: true });

const SNAP = "C:/Users/HP/ihs-r1-data/snap-2026-12-15-v2";
const CUT = "2021-12-31", FROM = "2018-01-01", TO = CUT, H = 20, STEP = 5, SEED = 20261225, ITERS = 2000;
const YEARS = ["2018", "2019", "2020", "2021"];
const OUT = process.argv[2] ?? ".";
const MAXSYM = process.argv[3] ? Number(process.argv[3]) : Infinity;
const t0 = Date.now();

let seed = SEED; const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---- dữ liệu (giá ×1000 như R5); KHÔNG nạp nến sau CUT
let tickers = JSON.parse(fs.readFileSync(path.join(SNAP, "universe.json"), "utf8")).tickers;
if (Number.isFinite(MAXSYM) && tickers.length > MAXSYM) { const a = [...tickers]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } tickers = a.slice(0, MAXSYM).sort(); }
const uni = new Map();
for (const s of tickers) {
  const j = JSON.parse(fs.readFileSync(path.join(SNAP, "stocks", `${s}.json`), "utf8"));
  const bars = j.rows.filter((r) => r.date <= CUT).map((r) => ({ date: r.date, open: r.open * 1000, high: r.high * 1000, low: r.low * 1000, close: r.close * 1000, volume: r.volume, value: r.value, floor: r.floor }));
  if (bars.length < 260) continue;
  const eligRaw = V.eligibility(bars);
  uni.set(s, { bars, elig: eligRaw.map((ok, t) => ok && bars[t].date >= FROM), fwd: { [H]: V.forward(bars, H) } });
}
const maxDate = Math.max(...[...uni.values()].map((u) => Date.parse(u.bars[u.bars.length - 1].date)));
if (new Date(maxDate).toISOString().slice(0, 10) > CUT) throw new Error("lọt nến sau CUT");
const bench = V.benchmark([...uni.values()], H);
const calendar = [...new Set([...uni.values()].flatMap((u) => u.bars.map((b) => b.date)))].sort();
const calIdx = new Map(calendar.map((d, i) => [d, i]));
const inStage = (date) => { const i = calIdx.get(date); const end = calendar[i + H]; return date >= FROM && date <= TO && !!end && end <= TO; };
const isSample = (date) => calIdx.get(date) % STEP === 0 && inStage(date);

// ---- ánh xạ nhóm (xem LUẬT CHỐT)
const mapStruct = (stage) => (stage === "S2" ? 1 : stage === "S4" ? -1 : 0);
const mapWy = (scr) => { const f = scr?.D; if (!f || f.status === "failed") return 0; return f.side === "long" ? 1 : f.side === "short" ? -1 : 0; };
const label = (g) => { const up = g.filter((v) => v > 0).length, dn = g.filter((v) => v < 0).length; return up && dn ? "Mâu thuẫn" : up >= 2 ? "Thuận tăng" : dn >= 2 ? "Thuận giảm" : "Chưa rõ"; };
const LABELS = ["Thuận tăng", "Thuận giảm", "Mâu thuẫn", "Chưa rõ"];

// ---- quan sát
const obs = []; const pit = { checked: 0, mismatch: 0, examples: [] };
let wyMs = 0, mtfMs = 0, nSym = 0;
for (const [s, u] of uni) {
  const { bars } = u, n = bars.length;
  let tt = Date.now();
  const a = E.analyze3(bars);
  mtfMs += Date.now() - tt;
  const vol = bars.map((b) => Number(b.volume) || 0), cs = [0]; for (const v of vol) cs.push(cs[cs.length - 1] + v);
  const avg = (t, k) => (t + 1 >= k ? (cs[t + 1] - cs[t + 1 - k]) / k : NaN);
  const idx = [];
  for (let t = 0; t < n; t++) if (u.elig[t] && isSample(bars[t].date) && Number.isFinite(u.fwd[H][t]) && bench.has(bars[t].date)) idx.push(t);
  if (!idx.length) continue;
  nSym++;
  // kiểm điểm-tại-thời-điểm của analyze3 trên 3 ngày mỗi mã (đầu / giữa / cuối mẫu): chuỗi cắt tại t phải cho cùng stage & Dow
  for (const t of [idx[0], idx[Math.floor(idx.length / 2)], idx[idx.length - 1]]) {
    const cut = E.context3At(E.analyze3(bars.slice(0, t + 1)), t).D, full = E.context3At(a, t).D;
    pit.checked++;
    if (cut.stage !== full.stage || cut.dow !== full.dow || Math.abs(a.D.r.ema50[t] - E.analyze3(bars.slice(0, t + 1)).D.r.ema50[t]) > 1e-9) { pit.mismatch++; if (pit.examples.length < 10) pit.examples.push({ s, date: bars[t].date, cut: cut.stage, full: full.stage }); }
  }
  for (const t of idx) {
    const st = a.D.stage.stage[t];
    tt = Date.now();
    const scr = E.wyckoffProScreen(bars.slice(0, t + 1));
    wyMs += Date.now() - tt;
    const e50 = a.D.r.ema50[t], c = bars[t].close, vr = avg(t, 20) / avg(t, 60);
    const mom = !Number.isFinite(e50) || !Number.isFinite(vr) ? 0 : vr >= 1 && c > e50 ? 1 : vr >= 1 && c < e50 ? -1 : 0;
    const g = [mapStruct(st), mapWy(scr), mom];
    const x = (u.fwd[H][t] - bench.get(bars[t].date)) * 100;
    obs.push({ symbol: s, date: bars[t].date, ci: calIdx.get(bars[t].date), g, lab: label(g), x, stage: st, wy: scr?.D ? `${scr.D.kind}|${scr.D.status}` : "none" });
  }
  if (nSym % 25 === 0) console.error(`${nSym} mã, ${obs.length} quan sát, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
}

// ---- thống kê
const r3 = (v) => (Number.isFinite(v) ? Math.round(v * 1000) / 1000 : null);
const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : NaN);
const median = (a) => { if (!a.length) return null; const s = [...a].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
const byMonth = (rows) => { const m = new Map(); for (const r of rows) { const k = r.date.slice(0, 7); if (!m.has(k)) m.set(k, [0, 0]); const v = m.get(k); v[0] += r.x; v[1]++; } return m; };
function meanCi(rows) { const a = byMonth(rows), ks = [...a.keys()], o = []; if (ks.length < 3) return null;
  for (let k = 0; k < ITERS; k++) { let s = 0, n = 0; for (let j = 0; j < ks.length; j++) { const v = a.get(ks[Math.floor(rnd() * ks.length)]); s += v[0]; n += v[1]; } o.push(s / n); }
  o.sort((p, q) => p - q); return [r3(o[Math.floor(o.length * 0.025)]), r3(o[Math.floor(o.length * 0.975)])]; }
function diffTest(A, Bp) { if (!A.length || !Bp.length) return null; const a = byMonth(A), b = byMonth(Bp), ks = [...new Set([...a.keys(), ...b.keys()])].sort(), o = [];
  for (let k = 0; k < ITERS; k++) { let sa = 0, na = 0, sb = 0, nb = 0; for (let j = 0; j < ks.length; j++) { const key = ks[Math.floor(rnd() * ks.length)]; const x = a.get(key), y = b.get(key); if (x) { sa += x[0]; na += x[1]; } if (y) { sb += y[0]; nb += y[1]; } } if (na && nb) o.push(sa / na - sb / nb); }
  o.sort((p, q) => p - q); return { diff: r3(mean(A.map((r) => r.x)) - mean(Bp.map((r) => r.x))), ci95Month: [r3(o[Math.floor(o.length * 0.025)]), r3(o[Math.floor(o.length * 0.975)])], months: ks.length }; }
const desc = (rows) => { if (!rows.length) return { n: 0 }; const xs = rows.map((r) => r.x); const bc = bootstrapCi(rows.map((r) => ({ entryDate: r.date, netPct: r.x })), { iters: ITERS, seed: 7 });
  return { n: rows.length, meanX: r3(mean(xs)), medianX: r3(median(xs)), posPct: r3((xs.filter((v) => v > 0).length / xs.length) * 100), ci95Month: meanCi(rows), ci95DayCluster: bc?.mean ?? null }; };
const block = (rows) => {
  const by = Object.fromEntries(LABELS.map((l) => [l, desc(rows.filter((r) => r.lab === l))]));
  const freq = Object.fromEntries(LABELS.map((l) => [l, r3((rows.filter((r) => r.lab === l).length / (rows.length || 1)) * 100)]));
  return { n: rows.length, freqPct: freq, byLabel: by, upMinusDown: diffTest(rows.filter((r) => r.lab === "Thuận tăng"), rows.filter((r) => r.lab === "Thuận giảm")) };
};

// flip rate + thời gian giữ nhãn (theo mã, hai mẫu liên tiếp trên lịch = cách đúng STEP phiên)
let pairs = 0, flips = 0; const runs = Object.fromEntries(LABELS.map((l) => [l, []])); const groupFlip = [0, 0, 0];
const bySym = new Map(); for (const o of obs) { if (!bySym.has(o.symbol)) bySym.set(o.symbol, []); bySym.get(o.symbol).push(o); }
for (const arr of bySym.values()) {
  arr.sort((p, q) => p.ci - q.ci);
  let run = 1;
  for (let i = 1; i <= arr.length; i++) {
    const cont = i < arr.length && arr[i].ci - arr[i - 1].ci === STEP;
    if (cont) { pairs++; if (arr[i].lab !== arr[i - 1].lab) flips++; for (let k = 0; k < 3; k++) if (arr[i].g[k] !== arr[i - 1].g[k]) groupFlip[k]++; }
    if (cont && arr[i].lab === arr[i - 1].lab) run++;
    else { runs[arr[i - 1].lab].push(run * STEP); run = 1; }
  }
}
const allRuns = Object.values(runs).flat();

// số nhóm đồng thuận (có hướng, không mâu thuẫn): k = số nhóm cùng chiều khi nhóm ngược chiều = 0
const agree = {};
for (const o of obs) { const up = o.g.filter((v) => v > 0).length, dn = o.g.filter((v) => v < 0).length; const k = up && dn ? "Mâu thuẫn" : up ? `tăng ${up}` : dn ? `giảm ${dn}` : "0 (cả 3 trung tính)"; (agree[k] ??= []).push(o); }
const agreeOut = Object.fromEntries(Object.entries(agree).sort().map(([k, v]) => [k, desc(v)]));
// gộp có hướng: y = +x nếu nghiêng tăng, −x nếu nghiêng giảm (để so với T-047 "hợp lưu ≥2 engine")
const dirRows = (k) => obs.filter((o) => { const up = o.g.filter((v) => v > 0).length, dn = o.g.filter((v) => v < 0).length; return !(up && dn) && Math.max(up, dn) === k; }).map((o) => ({ ...o, x: o.g.some((v) => v > 0) ? o.x : -o.x }));
const directional = { k1: desc(dirRows(1)), k2: desc(dirRows(2)), k3: desc(dirRows(3)), k2plus: desc([...dirRows(2), ...dirRows(3)]) };

// từng nhóm riêng: tăng vs giảm
const perGroup = ["CẤU TRÚC", "GIAI ĐOẠN", "ĐỘNG LƯỢNG–KL"].map((name, k) => ({ name, up: desc(obs.filter((o) => o.g[k] > 0)), down: desc(obs.filter((o) => o.g[k] < 0)), neutral: desc(obs.filter((o) => o.g[k] === 0)), upMinusDown: diffTest(obs.filter((o) => o.g[k] > 0), obs.filter((o) => o.g[k] < 0)) }));
// tương quan dấu giữa các nhóm (độ độc lập)
const corr = (i, j) => { const a = obs.map((o) => o.g[i]), b = obs.map((o) => o.g[j]); const ma = mean(a), mb = mean(b); let s = 0, sa = 0, sb = 0; for (let k = 0; k < a.length; k++) { s += (a[k] - ma) * (b[k] - mb); sa += (a[k] - ma) ** 2; sb += (b[k] - mb) ** 2; } return r3(s / Math.sqrt(sa * sb)); };

const res = {
  id: "T-235-BT", label: "Mô tả, chưa kiểm định", cut: CUT, stage: [FROM, TO], horizon: H, step: STEP, seed: SEED, iters: ITERS,
  engines: { mtf3: E.MTF3_VERSION, wyScreen: E.WY_SCREEN_VERSION, wyEngine: E.WY_SCREEN_ENGINE },
  rules: "xem đầu measure.mjs (LUẬT CHỐT)",
  cost: { seconds: Math.round((Date.now() - t0) / 1000), wyckoffSec: Math.round(wyMs / 1000), mtfSec: Math.round(mtfMs / 1000), symbolsLoaded: uni.size, symbolsWithObs: nSym, observations: obs.length, sampledSymbols: Number.isFinite(MAXSYM) ? MAXSYM : null },
  pitCheck: pit,
  all: block(obs),
  byYear: Object.fromEntries(YEARS.map((y) => [y, block(obs.filter((o) => o.date.startsWith(y)))])),
  flip: { pairs, flipRatePct: r3((flips / (pairs || 1)) * 100), groupFlipPct: groupFlip.map((v) => r3((v / (pairs || 1)) * 100)), medianHoldSessions: median(allRuns), medianHoldByLabel: Object.fromEntries(LABELS.map((l) => [l, median(runs[l])])), runs: allRuns.length },
  agreement: agreeOut, directional, perGroup,
  groupCorr: { struct_wy: corr(0, 1), struct_mom: corr(0, 2), wy_mom: corr(1, 2) },
  groupDist: ["CẤU TRÚC", "GIAI ĐOẠN", "ĐỘNG LƯỢNG–KL"].map((name, k) => ({ name, upPct: r3(obs.filter((o) => o.g[k] > 0).length / obs.length * 100), downPct: r3(obs.filter((o) => o.g[k] < 0).length / obs.length * 100) })),
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "result.json"), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ cost: res.cost, pit: res.pitCheck, freq: res.all.freqPct }, null, 1));
