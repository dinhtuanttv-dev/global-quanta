// IHS-r1 — lõi backtest THUẦN (không I/O) theo docs/ihs/05_PREREG_IHS-r1.md §4–§8.
// Mọi số trong tệp này lấy từ bản đăng ký; đổi số = bản đăng ký mới (IHS-r2).
import { detectIhs, ihsLevels, prepareIhs } from "../../src/market/strategies/ihsV1.js";

export const R1 = Object.freeze({
  phases: Object.freeze({
    dev: Object.freeze({ from: "2013-01-01", to: "2021-12-31" }),
    check: Object.freeze({ from: "2022-01-01", to: "2024-12-31" }),
    locked: Object.freeze({ from: "2025-01-01", to: null }), // null = nến cuối đã chụp
  }),
  grid: Object.freeze({
    A1: Object.freeze({ headDepthMin: 0.06, midBase: 0.05, midAtrK: 2.5 }),
    A2: Object.freeze({ headDepthMin: 0.08, midBase: 0.05, midAtrK: 2.5 }),
    A3: Object.freeze({ headDepthMin: 0.1, midBase: 0.05, midAtrK: 2.5 }),
    B1: Object.freeze({ headDepthMin: 0.06, midBase: 0.07, midAtrK: 3 }),
    B2: Object.freeze({ headDepthMin: 0.08, midBase: 0.07, midAtrK: 3 }),
    B3: Object.freeze({ headDepthMin: 0.1, midBase: 0.07, midAtrK: 3 }),
  }),
  defaultConfig: "A2",
  g7MinValue: 3e9, g7Window: 20,
  buyZone: 0.05, limitRetries: 2, limitSlack: 0.005,
  bands: Object.freeze({ HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 }), bandFallback: 0.07,
  t2Afternoon: "2022-08-29",
  timeStopMax: 180,
  costBuy: 0.0025, costSell: 0.0035, // phí 0,15% + trượt 0,1% ; phí 0,15% + trượt 0,1% + thuế 0,1%
  placeboDraws: 20, seed: 20261216, bootstrap: 10_000, nwLag: 3,
  devMinTrades: 100, tieEps: 0.0005,
  gates: Object.freeze({ checkMinTrades: 50, nwT: 2, pf: 1.2, lockedMinTrades: 30, lockedPf: 1 }),
});

// ------------------------------------------------------------------ dữ liệu

/** Kiểm tính hợp lệ §4. rows: {date, open, high, low, close, volume, value, floor}. */
export function validateRows(rows) {
  const out = [];
  let dropped = 0, last = "";
  for (const r of rows) {
    const ok = r && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date > last
      && [r.open, r.high, r.low, r.close].every((v) => Number.isFinite(v) && v > 0)
      && r.high >= Math.max(r.open, r.close) - 1e-9 && r.low <= Math.min(r.open, r.close) + 1e-9;
    if (!ok) { dropped++; continue; }
    out.push(r); last = r.date;
  }
  return { rows: out, dropped };
}

/** S của bộ dò + trường riêng của IHS-r1 (giá trị danh nghĩa, sàn). Chỉ nến ≤ `toDate`. */
export function prepareR1(rows, toDate = null) {
  const cut = toDate ? rows.filter((r) => r.date <= toDate) : rows;
  const S = prepareIhs(cut.map((r) => ({ date: r.date, open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume })));
  S.value = cut.map((r) => (Number.isFinite(r.value) ? r.value : null));
  S.floor = cut.map((r) => r.floor ?? null);
  return S;
}

const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** G7 chính xác (§5): trung vị nmValue 20 phiên kết thúc tại bo ≥ 3 tỷ; thiếu giá trị trong cửa sổ -> không đạt. */
export function g7Ok(S, bo) {
  if (bo - R1.g7Window + 1 < 0) return false;
  const v = [];
  for (let i = bo - R1.g7Window + 1; i <= bo; i++) { if (S.value[i] == null) return false; v.push(S.value[i]); }
  return median(v) >= R1.g7MinValue;
}

/** Tín hiệu §5: BREAKOUT có bo trong [from, to], G7, mỗi (mã, i_hd) một lần. */
export function findSignals(S, { cfg, from, to }) {
  const out = [], seen = new Set();
  let g7Fail = 0;
  for (let t = 1; t < S.n; t++) {
    const d = S.date[t];
    if (d < from || (to && d > to)) continue;
    const p = detectIhs(S, t, { breakoutOnly: true, cfg });
    if (!p || seen.has(p.raw.hd)) continue;
    seen.add(p.raw.hd);
    if (!g7Ok(S, t)) { g7Fail++; continue; }
    out.push({ bo: t, raw: p.raw, ihs: p.ihs });
  }
  return { signals: out, g7Fail };
}

// ------------------------------------------------------------------ giao dịch

const bandOf = (floor) => R1.bands[String(floor ?? "").toUpperCase()] ?? null;

/** Khoá trần cả phiên (§5). */
export function limitLocked(S, e) {
  const band = bandOf(S.floor[e]) ?? R1.bandFallback;
  return S.L[e] === S.H[e] && S.C[e] >= S.C[e - 1] * (1 + band - R1.limitSlack);
}

/** Mốc bán sớm nhất: trước 29/08/2022 -> mở cửa e+3; từ đó -> đóng cửa e+2. time: chỉ số + 0 (mở) / 0,5 (đóng). */
export function earliestExit(S, e) {
  return S.date[e] < R1.t2Afternoon ? { idx: e + 3, atOpen: true, time: e + 3 } : { idx: e + 2, atOpen: false, time: e + 2.5 };
}

export const netReturn = (buy, sell) => (sell * (1 - R1.costSell)) / (buy * (1 + R1.costBuy)) - 1;

/**
 * Mô phỏng một mã: tín hiệu theo thứ tự, một vị thế mở tại một thời điểm. endIdx = phiên cuối được dùng (cắt giai đoạn).
 * stopType: "type2" | "type3" | "type4".
 */
export function simulateTicker(S, signals, { stopType = "type3", endIdx = S.n - 1 } = {}) {
  const trades = [];
  const drops = { inPosition: 0, extended: 0, limitUp: 0, noData: 0 };
  let busyUntil = -1; // chỉ số phiên bán của vị thế đang mở
  for (const sig of signals) {
    const { bo, raw } = sig;
    if (bo < busyUntil) { drops.inPosition++; continue; }
    const lv = ihsLevels(S, raw, bo);
    let e = -1, why = null;
    for (let k = 0; k <= R1.limitRetries; k++) {
      const i = bo + 1 + k;
      if (i > endIdx) { why = "noData"; break; }
      if (S.O[i] > lv.trigger * (1 + R1.buyZone)) { why = "extended"; break; }
      if (limitLocked(S, i)) { why = "limitUp"; continue; }
      e = i; break;
    }
    if (e < 0) { drops[why ?? "limitUp"]++; continue; }
    const stop = lv.stops[stopType], target = lv.target;
    const hold = Math.min(2 * (bo - raw.ls), R1.timeStopMax);
    let cand = null;
    for (let i = e; i <= endIdx; i++) {
      if (S.H[i] >= target) { cand = S.O[i] >= target ? { idx: i, atOpen: true, time: i, price: S.O[i], reason: "TARGET" } : { idx: i, atOpen: false, time: i + 0.25, price: target, reason: "TARGET" }; break; }
      if (S.C[i] < stop) {
        cand = i + 1 <= endIdx ? { idx: i + 1, atOpen: true, time: i + 1, price: S.O[i + 1], reason: "STOP" } : { idx: i, atOpen: false, time: i + 0.5, price: S.C[i], reason: "FORCED" };
        break;
      }
      if (i === e + hold) { cand = { idx: i, atOpen: false, time: i + 0.5, price: S.C[i], reason: "TIME" }; break; }
      if (i === endIdx) { cand = { idx: i, atOpen: false, time: i + 0.5, price: S.C[i], reason: "FORCED" }; break; }
    }
    const ep = earliestExit(S, e);
    let tplus = false;
    if (cand.time < ep.time) {
      tplus = true;
      cand = ep.idx <= endIdx
        ? { idx: ep.idx, atOpen: ep.atOpen, time: ep.time, price: ep.atOpen ? S.O[ep.idx] : S.C[ep.idx], reason: cand.reason }
        : { idx: endIdx, atOpen: false, time: endIdx + 0.5, price: S.C[endIdx], reason: "FORCED" };
    }
    trades.push({
      bo, boDate: S.date[bo], e, entryDate: S.date[e], entry: S.O[e], x: cand.idx, exitDate: S.date[cand.idx], exitAtOpen: cand.atOpen, exit: cand.price,
      reason: cand.reason, tplus, r: netReturn(S.O[e], cand.price), stopType, stop, target, trigger: lv.trigger,
      kind: sig.ihs.kind, variant: sig.ihs.variant, slopeRatio: raw.slopeRatio, volRatio: sig.ihs.breakout?.volRatio ?? null, hd: raw.hd, ls: raw.ls,
    });
    busyUntil = cand.idx;
  }
  return { trades, drops };
}

// ------------------------------------------------------------------ chỉ số + lợi suất vượt

/** idx: Map ngày -> giá đóng cửa VN-Index. b từ C_idx[e−1] tới C_idx[x] (bán đóng cửa / trong phiên) hoặc C_idx[x−1] (bán mở cửa). */
export function attachIndex(S, trades, idx) {
  const out = [];
  let noIndex = 0;
  for (const t of trades) {
    const a = idx.get(S.date[t.e - 1]), z = idx.get(S.date[t.exitAtOpen ? t.x - 1 : t.x]);
    if (!(a > 0 && z > 0)) { noIndex++; continue; }
    out.push({ ...t, b: z / a - 1, xs: t.r - (z / a - 1) });
  }
  return { trades: out, noIndex };
}

/** Lợi suất vượt theo ngày của một lệnh (§6 danh mục theo lịch): [{date, ex}]. */
export function dailyExcess(S, t, idx) {
  const out = [];
  const ir = (d) => { const a = idx.get(S.date[d - 1]), b = idx.get(S.date[d]); return a > 0 && b > 0 ? b / a - 1 : 0; };
  for (let d = t.e; d <= t.x; d++) {
    let s;
    if (d === t.e && d === t.x) s = (t.exit * (1 - R1.costSell)) / (t.entry * (1 + R1.costBuy)) - 1;
    else if (d === t.e) s = S.C[d] / (t.entry * (1 + R1.costBuy)) - 1;
    else if (d === t.x) s = (t.exit * (1 - R1.costSell)) / S.C[d - 1] - 1;
    else s = S.C[d] / S.C[d - 1] - 1;
    const i = d === t.x && t.exitAtOpen ? 0 : ir(d);
    out.push({ date: S.date[d], ex: s - i });
  }
  return out;
}

// ------------------------------------------------------------------ thống kê

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/** t Newey–West (Bartlett) cho trung bình chuỗi. */
export function neweyWestT(xs, lag = R1.nwLag) {
  const n = xs.length;
  if (n < 3) return null;
  const m = mean(xs), e = xs.map((x) => x - m);
  let s = e.reduce((a, x) => a + x * x, 0) / n;
  for (let l = 1; l <= Math.min(lag, n - 1); l++) {
    let g = 0; for (let i = l; i < n; i++) g += e[i] * e[i - l];
    s += 2 * (1 - l / (lag + 1)) * (g / n);
  }
  return s > 0 ? m / Math.sqrt(s / n) : null;
}

/** Danh mục theo lịch: trung bình lợi suất vượt ngày của các lệnh đang mở -> nhân dồn theo tháng. */
export function calendarPortfolio(dailyLists) {
  const byDate = new Map();
  for (const list of dailyLists) for (const { date, ex } of list) { const v = byDate.get(date) ?? []; v.push(ex); byDate.set(date, v); }
  const byMonth = new Map();
  for (const d of [...byDate.keys()].sort()) { const m = d.slice(0, 7); byMonth.set(m, (byMonth.get(m) ?? 1) * (1 + mean(byDate.get(d)))); }
  const months = [...byMonth.entries()].map(([m, g]) => ({ month: m, ex: g - 1 }));
  const xs = months.map((x) => x.ex);
  return { months: months.length, meanMonthly: mean(xs), nwT: neweyWestT(xs), series: months };
}

export function profitFactor(rs) {
  const pos = rs.filter((r) => r > 0).reduce((a, r) => a + r, 0), neg = -rs.filter((r) => r < 0).reduce((a, r) => a + r, 0);
  return neg > 0 ? pos / neg : pos > 0 ? Infinity : null;
}

/**
 * Giả dược §6: mỗi lệnh thật 20 ngày vào ngẫu nhiên trên cùng mã, cùng giai đoạn, giữ h = max(3, x − e (+1 nếu bán đóng cửa)) phiên,
 * mua O[e'], bán O[e'+h]. Trả danh sách theo lệnh để bootstrap theo cụm tháng.
 */
export function placeboFor(S, t, idx, { from, to, endIdx, rng }) {
  const h = Math.max(3, t.x - t.e + (t.exitAtOpen ? 0 : 1));
  const cands = [];
  for (let i = 1; i + h <= endIdx; i++) { const d = S.date[i]; if (d >= from && (!to || d <= to)) cands.push(i); }
  const xs = [];
  if (!cands.length) return { xs, h };
  for (let k = 0; k < R1.placeboDraws; k++) {
    const e = cands[Math.floor(rng() * cands.length)];
    const a = idx.get(S.date[e - 1]), z = idx.get(S.date[e + h - 1]);
    if (!(a > 0 && z > 0)) continue;
    xs.push(netReturn(S.O[e], S.O[e + h]) - (z / a - 1));
  }
  return { xs, h };
}

/**
 * Bootstrap theo cụm tháng vào lệnh. units: [{month, real: number[], placebo: number[]}]; stat(units) -> số.
 * Trả phân vị 2,5 / 97,5 và tỉ lệ ≤ 0 / ≥ 0 (cho p hai phía).
 */
export function clusterBootstrap(units, stat, { B = R1.bootstrap, seed = R1.seed } = {}) {
  const rng = mulberry32(seed), n = units.length, vals = [];
  if (!n) return null;
  for (let b = 0; b < B; b++) {
    const pick = [];
    for (let i = 0; i < n; i++) pick.push(units[Math.floor(rng() * n)]);
    const v = stat(pick);
    if (Number.isFinite(v)) vals.push(v);
  }
  vals.sort((a, b) => a - b);
  const q = (p) => vals[Math.min(vals.length - 1, Math.max(0, Math.floor(p * vals.length)))];
  const le = vals.filter((v) => v <= 0).length / vals.length, ge = vals.filter((v) => v >= 0).length / vals.length;
  return { lo: q(0.025), hi: q(0.975), p2: Math.min(1, 2 * Math.min(le, ge)), B: vals.length };
}

export function holm(ps) {
  const order = ps.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p), adj = new Array(ps.length);
  let run = 0;
  order.forEach(({ p, i }, k) => { run = Math.max(run, Math.min(1, (ps.length - k) * p)); adj[i] = run; });
  return adj;
}

// ------------------------------------------------------------------ quyết định

/** §7: chọn tổ hợp trên bộ phát triển. results: {[id]: {n, meanXs}}. */
export function selectConfig(results) {
  const ok = Object.entries(results).filter(([, r]) => r.n >= R1.devMinTrades && Number.isFinite(r.meanXs));
  if (!ok.length) return { selected: null, stop: "Không tổ hợp nào đủ 100 lệnh." };
  const best = Math.max(...ok.map(([, r]) => r.meanXs));
  const tied = ok.filter(([, r]) => best - r.meanXs < R1.tieEps);
  const pick = tied.find(([id]) => id === R1.defaultConfig) ?? tied.sort((a, b) => b[1].n - a[1].n || a[0].localeCompare(b[0]))[0];
  if (!(pick[1].meanXs > 0)) return { selected: pick[0], stop: "Tổ hợp được chọn có trung bình lợi suất vượt ≤ 0 → KHÔNG ĐẠT (bộ phát triển), không chạy bộ kiểm tra." };
  return { selected: pick[0], stop: null };
}

/** §8 cổng bộ kiểm tra. */
export function checkVerdict(m) {
  const g = R1.gates;
  const a = m.n >= g.checkMinTrades;
  const b = m.meanXs > 0 && m.calendar.meanMonthly > 0 && (m.calendar.nwT ?? -Infinity) >= g.nwT;
  const c = m.placebo.diff > 0 && m.placebo.ci && m.placebo.ci.lo > 0;
  const d = (m.pf ?? 0) >= g.pf;
  const verdict = !a ? "CHƯA ĐỦ MẪU" : a && b && c && d ? "ĐẠT" : "KHÔNG ĐẠT";
  return { verdict, gates: { a, b, c, d } };
}

/** §9 cổng bộ khoá. */
export function lockedVerdict(m) {
  const g = R1.gates;
  if (m.n < g.lockedMinTrades) return { verdict: "CHƯA ĐỦ MẪU", gates: { n: false } };
  const gates = { n: true, xs: m.meanXs > 0, placebo: m.placebo.diff > 0, pf: (m.pf ?? 0) >= g.lockedPf };
  return { verdict: Object.values(gates).every(Boolean) ? "ĐẠT" : "KHÔNG ĐẠT", gates };
}

// ------------------------------------------------------------------ chạy một giai đoạn

/** Khoảng ngày của giai đoạn; `lastDate` = nến cuối đã chụp (cho bộ khoá). */
export function phaseRange(phase, lastDate) {
  const p = R1.phases[phase];
  if (!p) throw new Error(`Giai đoạn lạ: ${phase}`);
  return { from: p.from, to: p.to ?? lastDate };
}

function tradeSet(series, { cfg, from, to, stopType }) {
  const all = [], counts = { signals: 0, g7Fail: 0, inPosition: 0, extended: 0, limitUp: 0, noData: 0, noIndex: 0, tickers: 0 };
  for (const s of series) {
    const { signals, g7Fail } = findSignals(s.S, { cfg, from, to });
    counts.signals += signals.length; counts.g7Fail += g7Fail;
    const { trades, drops } = simulateTicker(s.S, signals, { stopType, endIdx: s.S.n - 1 });
    for (const k of Object.keys(drops)) counts[k] += drops[k];
    const { trades: tr, noIndex } = attachIndex(s.S, trades, s.idx);
    counts.noIndex += noIndex;
    if (signals.length) counts.tickers++;
    for (const t of tr) all.push({ ...t, ticker: s.ticker, s });
  }
  all.sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.ticker.localeCompare(b.ticker));
  return { trades: all, counts };
}

const groupBy = (xs, f) => xs.reduce((m, x) => { const k = f(x); (m[k] ??= []).push(x); return m; }, {});
function describe(trades) {
  const rs = trades.map((t) => t.r), xs = trades.map((t) => t.xs);
  return {
    n: trades.length, meanR: mean(rs), medianR: rs.length ? median(rs) : null, meanXs: mean(xs), winRate: rs.length ? rs.filter((r) => r > 0).length / rs.length : null,
    pf: profitFactor(rs), meanHold: mean(trades.map((t) => t.x - t.e)),
  };
}

/**
 * Chạy một tổ hợp trên một giai đoạn. series: [{ticker, S (đã cắt tới cuối giai đoạn), idx: Map}].
 * full = true: thêm danh mục theo lịch, giả dược, bootstrap, giả thuyết phụ (bộ kiểm tra / khoá).
 */
export function runPhase(series, { phase, lastDate, cfgId, full = false, B = R1.bootstrap }) {
  const { from, to } = phaseRange(phase, lastDate);
  const cfg = R1.grid[cfgId];
  if (!cfg) throw new Error(`Tổ hợp lạ: ${cfgId}`);
  const main = tradeSet(series, { cfg, from, to, stopType: "type3" });
  const T = main.trades;
  const out = {
    phase, from, to, config: cfgId, cfg, counts: main.counts, ...describe(T),
    reasons: Object.fromEntries(Object.entries(groupBy(T, (t) => t.reason)).map(([k, v]) => [k, v.length])),
    tplus: T.filter((t) => t.tplus).length,
    byYear: Object.fromEntries(Object.entries(groupBy(T, (t) => t.entryDate.slice(0, 4))).map(([k, v]) => [k, describe(v)])),
    byKind: Object.fromEntries(Object.entries(groupBy(T, (t) => t.kind)).map(([k, v]) => [k, describe(v)])),
    byVariant: Object.fromEntries(Object.entries(groupBy(T, (t) => t.variant)).map(([k, v]) => [k, describe(v)])),
  };
  if (!full) return { ...out, trades: T.map(strip) };

  // danh mục theo lịch
  out.calendar = calendarPortfolio(T.map((t) => dailyExcess(t.s.S, t, t.s.idx)));
  delete out.calendar.series;
  // giả dược + bootstrap theo cụm tháng vào lệnh
  const rng = mulberry32(R1.seed);
  const unitsMap = new Map();
  let placeboAll = [];
  for (const t of T) {
    const pl = placeboFor(t.s.S, t, t.s.idx, { from, to, endIdx: t.s.S.n - 1, rng });
    placeboAll = placeboAll.concat(pl.xs);
    const m = t.entryDate.slice(0, 7), u = unitsMap.get(m) ?? { month: m, real: [], placebo: [], tags: [] };
    u.real.push(t.xs); u.placebo.push(...pl.xs); u.tags.push(t);
    unitsMap.set(m, u);
  }
  const units = [...unitsMap.values()];
  const diffStat = (us) => { const r = us.flatMap((u) => u.real), p = us.flatMap((u) => u.placebo); return r.length && p.length ? mean(r) - mean(p) : NaN; };
  out.placebo = { n: placeboAll.length, meanXs: mean(placeboAll), diff: diffStat(units), ci: clusterBootstrap(units, diffStat, { B }) };

  // giả thuyết phụ (§1): hiệu hai nhóm, bootstrap theo cụm tháng, Holm
  const groupDiff = (pa, pb) => (us) => { const a = us.flatMap((u) => u.tags.filter(pa).map((t) => t.xs)), b = us.flatMap((u) => u.tags.filter(pb).map((t) => t.xs)); return a.length && b.length ? mean(a) - mean(b) : NaN; };
  const tests = {
    H2: { label: "Tiếp diễn − Đáy", f: groupDiff((t) => t.kind === "CONTINUATION", (t) => t.kind === "BOTTOM") },
    H5: { label: "Đường cổ ngang/dốc lên − dốc xuống", f: groupDiff((t) => t.slopeRatio >= 0, (t) => t.slopeRatio < 0) },
    H8: { label: "KL phá vỡ ≥ 1,5× − < 1,5×", f: groupDiff((t) => t.volRatio != null && t.volRatio >= 1.5, (t) => t.volRatio != null && t.volRatio < 1.5) },
  };
  // H3: chạy lại với dừng lỗ loại 2 và 4; so loại 3 với loại tốt hơn trong hai loại kia (cùng cụm tháng)
  const alt = { type2: tradeSet(series, { cfg, from, to, stopType: "type2" }).trades, type4: tradeSet(series, { cfg, from, to, stopType: "type4" }).trades };
  const altMean = Object.fromEntries(Object.entries(alt).map(([k, v]) => [k, mean(v.map((t) => t.xs))]));
  const rival = (altMean.type2 ?? -Infinity) >= (altMean.type4 ?? -Infinity) ? "type2" : "type4";
  const byMonth = (ts) => groupBy(ts, (t) => t.entryDate.slice(0, 7));
  const m3 = byMonth(T), mR = byMonth(alt[rival]);
  const months = [...new Set([...Object.keys(m3), ...Object.keys(mR)])].map((m) => ({ month: m, a: (m3[m] ?? []).map((t) => t.xs), b: (mR[m] ?? []).map((t) => t.xs) }));
  const h3Stat = (us) => { const a = us.flatMap((u) => u.a), b = us.flatMap((u) => u.b); return a.length && b.length ? mean(a) - mean(b) : NaN; };
  const sec = {};
  for (const [k, { label, f }] of Object.entries(tests)) sec[k] = { label, diff: f(units), boot: clusterBootstrap(units, f, { B }) };
  sec.H3 = { label: `Dừng lỗ loại 3 − ${rival === "type2" ? "loại 2" : "loại 4"}`, diff: h3Stat(months), boot: clusterBootstrap(months, h3Stat, { B }), alt: Object.fromEntries(Object.entries(alt).map(([k, v]) => [k, describe(v)])) };
  const keys = ["H2", "H3", "H5", "H8"], adj = holm(keys.map((k) => sec[k].boot?.p2 ?? 1));
  keys.forEach((k, i) => { sec[k].pHolm = adj[i]; sec[k].supported = adj[i] < 0.05 && sec[k].diff > 0; });
  out.secondary = sec;
  return { ...out, trades: T.map(strip) };
}

function strip(t) {
  const { s, ...rest } = t;
  return rest;
}
