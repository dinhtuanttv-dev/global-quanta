// MA-r2: chạm đường MA thật so chạm đường giả. Tiêu chí khoá ở MA-r2-prereg.md. Hàm thuần, không đọc tệp.
import { rng } from "./ml.js";
import { P, FEATURES, movingAverage, featuresAt, trade, weekKey } from "./maR1.js";

export const P2 = {
  zones: {
    "34-65": { lens: [34, 50, 65], u: [0.02, 0.06], confirm: true },
    "89-150": { lens: [89, 100, 130, 150], u: [0.03, 0.08], confirm: true },
    "180-220": { lens: [180, 200, 220], u: [0.03, 0.08], confirm: true },
    "8-21": { lens: [8, 10, 13, 20, 21], u: [0.03, 0.08], confirm: false },
  },
  maxGapDays: 14, smd: 0.1, seed: 7, boot: 5000, blockWeeks: 4, feePct: 0.6, halfSplit: "2018-01-01",
  sensitivitySeeds: Array.from({ length: 20 }, (_, i) => 8 + i),
};
export const TYPES = ["SMA", "EMA"];
export const linesOf = (s, lens) => TYPES.flatMap((type) => lens.map((len) => ({ type, len, ma: movingAverage(s.c, len, type) })));

/** Hệ số đường giả mỗi mã: [chiều +, chiều −], rút tuần tự theo thứ tự mã truyền vào. */
export function fakeFactors(count, [lo, hi], seed = P2.seed) {
  const R = rng(seed);
  return Array.from({ length: count }, () => [1, -1].map((sign) => Math.exp(sign * (lo + (hi - lo) * R()))));
}

/** Phiên có sự kiện của một bộ đường (nạp → chạm, nghỉ ≥ 10 phiên, đủ điều kiện). factor nhân đường lên/xuống. */
export function touches(s, lines, factor = 1) {
  const hit = new Array(s.n).fill(false);
  for (const { ma } of lines) {
    let armed = false;
    for (let i = 1; i < s.n; i++) {
      const L = ma[i - 1] == null ? null : ma[i - 1] * factor, A = s.atr[i - 1];
      if (L == null || !(A > 0)) continue;
      if (armed && s.l[i] <= L + P.touch * A) { armed = false; hit[i] = true; }
      if (s.c[i] >= L + P.arm * A) armed = true;
    }
  }
  const out = [];
  let last = -Infinity;
  for (let i = P.history; i < s.n; i++) if (hit[i] && s.elig[i] && i - last >= P.cooldown) { last = i; out.push(i); }
  return out;
}

/** Sự kiện thật và giả của một vùng. Sự kiện giả trùng (mã, phiên) với sự kiện thật bị bỏ. */
export function zoneEvents(stocks, lens, factors, pick = () => true) {
  const real = [], fake = [], dup = [];
  let overlap = 0;
  stocks.forEach((s, k) => {
    const lines = linesOf(s, lens).filter(pick), own = touches(s, lines), set = new Set(own);
    for (const i of own) real.push({ s, i, date: s.date[i], sym: s.sym });
    factors[k].forEach((factor, side) => {
      for (const i of touches(s, lines, factor)) {
        const e = { s, i, date: s.date[i], sym: s.sym, side: side === 0 ? "tren" : "duoi" };
        if (set.has(i)) { overlap++; dup.push(e); } else fake.push(e);
      }
    });
  });
  return { real, fake, dup, overlap };
}

export function smd(real, fake) {
  const R = real.map((e) => featuresAt(e.s, e.i)), F = fake.map((e) => featuresAt(e.s, e.i));
  return Object.fromEntries(FEATURES.map((name, j) => {
    const mr = R.reduce((a, x) => a + x[j], 0) / R.length, mf = F.reduce((a, x) => a + x[j], 0) / F.length;
    const sd = Math.sqrt(R.reduce((a, x) => a + (x[j] - mr) ** 2, 0) / R.length) || 1;
    return [name, Math.abs(mr - mf) / sd];
  }));
}
export const balanced = (m) => Object.values(m).every((v) => v <= P2.smd);

const DAY = 86400000;
/** Giao dịch MA-r1, thêm: không có phiên kế trong 14 ngày lịch thì bỏ. */
export function tradeOf(s, i) {
  if (i + 1 >= s.n || (Date.parse(s.date[i + 1]) - Date.parse(s.date[i])) / DAY > P2.maxGapDays) return null;
  return trade(s, i);
}

// ---------------------------------------------------------------- thống kê: hiệu hai nhóm, khối tuần dùng chung
/** Gộp theo tuần: [tổng A, đếm A, tổng B, đếm B] theo thứ tự thời gian. */
export function weekly(a, b, key) {
  const map = new Map();
  const add = (rows, off) => {
    for (const r of rows) {
      const k = weekKey(r.date), g = map.get(k) ?? [0, 0, 0, 0];
      g[off] += r[key]; g[off + 1]++; map.set(k, g);
    }
  };
  add(a, 0); add(b, 2);
  return [...map.keys()].sort().map((k) => map.get(k));
}

export function weekIndexes(W, { boot = P2.boot, block = P2.blockWeeks, seed = P2.seed } = {}) {
  const R = rng(seed);
  return Array.from({ length: boot }, () => {
    const idx = new Array(W);
    let i = Math.floor(R() * W);
    for (let g = 0; g < W; g++) { idx[g] = i; i = R() < 1 / block ? Math.floor(R() * W) : (i + 1) % W; }
    return idx;
  });
}

const diffOf = (s) => (s[1] ? s[0] / s[1] : 0) - (s[3] ? s[2] / s[3] : 0);

/** TB(a) − TB(b) theo key; b rỗng thì là TB(a). p một phía H0: ≤ 0. */
export function bootDiff(a, b, key, opts) {
  if (!a.length) return { n: 0, mean: null, ci: null, p: null };
  const weeks = weekly(a, b, key), total = [0, 0, 0, 0];
  for (const w of weeks) for (let j = 0; j < 4; j++) total[j] += w[j];
  const reps = weekIndexes(weeks.length, opts).map((idx) => {
    const s = [0, 0, 0, 0];
    for (const g of idx) for (let j = 0; j < 4; j++) s[j] += weeks[g][j];
    return diffOf(s);
  }).sort((x, y) => x - y);
  const B = reps.length;
  return {
    n: a.length, mean: diffOf(total),
    ci: [reps[Math.floor(0.025 * B)], reps[Math.floor(0.975 * B)]],
    p: (reps.filter((m) => m <= 0).length + 1) / (B + 1),
  };
}

/** Romano–Wolf bước xuống (một phía) cho nhiều hiệu, dùng chung chỉ số tuần. tests: [{a, b}] theo key. */
export function romanoWolf(tests, key, { boot = P2.boot, block = P2.blockWeeks, seed = P2.seed } = {}) {
  const allWeeks = [...new Set(tests.flatMap((t) => [...t.a, ...t.b].map((r) => weekKey(r.date))))].sort(), pos = new Map(allWeeks.map((w, i) => [w, i]));
  const idx = weekIndexes(allWeeks.length, { boot, block, seed });
  const series = tests.map(({ a, b }) => {
    const weeks = allWeeks.map(() => [0, 0, 0, 0]), total = [0, 0, 0, 0];
    for (const [rows, off] of [[a, 0], [b, 2]]) for (const r of rows) {
      const g = weeks[pos.get(weekKey(r.date))];
      g[off] += r[key]; g[off + 1]++; total[off] += r[key]; total[off + 1]++;
    }
    const est = diffOf(total);
    const reps = idx.map((ix) => { const s = [0, 0, 0, 0]; for (const g of ix) for (let j = 0; j < 4; j++) s[j] += weeks[g][j]; return diffOf(s) - est; });
    const sd = Math.sqrt(reps.reduce((s, x) => s + x * x, 0) / reps.length) || 1;
    return { est, t: est / sd, star: reps.map((x) => x / sd) };
  });
  const order = series.map((_, i) => i).sort((i, j) => series[j].t - series[i].t), adj = new Array(tests.length);
  let run = 0;
  order.forEach((i, k) => {
    const rest = order.slice(k);
    let count = 0;
    for (let b = 0; b < boot; b++) if (Math.max(...rest.map((j) => series[j].star[b])) >= series[i].t) count++;
    run = Math.max(run, (count + 1) / (boot + 1));
    adj[i] = run;
  });
  return series.map((s, i) => ({ mean: s.est, p: adj[i] }));
}
