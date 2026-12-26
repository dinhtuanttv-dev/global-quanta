// MA-r1: kiểm định phản ứng giá tại đường trung bình. Tiêu chí khoá ở MA-r1-prereg.md (gồm mục "Sửa đổi").
// Hàm thuần, không đọc tệp. Mọi điều kiện ở phiên t chỉ dùng dữ liệu đến t.
import { rng } from "./ml.js";

export const P = {
  zones: { "8-21": [8, 10, 13, 20, 21], "34-65": [34, 50, 65], "89-150": [89, 100, 130, 150], "180-220": [180, 200, 220] },
  devEnd: "2020-12-31", history: 600, minValue: 1e10, minPrice: 5,
  touch: 0.25, arm: 1, nearBand: 1, cooldown: 10, hold: 10, maxDelay: 10,
  k: 5, minControls: 3, caliperR1: 0.5, caliperDepth: 0.5,
  feePct: 0.6, boot: 5000, blockWeeks: 4, seed: 7,
  halfSplit: "2018-01-01",
};
export const FEATURES = ["r1", "depth", "clv", "r5", "r60", "atrPct", "logValue"];

// ---------------------------------------------------------------- trần / sàn
export function tickSize(ex, price, date) {
  if (ex !== "HOSE") return 0.1;
  if (date < "2016-09-12") return price < 50 ? 0.1 : price < 100 ? 0.5 : 1;
  return price < 10 ? 0.01 : price < 50 ? 0.05 : 0.1;
}
export const bandOf = (ex, date) => (ex === "HOSE" ? 0.07 : ex === "HNX" ? 0.1 : date < "2015-07-01" ? 0.1 : 0.15);
export function limitsOf(ex, basic, date) {
  const up = basic * (1 + bandOf(ex, date)), dn = basic * (1 - bandOf(ex, date));
  const tu = tickSize(ex, up, date), td = tickSize(ex, dn, date);
  return { ceil: Math.floor(up / tu + 1e-6) * tu, floor: Math.ceil(dn / td - 1e-6) * td };
}

// ---------------------------------------------------------------- chuỗi một mã
/** px: [ngày, adO, adH, adL, adC, close, nmValue, …]; raw: Map ngày → dòng pa-ohlcv. Bỏ mọi dòng sau devEnd. */
export function prepare(sym, px, raw, end = P.devEnd) {
  const rows = px.filter((r) => r[0] <= end && r[3] > 0 && r[4] > 0);
  const n = rows.length;
  const s = {
    sym, n, continues: px.length > 0 && px[px.length - 1][0] > end,
    date: rows.map((r) => r[0]), o: rows.map((r) => r[1]), h: rows.map((r) => r[2]), l: rows.map((r) => r[3]), c: rows.map((r) => r[4]),
    nClose: rows.map((r) => r[5]), value: rows.map((r) => r[6] || 0),
    basic: rows.map((r) => raw.get(r[0])?.[5] ?? null), ex: rows.map((r) => raw.get(r[0])?.[10] ?? null),
    atr: new Array(n).fill(null), value20: new Array(n).fill(null), elig: new Array(n).fill(false), index: new Map(),
  };
  let tr14 = 0, v = 0;
  for (let i = 0; i < n; i++) {
    s.index.set(s.date[i], i);
    if (i) {
      const tr = Math.max(s.h[i] - s.l[i], Math.abs(s.h[i] - s.c[i - 1]), Math.abs(s.l[i] - s.c[i - 1]));
      if (i <= 14) { tr14 += tr; if (i === 14) s.atr[i] = tr14 / 14; } else s.atr[i] = (s.atr[i - 1] * 13 + tr) / 14;
    }
    if (i >= 20) s.value20[i] = v / 20; // GTGD TB 20 phiên TRƯỚC i
    v += s.value[i]; if (i >= 20) v -= s.value[i - 20];
    s.elig[i] = i >= P.history && s.atr[i - 1] > 0 && s.value20[i] >= P.minValue && s.nClose[i - 1] >= P.minPrice;
  }
  return s;
}

export function movingAverage(c, len, type) {
  const out = new Array(c.length).fill(null);
  let sum = 0;
  for (let i = 0; i < c.length; i++) {
    sum += c[i];
    if (type === "SMA") { if (i >= len) sum -= c[i - len]; if (i >= len - 1) out[i] = sum / len; }
    else if (i === len - 1) out[i] = sum / len;
    else if (i >= len) out[i] = out[i - 1] + (2 / (len + 1)) * (c[i] - out[i - 1]);
  }
  return out;
}

/** Đường dịch δ·ATR cố định theo (mã, quý) — chỉ dùng cho phép thử độ nhạy. */
function shiftOf(sym, date, seed) {
  let h = seed;
  for (const ch of `${sym}|${date.slice(0, 4)}Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const R = rng(h);
  return (R() < 0.5 ? -1 : 1) * (1 + 2 * R());
}

/** Sự kiện chạm hỗ trợ (đã khử trùng) và cờ "gần đường" của một vùng. */
export function zoneScan(s, lens, { shifted = false } = {}) {
  const lines = [];
  for (const type of ["SMA", "EMA"]) for (const len of lens) {
    let ma = movingAverage(s.c, len, type);
    if (shifted) ma = ma.map((m, i) => (m == null || !(s.atr[i] > 0) ? null : m + shiftOf(s.sym, s.date[i], P.seed) * s.atr[i]));
    lines.push(ma);
  }
  const near = new Array(s.n).fill(false), touched = new Array(s.n).fill(null);
  for (const ma of lines) {
    let armed = false;
    for (let i = 1; i < s.n; i++) {
      const L = ma[i - 1], A = s.atr[i - 1];
      if (L == null || !(A > 0)) continue;
      if (s.l[i] <= L + P.nearBand * A && s.h[i] >= L - P.nearBand * A) near[i] = true;
      if (armed && s.l[i] <= L + P.touch * A) { armed = false; touched[i] = Math.max(touched[i] ?? -Infinity, L); }
      if (s.c[i] >= L + P.arm * A) armed = true;
    }
  }
  const events = [];
  let last = -Infinity;
  for (let i = P.history; i < s.n; i++) {
    if (touched[i] == null || !s.elig[i] || i - last < P.cooldown) continue;
    last = i;
    events.push({ i, level: touched[i] });
  }
  return { near, events };
}

export function featuresAt(s, t) {
  const A = s.atr[t - 1], range = s.h[t] - s.l[t];
  return [
    (s.c[t] - s.c[t - 1]) / A,
    (s.c[t - 1] - s.l[t]) / A,
    range > 0 ? (s.c[t] - s.l[t]) / range : 0.5,
    (s.c[t] - s.c[t - 5]) / A,
    (s.c[t] - s.c[t - 60]) / A,
    A / s.c[t - 1],
    Math.log(s.value20[t]),
  ];
}

export function dayStats(rows) {
  const d = FEATURES.length, mu = new Array(d).fill(0), sd = new Array(d).fill(0);
  for (const x of rows) for (let j = 0; j < d; j++) mu[j] += x[j] / rows.length;
  for (const x of rows) for (let j = 0; j < d; j++) sd[j] += (x[j] - mu[j]) ** 2 / rows.length;
  return { mu, sd: sd.map((v) => Math.sqrt(v) || 1) };
}

/** Tối đa k đối chứng gần nhất trong pool [{sym, f}], loại chính mã đó, chặn chênh r1 và độ sâu. */
export function matchControls(event, pool, stats) {
  const out = [];
  for (const c of pool) {
    if (c.sym === event.sym) continue;
    if (Math.abs(c.f[0] - event.f[0]) > P.caliperR1 || Math.abs(c.f[1] - event.f[1]) > P.caliperDepth) continue;
    let d = 0;
    for (let j = 0; j < FEATURES.length; j++) d += ((c.f[j] - event.f[j]) / stats.sd[j]) ** 2;
    out.push({ c, d });
  }
  out.sort((a, b) => a.d - b.d || (a.c.sym < b.c.sym ? -1 : 1));
  return out.slice(0, P.k).map((x) => x.c);
}

// ---------------------------------------------------------------- giao dịch giả định
const nominalOpen = (s, i) => (s.o[i] * s.nClose[i]) / s.c[i];
const atCeil = (s, i) => s.basic[i] > 0 && s.ex[i] != null && nominalOpen(s, i) >= limitsOf(s.ex[i], s.basic[i], s.date[i]).ceil - 1e-3;
const atFloor = (s, i) => s.basic[i] > 0 && s.ex[i] != null && s.nClose[i] <= limitsOf(s.ex[i], s.basic[i], s.date[i]).floor + 1e-3;

/** Mua mở cửa t+1, bán đóng cửa t+10. null = không mua được hoặc phiên bán vượt ranh giới DEV. */
export function trade(s, t) {
  const b = t + 1;
  if (b >= s.n || !(s.o[b] > 0) || atCeil(s, b)) return null;
  let j = t + P.hold;
  if (j >= s.n) { if (s.continues) return null; j = s.n - 1; }
  else {
    let delay = 0;
    while (atFloor(s, j) && delay < P.maxDelay) {
      if (j + 1 >= s.n) { if (s.continues) return null; break; }
      j++; delay++;
    }
  }
  return { ret: s.c[j] / s.o[b] - 1, entry: s.o[b], exit: j };
}

/** Số phụ: chạm ±1 ATR tính từ phiên bán được (t+4), MFE/MAE t+1…t+10, thủng rồi lấy lại. */
export function extras(s, t, level) {
  const E = s.o[t + 1], A = s.atr[t];
  let hit = "het-han", mfe = 0, mae = 0, broke = false, reclaim = false;
  for (let i = t + 1; i <= t + P.hold && i < s.n; i++) {
    mfe = Math.max(mfe, (s.h[i] - E) / A); mae = Math.min(mae, (s.l[i] - E) / A);
    if (hit === "het-han" && i >= t + 4) { if (s.l[i] <= E - A) hit = "thua"; else if (s.h[i] >= E + A) hit = "thang"; }
    if (level != null) { if (s.c[i] < level - s.atr[t - 1]) broke = true; else if (broke && s.c[i] > level) reclaim = true; }
  }
  return { hit, mfe, mae, reclaim };
}

// ---------------------------------------------------------------- thống kê
export function weekKey(date) {
  const d = new Date(`${date}T00:00:00Z`), dow = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dow);
  return d.toISOString().slice(0, 10);
}

/** Stationary bootstrap theo tuần; p một phía H0: trung bình ≤ 0. */
export function blockBoot(rows, key = "x", { boot = P.boot, block = P.blockWeeks, seed = P.seed } = {}) {
  if (!rows.length) return { n: 0, mean: null, ci: null, p: null };
  const byWeek = new Map();
  for (const r of rows) {
    const k = weekKey(r.date), g = byWeek.get(k) ?? [0, 0];
    g[0] += r[key]; g[1]++; byWeek.set(k, g);
  }
  const weeks = [...byWeek.keys()].sort().map((k) => byWeek.get(k)), W = weeks.length, R = rng(seed), means = [];
  for (let b = 0; b < boot; b++) {
    let s = 0, c = 0, i = Math.floor(R() * W);
    for (let g = 0; g < W; g++) {
      s += weeks[i][0]; c += weeks[i][1];
      i = R() < 1 / block ? Math.floor(R() * W) : (i + 1) % W;
    }
    means.push(s / c);
  }
  means.sort((a, b) => a - b);
  return {
    n: rows.length,
    mean: rows.reduce((s, r) => s + r[key], 0) / rows.length,
    ci: [means[Math.floor(0.025 * boot)], means[Math.floor(0.975 * boot)]],
    p: means.filter((m) => m <= 0).length / boot,
  };
}

export function holm(ps) {
  const order = ps.map((p, i) => [p ?? 1, i]).sort((a, b) => a[0] - b[0]), out = new Array(ps.length);
  let run = 0;
  order.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, (ps.length - k) * p)); out[i] = run; });
  return out;
}

/** Chênh chuẩn hoá mỗi biến giữa sự kiện và trung bình đối chứng của nó. */
export function balance(pairs) {
  return Object.fromEntries(FEATURES.map((name, j) => {
    const x = pairs.map((p) => p.event[j]), mu = x.reduce((a, b) => a + b, 0) / x.length;
    const sd = Math.sqrt(x.reduce((a, b) => a + (b - mu) ** 2, 0) / x.length) || 1;
    const diff = pairs.reduce((a, p) => a + p.event[j] - p.controls.reduce((s, c) => s + c[j], 0) / p.controls.length, 0) / pairs.length;
    return [name, Math.abs(diff) / sd];
  }));
}
export const matchingOk = (m) => m.dropped <= 0.3 && Object.values(m.smd).every((v) => v <= 0.1);
