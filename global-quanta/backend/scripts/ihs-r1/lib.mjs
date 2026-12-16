// IHS-r1 — lõi backtest THUẦN (không I/O) theo docs/ihs/05_PREREG_IHS-r1.md §4–§8 và Phụ lục A (quy ước triển khai, T-034).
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
  universeSize: 267,
  g7MinValue: 3e9, g7Window: 20,
  buyZone: 0.05, limitRetries: 2, limitSlack: 0.005,
  bands: Object.freeze({ HOSE: 0.07, HNX: 0.1, UPCOM: 0.15 }), bandFallback: 0.07,
  t2Afternoon: "2022-08-29",
  timeStopMax: 180,
  volWindow: 50, volSplit: 1.5,
  costBuy: 0.0025, costSell: 0.0035, // phí 0,15% + trượt 0,1% ; phí 0,15% + trượt 0,1% + thuế 0,1%
  placeboDraws: 20, seed: 20261216, bootstrap: 10_000, nwLag: 3,
  devMinTrades: 100, tieEps: 0.0005,
  gates: Object.freeze({ checkMinTrades: 50, nwT: 2, pf: 1.2, lockedMinTrades: 30, lockedPf: 1 }),
});

/** So sánh theo đơn vị mã ký tự (không phụ thuộc locale). */
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const EPS = 1e-9;

export const isPhase = (p) => typeof p === "string" && Object.hasOwn(R1.phases, p);
export const isConfig = (c) => typeof c === "string" && Object.hasOwn(R1.grid, c);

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

/** Chuỗi VN-Index: ngày tăng dần không trùng, giá hữu hạn dương. Trả danh sách lỗi (rỗng = hợp lệ). */
export function validateIndexRows(rows) {
  const bad = [];
  let last = "";
  for (const [i, r] of rows.entries()) {
    if (!r || typeof r.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) bad.push(`dòng ${i}: ngày lạ`);
    else if (r.date <= last) bad.push(`dòng ${i}: ngày ${r.date} không tăng`);
    if (!(typeof r?.close === "number" && Number.isFinite(r.close) && r.close > 0)) bad.push(`dòng ${i}: giá lạ`);
    if (r?.date) last = r.date;
  }
  return bad;
}

/** Giá trị nmValue: chỉ số hữu hạn ≥ 0 là có dữ liệu; null / undefined / chuỗi rỗng / lạ = thiếu. */
export const valueOrNull = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/** S của bộ dò + trường riêng của IHS-r1 (giá trị danh nghĩa, sàn). Chỉ nến ≤ `toDate`. */
export function prepareR1(rows, toDate = null) {
  const cut = toDate ? rows.filter((r) => r.date <= toDate) : rows;
  const S = prepareIhs(cut.map((r) => ({ date: r.date, open: r.open, high: r.high, low: r.low, close: r.close, volume: r.volume })));
  S.value = cut.map((r) => valueOrNull(r.value));
  S.floor = cut.map((r) => (r.floor == null ? null : String(r.floor).trim().toUpperCase()));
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

/** Tỉ lệ KL phiên phá vỡ / TB 50 phiên trước, KHÔNG làm tròn (H8). Thiếu 50 phiên hoặc mẫu số 0 -> null. */
export function volRatioRaw(S, bo) {
  if (bo - R1.volWindow < 0) return null;
  let s = 0;
  for (let i = bo - R1.volWindow; i < bo; i++) s += S.V[i];
  const avg = s / R1.volWindow;
  return avg > 0 ? S.V[bo] / avg : null;
}

/** Tín hiệu §5: BREAKOUT có bo trong [from, to] và đạt G7. Khử trùng (mã, i_hd) làm ở khâu khớp lệnh (một LỆNH mỗi đầu). */
export function findSignals(S, { cfg, from, to }) {
  const out = [];
  let g7Fail = 0;
  for (let t = 1; t < S.n; t++) {
    const d = S.date[t];
    if (d < from || (to && d > to)) continue;
    const p = detectIhs(S, t, { breakoutOnly: true, cfg });
    if (!p) continue;
    if (!g7Ok(S, t)) { g7Fail++; continue; }
    out.push({ bo: t, raw: p.raw, ihs: p.ihs, volRatio: volRatioRaw(S, t) });
  }
  return { signals: out, g7Fail };
}

// ------------------------------------------------------------------ giao dịch

export const bandOf = (floor) => { const k = floor == null ? "" : String(floor).trim().toUpperCase(); return Object.hasOwn(R1.bands, k) ? R1.bands[k] : null; };

/** Khoá trần cả phiên (§5). So sánh có dung sai số thực. */
export function limitLocked(S, e) {
  const band = bandOf(S.floor[e]) ?? R1.bandFallback;
  return S.L[e] === S.H[e] && S.C[e] >= S.C[e - 1] * (1 + band - R1.limitSlack) - EPS * S.C[e - 1];
}

/** Mốc bán sớm nhất: trước 29/08/2022 -> mở cửa e+3; từ đó -> đóng cửa e+2. time: chỉ số + 0 (mở) / 0,5 (đóng). */
export function earliestExit(S, e) {
  return S.date[e] < R1.t2Afternoon ? { idx: e + 3, atOpen: true, time: e + 3 } : { idx: e + 2, atOpen: false, time: e + 2.5 };
}

export const netReturn = (buy, sell) => (sell * (1 - R1.costSell)) / (buy * (1 + R1.costBuy)) - 1;

/**
 * Thoát lệnh đã vào ở e (Phụ lục A2–A4). Hết giờ: bán C[e + hold]. Lệnh chưa tới mốc T+ khi hết dữ liệu giai đoạn
 * -> bán cưỡng bức C[endIdx] (cưỡng bức thắng T+; `forcedEarly`). tplus = giá bán bị DỜI tới mốc T+.
 */
export function exitTrade(S, { e, bo, raw, lv }, stopType, endIdx) {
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
  let tplus = false, forcedEarly = false;
  if (cand.time < ep.time) {
    if (ep.idx <= endIdx) { tplus = true; cand = { idx: ep.idx, atOpen: ep.atOpen, time: ep.time, price: ep.atOpen ? S.O[ep.idx] : S.C[ep.idx], reason: cand.reason }; }
    else { forcedEarly = true; cand = { idx: endIdx, atOpen: false, time: endIdx + 0.5, price: S.C[endIdx], reason: "FORCED" }; }
  }
  return { ...cand, tplus, forcedEarly, stop, target, hold };
}

/**
 * Mô phỏng một mã: tín hiệu theo thứ tự, một vị thế mở tại một thời điểm, một LỆNH mỗi (mã, i_hd).
 * endIdx = phiên cuối được dùng (cắt giai đoạn). stopType: "type2" | "type3" | "type4".
 */
export function simulateTicker(S, signals, { stopType = "type3", endIdx = S.n - 1 } = {}) {
  const trades = [];
  const drops = { inPosition: 0, dupHead: 0, extended: 0, limitUp: 0, noData: 0, bandUnknown: 0, extendedLocked: 0, forcedEarly: 0 };
  const traded = new Set();
  let busyUntil = -1; // chỉ số phiên bán của vị thế đang mở
  for (const sig of signals) {
    const { bo, raw } = sig;
    if (bo < busyUntil) { drops.inPosition++; continue; }
    if (traded.has(raw.hd)) { drops.dupHead++; continue; }
    const lv = ihsLevels(S, raw, bo);
    let e = -1, why = null;
    for (let k = 0; k <= R1.limitRetries; k++) {
      const i = bo + 1 + k;
      if (i > endIdx) { why = "noData"; break; }
      if (bandOf(S.floor[i]) == null) drops.bandUnknown++;
      if (S.O[i] > lv.trigger * (1 + R1.buyZone)) { why = "extended"; if (limitLocked(S, i)) drops.extendedLocked++; break; }
      if (limitLocked(S, i)) { why = "limitUp"; continue; }
      e = i; break;
    }
    if (e < 0) { drops[why ?? "limitUp"]++; continue; }
    const x = exitTrade(S, { e, bo, raw, lv }, stopType, endIdx);
    if (x.forcedEarly) drops.forcedEarly++;
    traded.add(raw.hd);
    trades.push({
      bo, boDate: S.date[bo], e, entryDate: S.date[e], entry: S.O[e], x: x.idx, exitDate: S.date[x.idx], exitAtOpen: x.atOpen, exit: x.price,
      reason: x.reason, tplus: x.tplus, forcedEarly: x.forcedEarly, r: netReturn(S.O[e], x.price), stopType, stop: x.stop, target: x.target, trigger: lv.trigger,
      kind: sig.ihs.kind, variant: sig.ihs.variant, slopeRatio: raw.slopeRatio, volRatio: sig.volRatio ?? null, hd: raw.hd, ls: raw.ls, raw, lv,
    });
    busyUntil = x.idx;
  }
  return { trades, drops };
}

// ------------------------------------------------------------------ chỉ số + lợi suất vượt

/** Mọi ngày nến cổ phiếu từ e−1 tới x có giá VN-Index (Phụ lục A5). */
export function indexCovers(S, t, idx) {
  for (let d = t.e - 1; d <= t.x; d++) if (!(idx.get(S.date[d]) > 0)) return false;
  return true;
}

/** b từ C_idx[e−1] tới C_idx[x] (bán đóng cửa / trong phiên) hoặc C_idx[x−1] (bán mở cửa); e−1, x−1 là nến cổ phiếu. */
export function attachIndex(S, trades, idx) {
  const out = [];
  let noIndex = 0;
  for (const t of trades) {
    if (t.e < 1 || !indexCovers(S, t, idx)) { noIndex++; continue; }
    const a = idx.get(S.date[t.e - 1]), z = idx.get(S.date[t.exitAtOpen ? t.x - 1 : t.x]);
    out.push({ ...t, b: z / a - 1, xs: t.r - (z / a - 1) });
  }
  return { trades: out, noIndex };
}

/**
 * Lợi suất vượt theo ngày của một lệnh trên LỊCH VN-INDEX (Phụ lục A6): ngày thị trường không có nến cổ phiếu -> cổ phiếu 0%
 * (giữ giá), chỉ số theo thực tế. Ngày vào: từ O[e] có phí mua. Ngày bán mở cửa: chỉ số 0% (khớp với b của lệnh).
 * cal: mảng ngày VN-Index tăng dần; idx: Map ngày -> đóng cửa. Trả [{date, ex}].
 */
export function dailyExcess(S, t, idx, cal) {
  const out = [];
  const dE = S.date[t.e], dX = S.date[t.x];
  let k = lowerBound(cal, dE);
  if (cal[k] !== dE || k === 0) throw new Error(`thiếu VN-Index ngày vào ${dE}`);
  let j = t.e; // nến cổ phiếu hiện tại (đã tính tới)
  for (; k < cal.length && cal[k] <= dX; k++) {
    const D = cal[k], ir = idx.get(D) / idx.get(cal[k - 1]) - 1;
    const isStock = S.date[j] === D || S.date[j + 1] === D;
    if (!isStock) { out.push({ date: D, ex: -ir }); continue; }
    const d = S.date[j] === D ? j : j + 1;
    j = d;
    let s;
    if (d === t.e && d === t.x) s = (t.exit * (1 - R1.costSell)) / (t.entry * (1 + R1.costBuy)) - 1;
    else if (d === t.e) s = S.C[d] / (t.entry * (1 + R1.costBuy)) - 1;
    else if (d === t.x) s = (t.exit * (1 - R1.costSell)) / S.C[d - 1] - 1;
    else s = S.C[d] / S.C[d - 1] - 1;
    const i = d === t.x && t.exitAtOpen ? 0 : ir;
    out.push({ date: D, ex: s - i });
  }
  if (j !== t.x) throw new Error(`lịch VN-Index thiếu ngày nến cổ phiếu (${S.date[j + 1]})`);
  return out;
}

function lowerBound(a, v) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < v) lo = m + 1; else hi = m; } return lo; }

// ------------------------------------------------------------------ thống kê

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/** t Newey–West (Bartlett) cho trung bình chuỗi; tự tương quan theo thứ tự các tháng có lệnh (Phụ lục A8). */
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
  for (const d of [...byDate.keys()].sort(cmp)) { const m = d.slice(0, 7); byMonth.set(m, (byMonth.get(m) ?? 1) * (1 + mean(byDate.get(d)))); }
  const months = [...byMonth.entries()].map(([m, g]) => ({ month: m, ex: g - 1 }));
  const xs = months.map((x) => x.ex);
  return { months: months.length, meanMonthly: mean(xs), nwT: neweyWestT(xs), series: months };
}

export function profitFactor(rs) {
  const pos = rs.filter((r) => r > 0).reduce((a, r) => a + r, 0), neg = -rs.filter((r) => r < 0).reduce((a, r) => a + r, 0);
  return neg > 0 ? pos / neg : pos > 0 ? Infinity : null;
}

/** Số phiên giữ quy đổi mở cửa → mở cửa cho giả dược (Phụ lục A7): bán mở cửa x−e; bán trong phiên / đóng cửa x−e+1; tối thiểu 3. */
export const placeboHold = (t) => Math.max(3, t.x - t.e + (t.exitAtOpen ? 0 : 1));

/**
 * Giả dược §6: mỗi lệnh thật rút ĐÚNG 20 ngày vào (có hoàn lại) trong các ứng viên hợp lệ trên cùng mã: ngày vào trong
 * [from, to], đủ e'−1 và e'+h trong dữ liệu đã cắt, có VN-Index tại e'−1 và e'+h−1. Không có ứng viên -> noCand.
 */
export function placeboFor(S, t, idx, { from, to, endIdx, rng }) {
  const h = placeboHold(t);
  const cands = [];
  for (let i = 1; i + h <= endIdx; i++) {
    const d = S.date[i];
    if (d >= from && (!to || d <= to) && idx.get(S.date[i - 1]) > 0 && idx.get(S.date[i + h - 1]) > 0) cands.push(i);
  }
  if (!cands.length) return { xs: [], h, noCand: true };
  const xs = [];
  for (let k = 0; k < R1.placeboDraws; k++) {
    const e = cands[Math.floor(rng() * cands.length)];
    xs.push(netReturn(S.O[e], S.O[e + h]) - (idx.get(S.date[e + h - 1]) / idx.get(S.date[e - 1]) - 1));
  }
  return { xs, h, noCand: false };
}

/**
 * Bootstrap theo cụm tháng vào lệnh thật (Phụ lục A9). units: mảng cụm; stat(units) -> số.
 * Trả phân vị 2,5 / 97,5, p hai phía = 2·min(P(≤0), P(≥0)), số lần thử B và số lần hữu hạn `finite`.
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
  if (!vals.length) return { lo: null, hi: null, p2: null, B, finite: 0 };
  vals.sort((a, b) => a - b);
  const q = (p) => vals[Math.min(vals.length - 1, Math.max(0, Math.floor(p * vals.length)))];
  const le = vals.filter((v) => v <= 0).length / vals.length, ge = vals.filter((v) => v >= 0).length / vals.length;
  return { lo: q(0.025), hi: q(0.975), p2: Math.min(1, 2 * Math.min(le, ge)), B, finite: vals.length };
}

/** Holm; p không hữu hạn hoặc ngoài [0, 1] coi là 1 (bảo thủ). */
export function holm(ps) {
  const clean = ps.map((p) => (typeof p === "number" && Number.isFinite(p) && p >= 0 && p <= 1 ? p : 1));
  const order = clean.map((p, i) => ({ p, i })).sort((a, b) => a.p - b.p || a.i - b.i), adj = new Array(clean.length);
  let run = 0;
  order.forEach(({ p, i }, k) => { run = Math.max(run, Math.min(1, (clean.length - k) * p)); adj[i] = run; });
  return adj;
}

// ------------------------------------------------------------------ quyết định

/** §7: chọn tổ hợp trên bộ phát triển. results: {[id]: {n, meanXs}}. Hoà: chênh < 0,05 điểm % (dung sai 1e-12). */
export function selectConfig(results) {
  const ok = Object.entries(results).filter(([id, r]) => isConfig(id) && r.n >= R1.devMinTrades && Number.isFinite(r.meanXs));
  if (!ok.length) return { selected: null, stop: "Không tổ hợp nào đủ 100 lệnh." };
  const best = Math.max(...ok.map(([, r]) => r.meanXs));
  const tied = ok.filter(([, r]) => best - r.meanXs < R1.tieEps - 1e-12);
  const pick = tied.find(([id]) => id === R1.defaultConfig) ?? tied.sort((a, b) => b[1].n - a[1].n || cmp(a[0], b[0]))[0];
  if (!(pick[1].meanXs > 0)) return { selected: pick[0], stop: "Tổ hợp được chọn có trung bình lợi suất vượt ≤ 0 → KHÔNG ĐẠT (bộ phát triển), không chạy bộ kiểm tra." };
  return { selected: pick[0], stop: null };
}

const fin = (v) => typeof v === "number" && Number.isFinite(v);

/** §8 cổng bộ kiểm tra. Đại lượng không hữu hạn -> cổng trượt. */
export function checkVerdict(m) {
  const g = R1.gates;
  const a = m.n >= g.checkMinTrades;
  const b = fin(m.meanXs) && m.meanXs > 0 && fin(m.calendar?.meanMonthly) && m.calendar.meanMonthly > 0 && fin(m.calendar?.nwT) && m.calendar.nwT >= g.nwT;
  const c = fin(m.placebo?.diff) && m.placebo.diff > 0 && fin(m.placebo?.ci?.lo) && m.placebo.ci.lo > 0;
  const d = m.pf === Infinity || (fin(m.pf) && m.pf >= g.pf);
  const verdict = !a ? "CHƯA ĐỦ MẪU" : a && b && c && d ? "ĐẠT" : "KHÔNG ĐẠT";
  return { verdict, gates: { a, b, c, d } };
}

/** §9 cổng bộ khoá. */
export function lockedVerdict(m) {
  const g = R1.gates;
  if (!(m.n >= g.lockedMinTrades)) return { verdict: "CHƯA ĐỦ MẪU", gates: { n: false } };
  const gates = { n: true, xs: fin(m.meanXs) && m.meanXs > 0, placebo: fin(m.placebo?.diff) && m.placebo.diff > 0, pf: m.pf === Infinity || (fin(m.pf) && m.pf >= g.lockedPf) };
  return { verdict: Object.values(gates).every(Boolean) ? "ĐẠT" : "KHÔNG ĐẠT", gates };
}

// ------------------------------------------------------------------ chạy một giai đoạn

/** Khoảng ngày của giai đoạn; `lastDate` = nến cuối đã chụp (cho bộ khoá). */
export function phaseRange(phase, lastDate) {
  if (!isPhase(phase)) throw new Error(`Giai đoạn lạ: ${phase}`);
  const p = R1.phases[phase];
  const to = p.to ?? lastDate;
  if (!to || !/^\d{4}-\d{2}-\d{2}$/.test(to)) throw new Error(`Ngày cuối giai đoạn lạ: ${to}`);
  return { from: p.from, to };
}

function tradeSet(series, { cfg, from, to, stopType }) {
  const all = [], counts = { signals: 0, g7Fail: 0, inPosition: 0, dupHead: 0, extended: 0, limitUp: 0, noData: 0, bandUnknown: 0, extendedLocked: 0, forcedEarly: 0, noIndex: 0, tickers: 0 };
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
  all.sort((a, b) => cmp(a.entryDate, b.entryDate) || cmp(a.ticker, b.ticker));
  return { trades: all, counts };
}

/** Cùng lệnh vào (e) nhưng thoát theo loại dừng lỗ khác (H3, Phụ lục A10). */
function withStop(t, stopType) {
  const S = t.s.S, x = exitTrade(S, { e: t.e, bo: t.bo, raw: t.raw, lv: t.lv }, stopType, S.n - 1);
  const r = netReturn(t.entry, x.price);
  const base = { ...t, x: x.idx, exitDate: S.date[x.idx], exitAtOpen: x.atOpen, exit: x.price, reason: x.reason, tplus: x.tplus, forcedEarly: x.forcedEarly, r, stopType, stop: x.stop };
  const { trades } = attachIndex(S, [base], t.s.idx);
  return trades[0] ?? null;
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
 * Chạy một tổ hợp trên một giai đoạn. series: [{ticker, S (đã cắt tới cuối giai đoạn), idx: Map}] — idx dùng chung.
 * full = true: thêm danh mục theo lịch + giả dược + bootstrap hiệu số. secondary = true (CHỈ bộ kiểm tra): giả thuyết phụ.
 */
export function runPhase(series, { phase, lastDate, cfgId, full = false, secondary = false, B = R1.bootstrap }) {
  const { from, to } = phaseRange(phase, lastDate);
  if (!isConfig(cfgId)) throw new Error(`Tổ hợp lạ: ${cfgId}`);
  if (secondary && phase !== "check") throw new Error("giả thuyết phụ chỉ tính trên bộ kiểm tra (prereg §8)");
  const cfg = R1.grid[cfgId];
  // bất biến cắt giai đoạn (§4): không nến / chỉ số nào sau `to`
  for (const s of series) {
    if (s.S.n && s.S.date[s.S.n - 1] > to) throw new Error(`${s.ticker}: dữ liệu vượt ngày cuối giai đoạn ${to}`);
    for (const d of s.idx.keys()) if (d > to) throw new Error(`VN-Index vượt ngày cuối giai đoạn ${to}`);
  }
  const cal = series.length ? [...series[0].idx.keys()].sort(cmp) : [];
  const lastMarket = cal.at(-1) ?? null;
  const main = tradeSet(series, { cfg, from, to, stopType: "type3" });
  main.counts.tickersEndedEarly = series.filter((s) => s.S.n && lastMarket && s.S.date[s.S.n - 1] < lastMarket).length;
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

  // danh mục theo lịch (lịch VN-Index)
  out.calendar = calendarPortfolio(T.map((t) => dailyExcess(t.s.S, t, t.s.idx, cal)));
  delete out.calendar.series;
  // giả dược + bootstrap theo cụm tháng vào lệnh thật
  const rng = mulberry32(R1.seed);
  const unitsMap = new Map();
  let placeboAll = [], noCand = 0;
  const holds = [];
  for (const t of T) {
    const pl = placeboFor(t.s.S, t, t.s.idx, { from, to, endIdx: t.s.S.n - 1, rng });
    if (pl.noCand) noCand++;
    else if (pl.xs.length !== R1.placeboDraws) throw new Error("giả dược phải đủ 20 lượt mỗi lệnh");
    holds.push(pl.h);
    placeboAll = placeboAll.concat(pl.xs);
    const m = t.entryDate.slice(0, 7), u = unitsMap.get(m) ?? { month: m, real: [], placebo: [], tags: [] };
    u.real.push(t.xs); u.placebo.push(...pl.xs); u.tags.push(t);
    unitsMap.set(m, u);
  }
  const units = [...unitsMap.values()];
  const diffStat = (us) => { const r = us.flatMap((u) => u.real), p = us.flatMap((u) => u.placebo); return r.length && p.length ? mean(r) - mean(p) : NaN; };
  out.placebo = { n: placeboAll.length, expected: R1.placeboDraws * (T.length - noCand), noCand, meanH: mean(holds), meanXs: mean(placeboAll), diff: diffStat(units), ci: clusterBootstrap(units, diffStat, { B }) };
  if (!secondary) return { ...out, trades: T.map(strip) };

  // giả thuyết phụ (§1, §8): hiệu hai nhóm trên cùng tập lệnh, bootstrap theo cụm tháng, Holm 4 phép thử
  const groupDiff = (pa, pb) => (us) => { const a = us.flatMap((u) => u.tags.filter(pa).map((t) => t.xs)), b = us.flatMap((u) => u.tags.filter(pb).map((t) => t.xs)); return a.length && b.length ? mean(a) - mean(b) : NaN; };
  const tests = {
    H2: { label: "Tiếp diễn − Đáy", f: groupDiff((t) => t.kind === "CONTINUATION", (t) => t.kind === "BOTTOM") },
    H5: { label: "Đường cổ ngang/dốc lên − dốc xuống", f: groupDiff((t) => t.slopeRatio >= 0, (t) => t.slopeRatio < 0) },
    H8: { label: "KL phá vỡ ≥ 1,5× − < 1,5×", f: groupDiff((t) => t.volRatio != null && t.volRatio >= R1.volSplit, (t) => t.volRatio != null && t.volRatio < R1.volSplit) },
  };
  // H3: cùng các lệnh vào của loại 3, thoát lại theo loại 2 và loại 4; thống kê = TB loại 3 − max(TB loại 2, TB loại 4), tính lại mỗi lần lấy mẫu
  for (const t of T) { t.alt = { type2: withStop(t, "type2"), type4: withStop(t, "type4") }; }
  const paired = T.filter((t) => t.alt.type2 && t.alt.type4);
  const h3Units = units.map((u) => ({ month: u.month, tags: u.tags.filter((t) => t.alt.type2 && t.alt.type4) })).filter((u) => u.tags.length);
  const h3Stat = (us) => {
    const ts = us.flatMap((u) => u.tags);
    if (!ts.length) return NaN;
    return mean(ts.map((t) => t.xs)) - Math.max(mean(ts.map((t) => t.alt.type2.xs)), mean(ts.map((t) => t.alt.type4.xs)));
  };
  const sec = {};
  for (const [k, { label, f }] of Object.entries(tests)) sec[k] = { label, diff: f(units), boot: clusterBootstrap(units, f, { B }) };
  sec.H3 = {
    label: "Dừng lỗ loại 3 − max(loại 2, loại 4), cùng lệnh vào", diff: h3Stat(h3Units), boot: clusterBootstrap(h3Units, h3Stat, { B }), paired: paired.length,
    alt: { type2: describe(paired.map((t) => t.alt.type2)), type3: describe(paired), type4: describe(paired.map((t) => t.alt.type4)) },
  };
  sec.H8.excludedNoVol = T.filter((t) => t.volRatio == null).length;
  const keys = ["H2", "H3", "H5", "H8"], adj = holm(keys.map((k) => sec[k].boot?.p2));
  keys.forEach((k, i) => { sec[k].pHolm = adj[i]; sec[k].supported = adj[i] < 0.05 && fin(sec[k].diff) && sec[k].diff > 0; });
  out.secondary = sec;
  return { ...out, trades: T.map(strip) };
}

function strip(t) {
  const { s, raw, lv, alt, ...rest } = t;
  return rest;
}
