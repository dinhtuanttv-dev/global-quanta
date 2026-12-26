// MA-r3: điểm xu hướng từ nhiều đường trung bình. Tiêu chí khoá ở MA-r3-prereg.md. Hàm thuần, không đọc tệp.
import { rng } from "./ml.js";

export const P3 = {
  devEnd: "2020-12-31", minSessions: 252, minValue60: 5e9, minNames: 60, horizon: 21, step: 5, books: 4, period: 20,
  buyFrac: 0.2, holdFrac: 0.4, fee: 0.003, boot: 10000, block: 6, seed: 20261226, placebo: 500, maxTurnover: 0.6,
  lines: [5, 10, 20, 34, 50, 65, 100, 150, 200], s1Max: 36, s1Min: 24,
};
export const PARTS = ["V", "D", "K", "N", "G"];

// ---------------------------------------------------------------- chuỗi một mã
/** px: [ngày, adO, adH, adL, adC, close, nmValue, nmVolume, …]; raw: Map ngày → dòng pa-ohlcv; cal: Map ngày → chỉ số lịch. */
export function prepareStock(code, px, raw, cal, delisted = false, end = P3.devEnd) {
  const inRange = px.filter((r) => r[0] <= end && cal.has(r[0]));
  const rows = inRange.filter((r) => r[1] > 0 && r[2] > 0 && r[3] > 0 && r[4] > 0 && r[5] > 0 && r[7] > 0);
  const n = rows.length;
  const s = {
    code, n, delisted, rowsTotal: inRange.length, rowsDropped: inRange.length - n,
    d: rows.map((r) => cal.get(r[0])), o: rows.map((r) => r[1]), c: rows.map((r) => r[4]), close: rows.map((r) => r[5]), value: rows.map((r) => r[6] || 0),
    h: rows.map((r) => Math.max(r[1], r[2], r[3], r[4])), l: rows.map((r) => Math.min(r[1], r[2], r[3], r[4])),
    ex: rows.map((r) => raw.get(r[0])?.[10] ?? null), ceil: rows.map((r) => raw.get(r[0])?.[6] ?? null), floor: rows.map((r) => raw.get(r[0])?.[7] ?? null),
    own: new Int32Array(cal.size).fill(-1),
  };
  s.d.forEach((d, i) => { s.own[d] = i; });
  const sumC = new Array(n + 1).fill(0), sumV = new Array(n + 1).fill(0), signed = new Array(n + 1).fill(0);
  for (let i = 0; i < n; i++) {
    sumC[i + 1] = sumC[i] + s.c[i];
    sumV[i + 1] = sumV[i] + s.value[i];
    signed[i + 1] = signed[i] + (i ? Math.sign(s.c[i] - s.c[i - 1]) * s.value[i] : 0);
  }
  s.sma = (i, len) => (i >= len - 1 ? (sumC[i + 1] - sumC[i + 1 - len]) / len : null);
  s.meanValue = (i, len) => (sumV[i + 1] - sumV[i + 1 - len]) / len;
  s.signedShare = (i, len) => { const v = sumV[i + 1] - sumV[i + 1 - len]; return v > 0 ? (signed[i + 1] - signed[i + 1 - len]) / v : null; };
  s.atr = new Array(n).fill(null);
  let tr14 = 0;
  for (let i = 0; i < n; i++) {
    const tr = i ? Math.max(s.h[i] - s.l[i], Math.abs(s.h[i] - s.c[i - 1]), Math.abs(s.l[i] - s.c[i - 1])) : s.h[i] - s.l[i];
    if (i < 14) { tr14 += tr; if (i === 13) s.atr[i] = tr14 / 14; } else s.atr[i] = (s.atr[i - 1] * 13 + tr) / 14;
  }
  return s;
}

/** EMA hệ số 2/(L+1), mồi SMA L. */
export function emaSeries(c, len) {
  const out = new Array(c.length).fill(null);
  let sum = 0;
  for (let i = 0; i < c.length; i++) {
    if (i < len) { sum += c[i]; if (i === len - 1) out[i] = sum / len; } else out[i] = out[i - 1] + (2 / (len + 1)) * (c[i] - out[i - 1]);
  }
  return out;
}

export function median60(s, d) {
  const x = new Array(60);
  for (let k = 0; k < 60; k++) { const c = d - k, i = c >= 0 ? s.own[c] : -1; x[k] = i >= 0 ? s.value[i] : 0; }
  x.sort((a, b) => a - b);
  return (x[29] + x[30]) / 2;
}

/** Đặc trưng thô tại phiên lịch d, chỉ dùng dữ liệu đến d. null nếu mã ngoài rổ. */
export function featuresOn(s, d) {
  const i = d < s.own.length ? s.own[d] : -1;
  if (i < P3.minSessions - 1 || !(s.atr[i] > 0)) return null;
  const value60 = median60(s, d);
  if (!(value60 >= P3.minValue60)) return null;
  const dist = (len) => (s.c[i] - s.sma(i, len)) / s.atr[i], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const K = s.signedShare(i, 126), g = s.meanValue(i, 200);
  if (K == null || !(g > 0) || !(s.meanValue(i, 20) > 0)) return null;
  return {
    code: s.code, s, i, value60,
    V: mean([50, 100].map(dist)), D: mean([150, 200].map(dist)), K, N: mean([5, 10, 20].map(dist)), G: Math.log(s.meanValue(i, 20) / g),
    mom: Math.log(s.c[i - 21] / s.c[i - 126]),
  };
}

// ---------------------------------------------------------------- hạng, tương quan, hồi quy
export function ranks(x) {
  const idx = x.map((_, i) => i).sort((a, b) => x[a] - x[b]), out = new Array(x.length);
  for (let i = 0; i < idx.length;) {
    let j = i;
    while (j + 1 < idx.length && x[idx[j + 1]] === x[idx[i]]) j++;
    for (let k = i; k <= j; k++) out[idx[k]] = (i + j) / 2;
    i = j + 1;
  }
  return out;
}
export const percentile = (x) => ranks(x).map((r) => r / (x.length - 1));
export function pearson(a, b) {
  const n = a.length;
  let ma = 0, mb = 0, sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { ma += a[i] / n; mb += b[i] / n; }
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}
export const spearman = (a, b) => pearson(ranks(a), ranks(b));
/** Hệ số OLS có hằng số (trả cả hằng số ở [0]). */
export function ols(X, y) {
  const k = X[0].length + 1, A = Array.from({ length: k }, () => new Array(k + 1).fill(0));
  X.forEach((row, n) => {
    const x = [1, ...row];
    for (let i = 0; i < k; i++) { for (let j = 0; j < k; j++) A[i][j] += x[i] * x[j]; A[i][k] += x[i] * y[n]; }
  });
  for (let c = 0; c < k; c++) {
    let p = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-10) return null;
    for (let r = 0; r < k; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((r, i) => r[k] / r[i]);
}

// ---------------------------------------------------------------- ngày quyết định
/** Rổ, điểm của một ngày quyết định. */
export function crossSection(stocks, d) {
  const names = stocks.map((s) => featuresOn(s, d)).filter(Boolean);
  if (names.length < P3.minNames) return { d, names, ok: false };
  const R = Object.fromEntries([...PARTS, "mom"].map((k) => [k, ranks(names.map((x) => x[k]))]));
  const top = names.length - 1;
  names.forEach((x, n) => {
    x.raw = Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v[n]]));
    x.r = Object.fromEntries(Object.entries(x.raw).map(([k, v]) => [k, v / top]));
    x.S0 = (x.raw.V + x.raw.D + x.raw.K) / (3 * top);
    x.noK = (x.raw.V + x.raw.D) / (2 * top);
  });
  return { d, names, ok: true };
}

/** Nhãn: mở cửa phiên khớp đầu trong d+1…d+20 → mở cửa d+21 (không khớp: đóng cửa phiên khớp cuối trước đó). */
export function label(s, d, { exitMult = 1 } = {}) {
  let e = -1;
  for (let c = d + 1; c < d + P3.horizon && c < s.own.length; c++) if (s.own[c] >= 0) { e = s.own[c]; break; }
  if (e < 0) return 0;
  const end = d + P3.horizon;
  let exit = s.own[end] >= 0 ? s.o[s.own[end]] : null;
  if (exit == null) {
    for (let c = end - 1; c > d; c--) if (s.own[c] >= 0) { exit = s.c[s.own[c]]; break; }
    if (s.delisted && s.d[s.n - 1] < end) exit *= exitMult;
  }
  return exit / s.o[e] - 1;
}

// ---------------------------------------------------------------- bootstrap
export function bootIndexes(n, { boot = P3.boot, block = P3.block, seed = P3.seed } = {}) {
  const R = rng(seed);
  return Array.from({ length: boot }, () => {
    const idx = new Array(n);
    let i = Math.floor(R() * n);
    for (let g = 0; g < n; g++) { idx[g] = i; i = R() < 1 / block ? Math.floor(R() * n) : (i + 1) % n; }
    return idx;
  });
}
export const mean = (x) => x.reduce((a, b) => a + b, 0) / x.length;
export const quantile = (sorted, q) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
export function boot(series, opts) {
  const n = series.length, reps = bootIndexes(n, opts).map((ix) => { let s = 0; for (const i of ix) s += series[i]; return s / n; }).sort((a, b) => a - b);
  return { n, mean: mean(series), lo: quantile(reps, 0.025), hi: quantile(reps, 0.975), q05: quantile(reps, 0.05), share: reps.filter((x) => x > 0).length / reps.length };
}
/** Chỉ sai số chuẩn và mức phát hiện nhỏ nhất: không trả trung bình. */
export function power(series, z, opts) {
  const n = series.length, reps = bootIndexes(n, opts).map((ix) => { let s = 0; for (const i of ix) s += series[i]; return s / n; });
  const mr = mean(reps), m = mean(series);
  const bootSe = Math.sqrt(mean(reps.map((x) => (x - mr) ** 2))), iidSe = Math.sqrt(series.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1) / n);
  const se = Math.max(bootSe, iidSe);
  return { n, se, mde: z * se };
}

// ---------------------------------------------------------------- danh mục
const BAND = { HOSE: 0.07, HNX: 0.1 };
/** side = "buy" | "sell": lệnh ở giá mở phiên i của mã có khớp được không. */
export function fillable(s, i, side) {
  const band = BAND[s.ex[i]];
  if (band) {
    if (!i) return true;
    const r = s.o[i] / s.c[i - 1] - 1;
    const limit = band - 0.005 - 1e-9;
    return side === "buy" ? r < limit : r > -limit;
  }
  const open = (s.o[i] * s.close[i]) / s.c[i];
  if (side === "buy") return !(s.ceil[i] > 0 && open >= s.ceil[i] - 0.001);
  return !(s.floor[i] > 0 && open <= s.floor[i] + 0.001);
}

export function pickTargets(names, score, held) {
  const order = names.map((x) => x).sort((a, b) => score(b) - score(a) || (a.code < b.code ? -1 : 1));
  const K = Math.floor(P3.buyFrac * names.length), limit = Math.floor(P3.holdFrac * names.length);
  const keep = order.slice(0, limit).filter((x) => held.has(x.code)).slice(0, K), chosen = new Set(keep.map((x) => x.code));
  for (const x of order) { if (chosen.size >= K) break; chosen.add(x.code); }
  return order.filter((x) => chosen.has(x.code));
}

/**
 * Mô phỏng 4 sổ lệch nhau. decisions: Map d → crossSection; targets(section, held) → danh sách tên.
 * Trả lợi suất theo khối 20 phiên (lưới sổ 0), mức đảo mỗi sổ và số lệnh không khớp.
 */
export function simulate(decisions, targets, { t0, days, fee = P3.fee, delistMult = 1 } = {}) {
  const priceAt = (s, c) => {
    if (s.own[c] >= 0) return s.o[s.own[c]];
    for (let k = c - 1; k >= 0; k--) if (s.own[k] >= 0) return s.c[s.own[k]];
    return 0;
  };
  const stats = { unfilledBuy: 0, unfilledSell: 0, delisted: 0 };
  const books = Array.from({ length: P3.books }, (_, j) => ({ j, cash: 1, hold: new Map(), pending: new Map(), turn: [], nav: new Array(days).fill(1), traded: 0, rebalNav: 0, first: true }));
  const value = (b, c) => { let v = b.cash; for (const h of b.hold.values()) v += h.q * priceAt(h.s, c); return v; };
  const sell = (b, code, q, price) => {
    const h = b.hold.get(code), amount = q * price;
    b.cash += amount * (1 - fee); b.traded += amount; h.q -= q;
    if (h.q <= 1e-12) b.hold.delete(code);
  };
  const close = (b) => { if (b.rebalNav > 0) { if (!b.first) b.turn.push(b.traded / (2 * b.rebalNav)); b.first = false; } b.traded = 0; };
  for (let c = t0 + 1; c < days; c++) {
    for (const b of books) {
      // huỷ niêm yết: hết dữ liệu thì thanh lý ở giá đóng cuối
      for (const [code, h] of [...b.hold]) if (h.s.delisted && h.s.d[h.s.n - 1] < c) { sell(b, code, h.q, h.s.c[h.s.n - 1] * delistMult); b.pending.delete(code); stats.delisted++; }
      const d = c - 1, rel = d - t0 - P3.step * b.j, section = rel >= 0 && rel % P3.period === 0 ? decisions.get(d) : null;
      if (section?.ok) {
        b.entry ??= c;
        close(b);
        b.pending.clear();
        const nav = value(b, c);
        b.rebalNav = nav;
        const want = targets(section, new Set(b.hold.keys())), each = nav / want.length, wanted = new Map(want.map((x) => [x.code, x.s]));
        for (const [code, h] of [...b.hold]) {
          const price = priceAt(h.s, c), excess = wanted.has(code) ? h.q - each / price : h.q;
          if (excess <= 1e-12) continue;
          const i = h.s.own[c];
          if (i >= 0 && fillable(h.s, i, "sell")) sell(b, code, excess, price);
          else { b.pending.set(code, excess); stats.unfilledSell++; }
        }
        const buys = [];
        for (const [code, s] of wanted) {
          const i = s.own[c], price = i >= 0 ? s.o[i] : 0, deficit = each - (b.hold.get(code)?.q ?? 0) * priceAt(s, c);
          if (deficit <= 1e-12) continue;
          if (i >= 0 && fillable(s, i, "buy")) buys.push({ code, s, price, v: deficit });
          else stats.unfilledBuy++;
        }
        const need = buys.reduce((a, x) => a + x.v * (1 + fee), 0), scale = need > b.cash ? b.cash / need : 1;
        for (const x of buys) {
          if (!(x.v * scale > 1e-9)) { stats.unfilledBuy++; continue; }
          const v = x.v * scale, h = b.hold.get(x.code) ?? { s: x.s, q: 0 };
          h.q += v / x.price; b.hold.set(x.code, h); b.cash -= v * (1 + fee); b.traded += v;
        }
      } else {
        for (const [code, q] of [...b.pending]) {
          const h = b.hold.get(code);
          if (!h) { b.pending.delete(code); continue; }
          const i = h.s.own[c];
          if (i >= 0 && fillable(h.s, i, "sell")) { sell(b, code, Math.min(q, h.q), h.s.o[i]); b.pending.delete(code); }
        }
      }
      b.nav[c] = value(b, c);
    }
  }
  for (const b of books) close(b);
  const daily = new Array(days).fill(0);
  for (let c = t0 + 1; c < days; c++) for (const b of books) daily[c] += (b.nav[c] / b.nav[c - 1] - 1) / P3.books;
  const blocks = [];
  // khối k: các phiên (t0+1+20k, t0+21+20k]; chỉ lấy khi cả 4 sổ đã vào lệnh
  const allIn = Math.max(...books.map((b) => b.entry ?? days));
  for (let k = 1; t0 + 21 + P3.period * k < days; k++) {
    if (t0 + 1 + P3.period * k < allIn) continue;
    let g = 1;
    for (let c = t0 + 2 + P3.period * k; c <= t0 + 21 + P3.period * k; c++) g *= 1 + daily[c];
    blocks.push(g - 1);
  }
  return { blocks, turnover: books.map((b) => ({ mean: b.turn.length ? mean(b.turn) : 0, max: Math.max(0, ...b.turn) })), stats };
}

// ---------------------------------------------------------------- Model Confidence Set (T_max)
export function mcs(series, alpha = 0.1, opts) {
  const names = Object.keys(series), n = series[names[0]].length, idx = bootIndexes(n, opts);
  let set = [...names];
  while (set.length > 1) {
    const rel = set.map((name) => series[name].map((v, k) => -(v - mean(set.map((m) => series[m][k])))));
    const est = rel.map(mean);
    const star = rel.map((x, a) => idx.map((ix) => { let s = 0; for (const i of ix) s += x[i]; return s / n - est[a]; }));
    const se = star.map((x) => Math.sqrt(mean(x.map((v) => v * v))) || 1e-12);
    const t = est.map((e, a) => e / se[a]), T = Math.max(...t);
    let count = 0;
    for (let b = 0; b < idx.length; b++) if (Math.max(...star.map((x, a) => x[b] / se[a])) >= T) count++;
    if (count / idx.length >= alpha) break;
    set.splice(t.indexOf(T), 1);
  }
  return set;
}

export function bh(ps, q = 0.1) {
  const order = ps.map((p, i) => [p, i]).sort((a, b) => a[0] - b[0]), out = ps.map(() => false);
  let cut = -1;
  order.forEach(([p], k) => { if (p <= (q * (k + 1)) / ps.length) cut = k; });
  for (let k = 0; k <= cut; k++) out[order[k][1]] = true;
  return out;
}
