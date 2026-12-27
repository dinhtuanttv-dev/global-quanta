// EMA-Z (T-244): vùng EMA21/50/80–100/MA200. Tiêu chí khoá ở EMAZ-prereg.md. Hàm thuần, không đọc tệp.
import { emaSeries, median60, percentile, fillable, bootIndexes, mean, P3 } from "./maR3.js";

export const EZ = {
  groups: { G1: { lines: [["E", 21]], K: 5, fake: "F1" }, G2: { lines: [["E", 50]], K: 10, fake: "F2" }, G3: { lines: [["E", 80], ["E", 100]], K: 10, fake: "F3" }, G4: { lines: [["S", 200]], K: 15, fake: "F4" } },
  fakes: { F1: { lines: [["E", 28]], K: 5 }, F2: { lines: [["E", 65]], K: 10 }, F3: { lines: [["E", 130]], K: 10 }, F4: { lines: [["S", 160]], K: 15 } },
  fee: 0.003, horizons: [10, 20, 60], boot: 5000, block: 40, seed: 20261226, split: "2018-01-01", from: "2014-01-01",
};
export const FILTERS = ["can", "bung", "canNen", "pin", "vni", "manh", "doc", "nong", "canBung", "pinBung"];

export function zone(s, lines) {
  const series = lines.map(([type, len]) => (type === "E" ? emaSeries(s.c, len) : s.c.map((_, i) => s.sma(i, len))));
  return { U: s.c.map((_, i) => Math.max(...series.map((x) => x[i] ?? NaN))), B: s.c.map((_, i) => Math.min(...series.map((x) => x[i] ?? NaN))) };
}

/** Các đợt kéo ngược của một mã với một vùng. Chỉ số là phiên của mã; mọi mốc chỉ dùng dữ liệu đến mốc đó. */
export function episodes(s, { U, B }, K) {
  const out = [];
  let after = 0;
  for (let i = P3.minSessions; i < s.n; i++) {
    if (i - 20 < after) continue;
    const u = U[i - 1], a = s.atr[i - 1];
    if (!(u > 0) || !(a > 0) || !(s.l[i] <= u * 1.005) || !(s.c[i - 1] > u * 1.005)) continue;
    let above = 0, top = 0;
    for (let j = i - 20; j < i; j++) { if (s.c[j] > U[j]) above++; if (s.h[j] > top) top = s.h[j]; }
    if (above < 16 || top < u + 1.5 * a) continue;
    if (!(median60(s, s.d[i - 1]) >= P3.minValue60)) continue;
    const e = { t0: i, a, r: null, base: null, brk: null, depth: 0, end: null };
    const broke = (j) => s.l[j] / B[j - 1] - 1 < -0.05 - 1e-9;
    let j = i;
    for (; j < i + K && j < s.n; j++) {
      e.depth = Math.min(e.depth, s.l[j] / B[j - 1] - 1);
      if (broke(j)) { e.brk = j; break; }
      if (s.c[j] > U[j]) { e.r = j; break; }
    }
    if (e.r == null) e.end = e.brk ?? Math.min(i + K - 1, s.n - 1);
    else {
      let seen = e.r; // phiên cuối đã kiểm gãy
      for (let w = e.r; w <= e.r + 10 && w + 4 < s.n && e.brk == null && e.base == null; w++) {
        let ok = true, hi = 0, lo = Infinity;
        for (let q = w; q <= w + 4; q++) {
          if (q > seen) { seen = q; if (broke(q)) { e.brk = q; break; } }
          if (!(s.c[q] >= U[q] * 0.995)) ok = false;
          hi = Math.max(hi, s.h[q]); lo = Math.min(lo, s.l[q]);
        }
        if (e.brk == null && ok && hi - lo <= 2.5 * e.a) e.base = w + 4;
      }
      if (e.base == null) for (let q = seen + 1; q <= e.r + 14 && q < s.n && e.brk == null; q++) if (broke(q)) e.brk = q;
      e.end = e.brk ?? e.base ?? Math.min(e.r + 14, s.n - 1);
    }
    out.push(e);
    after = e.end + 1;
  }
  return out;
}

export function isPin(s, j, U, a) {
  const range = s.h[j] - s.l[j], body = Math.abs(s.c[j] - s.o[j]), low = Math.min(s.o[j], s.c[j]) - s.l[j], up = s.h[j] - Math.max(s.o[j], s.c[j]);
  return range >= 0.8 * a && low >= 2 * body && low >= 0.6 * range && up <= 0.2 * range && s.c[j] >= U[j] && s.l[j] <= U[j - 1] * 1.005;
}

/** Cờ khối lượng / nến / độ dốc của một đợt (không gồm bối cảnh thị trường và sức mạnh). base chỉ dùng cho điểm mua B. */
export function volumeFlags(s, z, e, entry) {
  const V = (j) => s.value[j] / s.c[j], avg = (from, to) => { let x = 0; for (let j = from; j <= to; j++) x += V(j); return x / (to - from + 1); };
  const prior = Array.from({ length: 50 }, (_, k) => V(e.t0 - 55 + k)).sort((a, b) => a - b), v0 = (prior[24] + prior[25]) / 2;
  const at = entry === "X" ? e.brk : e.r;
  let pin = false;
  for (let j = e.t0; j <= at; j++) if (isPin(s, j, z.U, e.a)) pin = true;
  const can = avg(at - 5, at - 1) < 0.8 * v0, bung = V(at) >= 1.5 * v0;
  return {
    can, bung, canNen: entry === "B" && avg(e.base - 4, e.base) < 0.8 * v0, pin, doc: z.U[e.t0 - 1] > z.U[e.t0 - 21],
    nong: (entry === "B" ? depthTo(s, z, e, e.r) : depthTo(s, z, e, at)) >= -0.01 - 1e-9, canBung: can && bung, pinBung: pin && bung,
  };
}
const depthTo = (s, z, e, to) => { let d = 0; for (let j = e.t0; j <= to; j++) d = Math.min(d, s.l[j] / z.B[j - 1] - 1); return d; };

/** Mua ở mở cửa phiên lịch sau phiên tín hiệu i. {miss} nếu không mua được. end20 = phiên lịch biết kết quả 20 phiên. */
export function trade(s, i, days) {
  const cal = s.d[i] + 1, e = cal < days ? s.own[cal] : -1;
  if (e < 0) return { miss: "khongKhop" };
  if (!fillable(s, e, "buy")) return { miss: "kichTran" };
  const price = s.o[e], net = (ratio) => (ratio * (1 - EZ.fee)) / (1 + EZ.fee) - 1, out = {};
  for (const h of EZ.horizons) {
    let ratio = null;
    let c = cal + h;
    for (; c < days && ratio == null; c++) { const k = s.own[c]; if (k >= 0 && fillable(s, k, "sell")) ratio = s.o[k] / price; }
    if (h === 20) out.end20 = ratio == null ? days - 1 : c - 1;
    out[`r${h}`] = net(ratio ?? s.c[s.n - 1] / price);
  }
  out.bar = 0;
  for (let c = cal + 3; c <= cal + 40 && c < days; c++) {
    const k = s.own[c];
    if (k < 0) continue;
    if (s.o[k] <= 0.93 * price * (1 + 1e-9) || s.l[k] <= 0.93 * price * (1 + 1e-9)) { out.bar = -1; break; }
    if (s.h[k] >= 1.1 * price * (1 - 1e-9)) { out.bar = 1; break; }
  }
  out.mfe = 0; out.mae = 0;
  for (let k = e; k < s.n && s.d[k] < cal + 20; k++) { out.mfe = Math.max(out.mfe, s.h[k] / price - 1); out.mae = Math.min(out.mae, s.l[k] / price - 1); }
  return out;
}

/** Rổ một ngày cho đối chứng: hạng phần trăm động lượng 120 phiên, ATR/giá, GTGD60. */
export function dayUniverse(stocks, d) {
  const names = [];
  for (const s of stocks) {
    const i = s.own[d];
    if (i < P3.minSessions - 1 || !(s.atr[i] > 0)) continue;
    const liq = median60(s, d);
    if (liq >= P3.minValue60) names.push({ s, i, liq, mom: s.c[i] / s.c[i - 120] - 1, atrp: s.atr[i] / s.c[i] });
  }
  if (names.length > 1) for (const k of ["mom", "atrp", "liq"]) percentile(names.map((x) => x[k])).forEach((v, n) => { names[n][`p_${k}`] = v; });
  return new Map(names.map((x) => [x.s, x]));
}

/** Hạng của một mã ngoài rổ, so với rổ ngày đó. */
export function outsider(universe, s, d) {
  const i = s.own[d];
  if (i < 120 || !(s.atr[i] > 0)) return null;
  const me = { s, i, liq: median60(s, d), mom: s.c[i] / s.c[i - 120] - 1, atrp: s.atr[i] / s.c[i] }, all = [...universe.values()];
  for (const k of ["mom", "atrp", "liq"]) me[`p_${k}`] = Math.min(1, all.filter((x) => x[k] < me[k]).length / Math.max(1, all.length - 1));
  return me;
}
export function matches(universe, s, eligible, me = universe.get(s)) {
  if (!me) return [];
  const out = [];
  for (const x of universe.values()) {
    if (x.s === s || !eligible(x)) continue;
    const diff = ["p_mom", "p_atrp", "p_liq"].map((k) => Math.abs(x[k] - me[k]));
    if (Math.max(...diff) <= 0.25 + 1e-9) out.push({ x, dist: diff[0] + diff[1] + diff[2] });
  }
  return out.sort((a, b) => a.dist - b.dist || (a.x.s.code < b.x.s.code ? -1 : 1)).map((o) => o.x);
}

/** Đối chứng không được đang trong đợt cùng nhóm, cũng không vừa bắt đầu đợt trong 10 phiên lịch (chỉ dùng quá khứ). */
export const busy = (s, eps, d) => eps.some((e) => s.d[e.t0] <= d && (s.d[e.end] >= d || d - s.d[e.t0] < 10));

// ---------------------------------------------------------------- bootstrap theo ngày
/** rows: [{day, v}]. Trả TB theo sự kiện, KTC 95% và p một phía (tỷ lệ mẫu lặp ≤ 0). */
export function makeBoot(days, opts = {}, offset = 0) {
  const idx = bootIndexes(days, { boot: opts.boot ?? EZ.boot, block: opts.block ?? EZ.block, seed: opts.seed ?? EZ.seed });
  const tally = (rows) => {
    const sum = new Float64Array(days), cnt = new Float64Array(days);
    for (const { day, v } of rows) { sum[day - offset] += v; cnt[day - offset]++; }
    return [sum, cnt];
  };
  /** base có: ước lượng TB(rows) − TB(base), cả hai lấy lại theo cùng chuỗi ngày. */
  return (rows, base = null) => {
    if (!rows.length) return { n: 0 };
    const [sum, cnt] = tally(rows), other = base ? tally(base) : null, reps = [];
    for (const ix of idx) {
      let a = 0, b = 0, c = 0, d = 0;
      for (const i of ix) { a += sum[i]; b += cnt[i]; if (other) { c += other[0][i]; d += other[1][i]; } }
      if (b && (!other || d)) reps.push(a / b - (other ? c / d : 0));
    }
    reps.sort((x, y) => x - y);
    const q = (p) => reps[Math.min(reps.length - 1, Math.floor(p * reps.length))];
    const center = mean(rows.map((r) => r.v)) - (base ? mean(base.map((r) => r.v)) : 0);
    return { n: rows.length, mean: center, lo: q(0.025), hi: q(0.975), p: (reps.filter((x) => x <= 0).length + 1) / (reps.length + 1) };
  };
}
export function holm(ps) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]), out = new Array(ps.length);
  let run = 0;
  order.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, p * (ps.length - k))); out[i] = run; });
  return out;
}
