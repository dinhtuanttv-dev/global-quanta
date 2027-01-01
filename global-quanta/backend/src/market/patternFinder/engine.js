import { buildKeoghEnvelope, lbKeogh } from "./analogPro.js";
export const version = "pf-3.0";
export const templates = {
  vcp: [0, 0.85, 0.41, 0.9, 0.63, 0.94, 0.81, 1],
  up: [0, 0.27, 0.16, 0.57, 0.43, 0.82, 0.72, 1],
  breakout: [0.05, 0.4, 0.12, 0.38, 0.21, 0.42, 0.35, 1],
  cup: [0.92, 0.54, 0.19, 0.04, 0, 0.06, 0.3, 0.66, 0.96, 0.76, 1],
  double: [1, 0.46, 0, 0.4, 0.77, 0.43, 0.03, 0.51, 0.96],
  flag: [0, 0.25, 0.95, 0.69, 0.88, 0.62, 0.78, 0.55, 1],
  recovery: [1, 0.75, 0.46, 0, 0.4, 0.74, 0.99],
  round: [1, 0.59, 0.31, 0.12, 0.03, 0, 0.03, 0.12, 0.31, 0.59, 1],
  shoulders: [0, 0.68, 0.28, 1, 0.26, 0.68, 0.02],
  down: [1, 0.73, 0.85, 0.49, 0.61, 0.22, 0.31, 0],
};
export const rules = [
  "C10",
  "C20",
  "C50",
  "C200",
  "10>20",
  "20>50",
  "50>200",
  "rising",
  "retest",
  "cross",
  "near",
  "cluster",
  "rvol",
  "rsi",
  "obv",
  "cmf",
  "roc",
  "liquid",
];
export function validate(raw) {
  const fail = () => {
    throw Object.assign(new Error("Truy vấn mô hình không hợp lệ"), { statusCode: 400 });
  };
  if (
    !raw ||
    ![21, 63, 126, 252].includes(raw.window) ||
    !["original", "advanced"].includes(raw.mode) ||
    !["now", "history"].includes(raw.where) ||
    !Number.isFinite(raw.min) ||
    raw.min < 0 ||
    raw.min > 100
  )
    fail();
  const o = raw.proOptions;
  if (
    o !== undefined &&
    (!o ||
      typeof o !== "object" ||
      Array.isArray(o) ||
      Object.entries(o).some(([k, v]) =>
        k === "volumeWeight"
          ? !Number.isFinite(v) || v < 0 || v > 1
          : !["multiScale", "radar"].includes(k) || typeof v !== "boolean",
      ))
  )
    fail();
  const { preset, series, symbol, from, to, scope, filters, logic } = raw;
  if ([preset, series, symbol].filter((x) => x != null).length !== 1) fail();
  const ticker = (x) => typeof x === "string" && /^[A-Z][A-Z0-9]{2}$/.test(x);
  if (preset != null && (typeof preset !== "string" || !Object.hasOwn(templates, preset))) fail();
  if (
    series != null &&
    (!Array.isArray(series) ||
      series.length < 3 ||
      series.length > 512 ||
      !series.every((x) => Number.isFinite(x) && x >= 0 && x <= 1) ||
      !normalize(series) ||
      !normalize(sample(series, 128)))
  )
    fail();
  if (
    symbol != null &&
    (!ticker(symbol) ||
      [from, to].some(
        (x) =>
          x != null &&
          (typeof x !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(x) ||
            !Number.isFinite(Date.parse(x)) ||
            new Date(x).toISOString().slice(0, 10) !== x),
      ) ||
      (from && to && from > to))
  )
    fail();
  if (scope != null && (!Array.isArray(scope) || !scope.length || scope.length > 500 || !scope.every(ticker)))
    fail();
  if (
    !Array.isArray(filters) ||
    filters.length > rules.length ||
    !filters.every((x) => rules.includes(x)) ||
    !["all", "any"].includes(logic)
  )
    fail();
  return {
    ...(o ? { proOptions: { ...o } } : {}),
    window: raw.window,
    mode: raw.mode,
    where: raw.where,
    min: raw.min,
    preset,
    series,
    symbol,
    from: symbol ? from : undefined,
    to: symbol ? to : undefined,
    scope: scope ? [...new Set(scope)].sort() : null,
    filters: [...new Set(filters)].sort(),
    logic,
  };
}
export function normalize(a) {
  const lo = Math.min(...a),
    span = Math.max(...a) - lo;
  return span > 1e-10 ? a.map((x) => (x - lo) / span) : null;
}
export function sample(a, n) {
  const result = new Array(n);
  for (let j = 0; j < n; j++) {
    const t = (j * (a.length - 1)) / (n - 1),
      i = Math.floor(t);
    result[j] = a[i] + (a[Math.min(i + 1, a.length - 1)] - a[i]) * (t - i);
  }
  return result;
}
// Vertical-error simplification preserves the direction and time of salient pivots.
function knots(y) {
  const points = [0];
  function split(l, r) {
    let best = 0.085,
      k = -1;
    for (let i = l + 1; i < r; i++) {
      const d = Math.abs(y[i] - y[l] - ((y[r] - y[l]) * (i - l)) / (r - l));
      if (d > best) {
        best = d;
        k = i;
      }
    }
    if (k < 0) return;
    split(l, k);
    points.push(k);
    split(k, r);
  }
  split(0, y.length - 1);
  points.push(y.length - 1);
  // Đoạn ngang tuyệt đối sinh hai mốc bằng giá: gộp lại trước khi lọc, nếu không mất luôn đỉnh của hình thang.
  const steps = points.filter((i, j) => !j || j === points.length - 1 || Math.abs(y[i] - y[points[j - 1]]) > 1e-6);
  return steps.filter(
    (i, j) => !j || j === steps.length - 1 || (y[i] - y[steps[j - 1]]) * (y[steps[j + 1]] - y[i]) < 0,
  );
}
export function dtw(a, b) {
  const n = a.length,
    w = Math.ceil(n * 0.1);
  let prev = new Float64Array(n + 1).fill(Infinity),
    len = new Uint16Array(n + 1),
    next = prev.slice(),
    sizes = len.slice();
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    next.fill(Infinity);
    for (let j = Math.max(1, i - w); j <= Math.min(n, i + w); j++) {
      let d = prev[j - 1],
        k = len[j - 1];
      if (prev[j] < d) {
        d = prev[j];
        k = len[j];
      }
      if (next[j - 1] < d) {
        d = next[j - 1];
        k = sizes[j - 1];
      }
      next[j] = d + (a[i - 1] - b[j - 1]) ** 2;
      sizes[j] = k + 1;
    }
    [prev, next] = [next, prev];
    [len, sizes] = [sizes, len];
  }
  return 100 * (1 - Math.sqrt(prev[n] / len[n]));
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
export function prepare(path) {
  const x = normalize(sample(path, 128));
  if (!x) throw new Error("Đường mẫu phẳng");
  const avg = mean(x);
  // `origin`: đường gốc chưa nén, để cửa sổ dài hơn 128 phiên so với đúng nó thay vì bản đã nén rồi giãn lại.
  return { x, origin: path.length > 128 ? normalize(path) : x, envelope: buildKeoghEnvelope(x), p: knots(x), avg, v: x.reduce((s, t) => s + (t - avg) ** 2, 0) };
}
// Long templates repeat at the same three scales across the universe.
const referenceCache = new WeakMap();
export function match(q, raw, mode, preset, floor, nearFloor, coiling) {
  let lo = Infinity,
    hi = -Infinity;
  for (const price of raw) {
    lo = Math.min(lo, price);
    hi = Math.max(hi, price);
  }
  if (!(lo > 0) || hi / lo < 1.03) return null;
  const { x, p, avg, v } = q,
    n = x.length,
    y = sample(raw, n);
  let ymin = Infinity,
    ymax = -Infinity;
  for (const price of y) {
    ymin = Math.min(ymin, price);
    ymax = Math.max(ymax, price);
  }
  if (!(ymax - ymin > 1e-10)) return null;
  for (let i = 0; i < n; i++) y[i] = (y[i] - ymin) / (ymax - ymin);
  let err = 0,
    cov = 0,
    vy = 0,
    curv = 0;
  const m = mean(y);
  for (let i = 0; i < n; i++) {
    err += (x[i] - y[i]) ** 2;
    cov += (x[i] - avg) * (y[i] - m);
    vy += (y[i] - m) ** 2;
    if (i > 1) curv += Math.abs(x[i] - 2 * x[i - 1] + x[i - 2] - (y[i] - 2 * y[i - 1] + y[i - 2]));
  }
  const rho = Math.max(-1, Math.min(1, cov / Math.sqrt(v * vy)));
  // Check original observations too, so a narrow excursion between grid points is not invisible.
  let originalError = 0;
  if (raw.length > n) {
    const bySize = referenceCache.get(q) ?? new Map();
    if (!bySize.has(raw.length)) bySize.set(raw.length, sample(q.origin ?? x, raw.length));
    referenceCache.set(q, bySize);
    const reference = bySize.get(raw.length);
    for (let i = 0; i < raw.length; i++) originalError += ((raw[i] - lo) / (hi - lo) - reference[i]) ** 2;
  }
  const shape = 100 * (1 - Math.sqrt(Math.max(err / n, originalError / raw.length))),
    reasons = [];
  if (rho < 0.75) reasons.push("Tương quan dưới 0,75");
  let swing = 0,
    duration = 0;
  const depths = [],
    lows = [];
  const center = (j) => Math.round((p[j] * (raw.length - 1)) / (n - 1));
  function highAt(j) {
    const a = j ? Math.floor((center(j - 1) + center(j)) / 2) + 1 : 0;
    const b = j === p.length - 1 ? raw.length - 1 : Math.floor((center(j) + center(j + 1)) / 2);
    let peak = a;
    for (let k = a + 1; k <= b; k++) if (raw[k] > raw[peak]) peak = k;
    return peak;
  }
  // Mốc thật của từng đỉnh/đáy mẫu trong ±6 điểm lưới (≈5% cửa sổ): hình đúng nhưng lệch vài phiên không bị loại oan.
  const near = 6,
    knot = [];
  for (let j = 0; j < p.length; j++) {
    const up = j ? x[p[j]] > x[p[j - 1]] : x[p[0]] > x[p[1]];
    const from = Math.max(j ? knot[j - 1] + 1 : 0, p[j] - near),
      to = Math.min(n - 1, p[j] + near);
    let best = Math.min(from, n - 1);
    for (let k = best + 1; k <= to; k++) if (up ? y[k] > y[best] : y[k] < y[best]) best = k;
    knot.push(best);
  }
  for (let j = 1; j < p.length; j++) {
    const l = p[j - 1],
      r = p[j],
      dx = x[r] - x[l],
      dy = y[r] - y[l];
    const tail = Math.ceil(0.88 * (n - 1));
    const relax =
      coiling?.state === "COILING_READY" && j === p.length - 1 && dx > 0 && (l >= tail || y[tail] >= y[l]);
    // Nhịp phải cùng hướng và đi được ít nhất 1/4 biên độ của mẫu, để nhiễu quanh mốc không được tính là một nhịp.
    const leg = y[knot[j]] - y[knot[j - 1]];
    if (!relax && leg * Math.sign(dx) < 0.25 * Math.abs(dx) && !reasons.includes("Khác hướng nhịp")) reasons.push("Khác hướng nhịp");
    swing += Math.min(1, Math.abs(dx - dy));
    let peak = r,
      expected = r;
    for (let k = Math.max(l + 1, r - 6); k <= Math.min(n - 1, r + 6); k++) {
      if ((y[k] - y[peak]) * dx > 0) peak = k;
      if ((x[k] - x[expected]) * dx > 0) expected = k;
    }
    duration += Math.min(1, Math.abs(peak - expected) / 6);
    if (dx < 0) {
      const start = highAt(j - 1),
        end = j + 1 < p.length ? highAt(j + 1) : raw.length;
      if (start >= end || end > raw.length) {
        if (!reasons.includes("Thiếu nến cho nhịp")) reasons.push("Thiếu nến cho nhịp");
        continue;
      }
      const top = raw[start],
        bottom = Math.min(...raw.slice(start, end));
      lows.push(bottom);
      depths.push((top - bottom) / top);
    }
  }
  if (
    preset === "vcp" &&
    (depths.length < 2 ||
      lows.some((v, i) => i > 0 && v <= lows[i - 1]) ||
      depths.some((d, k) => d <= 0 || (k && d >= depths[k - 1])))
  )
    reasons.push("Nhịp hồi chưa co hẹp");
  const parts = {
    shape,
    correlation: 50 * (1 + rho),
    swing: 100 * (1 - swing / (p.length - 1)),
    duration: 100 * (1 - duration / (p.length - 1)),
    curvature: 100 * Math.max(0, 1 - curv / (n - 2)),
    dtw: null,
  };
  let score = shape;
  if (mode === "advanced") {
    if (floor != null && reasons.length) return null;
    const bound = floor ?? (reasons.length ? nearFloor : null);
    if (bound != null) {
      const { upper, lower } = q.envelope;
      // DTW divides by path length, at most 2n-1, not n. Bound the full weighted score.
      const maxDtw = 100 * (1 - lbKeogh(y, upper, lower) * Math.sqrt(n / (2 * n - 1)));
      if (
        0.35 * shape +
          0.2 * maxDtw +
          0.15 * parts.correlation +
          0.15 * parts.swing +
          0.1 * parts.duration +
          0.05 * parts.curvature <
        bound - 1e-9
      )
        return null;
    }
    parts.dtw = dtw(x, y);
    score =
      0.35 * shape +
      0.2 * parts.dtw +
      0.15 * parts.correlation +
      0.15 * parts.swing +
      0.1 * parts.duration +
      0.05 * parts.curvature;
  }
  return { score: Math.min(100, score), parts, reasons, depths };
}
export function indicators(bars, pos) {
  const prices = bars.map((b) => b.close),
    out = {};
  let run = 0;
  out.contiguous = bars.map((b, i) => {
    if (pos && i && pos.get(b.date) !== pos.get(bars[i - 1].date) + 1) run = 0;
    return ++run;
  });
  for (const n of [10, 20, 50, 200]) {
    let value = 0;
    out[n] = prices.map((p, i) => {
      if (out.contiguous[i] < n) return null;
      value = out.contiguous[i] === n ? mean(prices.slice(i + 1 - n, i + 1)) : value + ((p - value) * 2) / (n + 1);
      return value;
    });
  }
  return out;
}
export function evaluate(filters, bars, i, ema) {
  if (!filters.length) return {};
  const c = bars[i].close,
    at = (n, k = i) => ema[n][k],
    e = at(20),
    prior = at(20, i - 1),
    available = ema.contiguous?.[i] ?? i + 1;
  const result = {};
  for (const id of filters) {
    let pass = null;
    if (id.startsWith("C")) {
      const a = at(+id.slice(1));
      if (a != null) pass = c > a;
    } else if (id.includes(">")) {
      const [a, b] = id.split(">").map((n) => at(+n));
      if (a != null && b != null) pass = a > b;
    } else if (id === "rsi" && available >= 15) {
      const changes = bars.slice(i - 13, i + 1).map((b, k) => b.close - bars[i - 14 + k].close);
      if (changes.some((x) => x !== 0)) pass = mean(changes) > 0;
    } else if (available >= (["near", "retest", "cluster", "cmf", "liquid"].includes(id) ? 20 : 21)) {
      const recent = bars.slice(i - 19, i + 1),
        d = id === "obv" ? recent.map((b, k) => b.close - bars[i - 20 + k].close) : [];
      if (id === "cross") pass = c > e && bars[i - 1].close <= prior;
      if (id === "rising") pass = e > prior;
      if (id === "retest") pass = bars[i].low <= e && c >= e;
      if (id === "near") pass = Math.abs(c / e - 1) <= 0.02;
      if (id === "cluster" && at(50) != null)
        pass = Math.max(e, at(10), at(50)) / Math.min(e, at(10), at(50)) <= 1.03;
      if (id === "roc") pass = c > bars[i - 20].close;

      const vol = (id === "rvol" ? bars.slice(i - 20, i + 1) : recent).map((b) =>
        b.missingVolume ? null : b.volume,
      );
      if (vol.every((x) => Number.isFinite(x) && x >= 0)) {
        const base = mean(vol.slice(0, 20));
        if (id === "rvol" && base > 0) pass = vol[20] >= 1.5 * base;
        if (id === "obv") pass = mean(recent.map((b, k) => Math.sign(d[k]) * b.volume)) > 0;
        if (id === "cmf" && vol.some((x) => x > 0))
          pass =
            mean(
              recent.map((b) =>
                b.high > b.low ? (b.volume * (2 * b.close - b.low - b.high)) / (b.high - b.low) : 0,
              ),
            ) > 0;
        if (id === "liquid" && recent.every((b) => Number.isFinite(b.value)))
          pass =
            mean(
              recent
                .map((b) => b.value)
                .sort((a, b) => a - b)
                .slice(9, 11),
            ) >= 5e9;
      }
    }
    result[id] = pass === null ? "UNKNOWN" : pass ? "PASS" : "FAIL";
  }
  return result;
}
