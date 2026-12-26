// EMA-RS (T-245): điều kiện RS / ADX / khối lượng cho điểm mua EMA-Z, chọn và chấm điểm. Tiêu chí: EMARS-prereg.md.
import { emaSeries, percentile, mean } from "./maR3.js";
import { EZ, zone, episodes, dayUniverse, trade, makeBoot } from "./emaZones.js";

export const CONDS = {
  khangGiam: "A", rsDinh: "A", rs20: "A", hang60: "A", rsTangToc: "A", adxManh: "B", adxNguoi: "B", diHoi: "B", adxLen: "B",
  coBien: "C", canCung: "C", xacNhan: "D", ganDinh: "E", chamDau: "F", doRong: "G",
};
export const RS = { minDelta: 0.003, maxConds: 5, topShare: 0.3, dedupe: 20 };

/** ADX Wilder 14: trả ba mảng theo phiên của mã. */
export function adx(s, len = 14) {
  const pdi = new Array(s.n).fill(null), mdi = new Array(s.n).fill(null), out = new Array(s.n).fill(null);
  let tr = 0, up = 0, dn = 0, sumDx = 0, count = 0;
  for (let i = 1; i < s.n; i++) {
    const u = s.h[i] - s.h[i - 1], d = s.l[i - 1] - s.l[i];
    const t = Math.max(s.h[i] - s.l[i], Math.abs(s.h[i] - s.c[i - 1]), Math.abs(s.l[i] - s.c[i - 1]));
    const p = u > d && u > 0 ? u : 0, m = d > u && d > 0 ? d : 0;
    if (i <= len) { tr += t; up += p; dn += m; } else { tr += t - tr / len; up += p - up / len; dn += m - dn / len; }
    if (i < len || !(tr > 0)) continue;
    pdi[i] = (100 * up) / tr; mdi[i] = (100 * dn) / tr;
    const dx = pdi[i] + mdi[i] > 0 ? (100 * Math.abs(pdi[i] - mdi[i])) / (pdi[i] + mdi[i]) : 0;
    if (out[i - 1] == null) { sumDx += dx; if (++count === len) out[i] = sumDx / len; } else out[i] = (out[i - 1] * (len - 1) + dx) / len;
  }
  return { pdi, mdi, adx: out };
}

/** ctx: index (đóng cửa VN-Index theo phiên lịch), và bộ nhớ đệm theo mã / theo ngày. */
export function context(stocks, index) {
  const perStock = new Map(), perDay = new Map();
  const of = (s) => perStock.get(s) ?? perStock.set(s, { ...adx(s), e50: emaSeries(s.c, 50), tr: s.c.map((c, i) => (i ? Math.max(s.h[i] - s.l[i], Math.abs(s.h[i] - s.c[i - 1]), Math.abs(s.l[i] - s.c[i - 1])) / c : (s.h[i] - s.l[i]) / c)) }).get(s);
  const day = (d) => {
    if (perDay.has(d)) return perDay.get(d);
    const universe = dayUniverse(stocks, d), names = [...universe.values()];
    const r60 = names.map((x) => x.s.c[x.i] / x.s.c[x.i - 60] - 1);
    const rank = new Map(), sorted = [...r60];
    if (names.length > 1) percentile(r60).forEach((v, k) => rank.set(names[k].s, v));
    const breadth = names.length ? names.filter((x) => x.s.c[x.i] > of(x.s).e50[x.i]).length / names.length : 0;
    const out = { universe, rank, sorted, breadth };
    perDay.set(d, out);
    return out;
  };
  return { index, of, day };
}

const avg = (a, from, to) => { let x = 0; for (let j = from; j <= to; j++) x += a(j); return x / (to - from + 1); };

/** Điều kiện tại phiên i của mã (chỉ dùng dữ liệu đến i). chamDau do nơi gọi đặt. */
export function conditions(ctx, s, i) {
  const d = s.d[i], I = ctx.index, m = ctx.of(s), today = ctx.day(d);
  const rel = (j, k) => s.c[j] / s.c[k] - I[s.d[j]] / I[s.d[k]];
  const Q = (j) => s.c[j] / I[s.d[j]];
  let P = i, qMax = 0, hMax = 0;
  for (let j = i - 59; j <= i; j++) if (s.h[j] > s.h[P] || j === i - 59) P = j;
  for (let j = Math.max(0, i - 119); j <= i; j++) qMax = Math.max(qMax, Q(j));
  for (let j = Math.max(0, i - 249); j <= i; j++) hMax = Math.max(hMax, s.h[j]);
  const V = (j) => (s.value[j] > 0 ? s.value[j] / s.c[j] : NaN);
  const D = (j) => (m.pdi[j] == null ? NaN : m.pdi[j] - m.mdi[j]);
  let rank = today.rank.get(s);
  if (rank === undefined) { const r = s.c[i] / s.c[i - 60] - 1; rank = today.sorted.length ? today.sorted.filter((v) => v < r).length / today.sorted.length : 0; }
  const range = s.h[i] - s.l[i];
  return {
    khangGiam: rel(i, P) > 0,
    rsDinh: Q(i) >= 0.97 * qMax,
    rs20: rel(i, i - 20) > 0,
    hang60: rank >= 0.7 - 1e-9,
    rsTangToc: rel(i, i - 20) - rel(i - 20, i - 40) >= 0.05,
    adxManh: m.adx[i] >= 25 && m.pdi[i] > m.mdi[i],
    adxNguoi: m.adx[P] >= 25 && m.adx[i] < m.adx[P] && m.pdi[i] > m.mdi[i],
    diHoi: D(i) > 0 && D(i) - D(i - 5) >= 5,
    adxLen: m.adx[i - 5] != null && m.adx[i] > m.adx[i - 5],
    coBien: avg((j) => m.tr[j], i - 4, i) <= 0.75 * avg((j) => m.tr[j], i - 24, i - 5),
    canCung: avg(V, i - 5, i - 1) <= 0.8 * avg(V, i - 25, i - 6),
    xacNhan: V(i) >= 1.3 * avg(V, i - 20, i - 1) && s.c[i] > s.o[i] && range > 0 && (s.c[i] - s.l[i]) / range >= 0.6,
    ganDinh: s.c[i] >= 0.85 * hMax,
    chamDau: false,
    doRong: today.breadth >= 0.5,
  };
}

/** Gắn điều kiện vào sự kiện EMA-Z và gộp trùng 20 phiên mỗi mã. */
export function enrich(stocks, events, ctx) {
  const byCode = new Map(stocks.map((s) => [s.code, s])), eps = new Map(), last = new Map(), out = [];
  const starts = (s, g) => {
    const key = `${g}|${s.code}`;
    if (!eps.has(key)) eps.set(key, episodes(s, zone(s, EZ.groups[g].lines), EZ.groups[g].K));
    return eps.get(key);
  };
  const order = events.filter((e) => EZ.groups[e.g] && e.entry !== "X").sort((a, b) => a.day - b.day || (a.code < b.code ? -1 : a.code > b.code ? 1 : a.g < b.g ? -1 : a.g > b.g ? 1 : a.entry < b.entry ? -1 : 1));
  for (const e of order) {
    if (last.has(e.code) && e.day - last.get(e.code) <= RS.dedupe) continue;
    last.set(e.code, e.day);
    const s = byCode.get(e.code), i = s.own[e.day], list = starts(s, e.g);
    const mine = list.findIndex((x) => (e.entry === "A" ? x.r : x.base) === i), t0 = list[mine].t0;
    const cond = conditions(ctx, s, i);
    cond.chamDau = !list.some((x) => x.t0 < t0 && t0 - x.t0 <= 60);
    out.push({ ...e, cond, year: e.date.slice(0, 4), r20: e.t.r20, win: e.t.r20 > 0, bar: e.t.bar });
  }
  return out;
}

const rate = (set, f) => (set.length ? mean(set.map(f)) : null);
export const stats = (set) => ({ n: set.length, win: rate(set, (e) => +e.win), ret: rate(set, (e) => e.r20), d: rate(set, (e) => e.d20), barWin: rate(set, (e) => +(e.bar === 1)), barLoss: rate(set, (e) => +(e.bar === -1)) });
const split2 = (set, name) => [set.filter((e) => e.cond[name]), set.filter((e) => !e.cond[name])];
const delta = (set, name, f) => { const [a, b] = split2(set, name); return a.length && b.length ? mean(a.map(f)) - mean(b.map(f)) : null; };

/** Chọn điều kiện trên phần chọn. */
export function select(set) {
  const years = ["2014", "2015", "2016", "2017"];
  const rows = Object.keys(CONDS).map((name) => {
    const [a] = split2(set, name), dd = delta(set, name, (e) => e.d20), yrs = years.filter((y) => delta(set.filter((e) => e.year === y), name, (e) => e.d20) > 0).length;
    const share = set.length ? a.length / set.length : 0;
    return { name, group: CONDS[name], share, delta: dd, years: yrs, of: years.length, ok: dd != null && dd >= RS.minDelta - 1e-9 && yrs >= 3 && share >= 0.15 && share <= 0.85 };
  });
  const used = new Set(), chosen = [];
  for (const r of rows.filter((x) => x.ok).sort((a, b) => b.delta - a.delta)) {
    if (used.has(r.group) || chosen.length === RS.maxConds) continue;
    used.add(r.group); chosen.push(r.name);
  }
  return { rows, chosen };
}
export const score = (e, chosen) => chosen.reduce((a, name) => a + +e.cond[name], 0);
export function threshold(set, chosen) {
  for (let k = 1; k <= chosen.length; k++) if (set.filter((e) => score(e, chosen) >= k).length <= RS.topShare * set.length) return k;
  return null;
}

export function analyse(events, { days, first, split, boot = {} }) {
  const pick = events.filter((e) => e.date < EZ.split && e.known < split), check = events.filter((e) => e.date >= EZ.split);
  const { rows, chosen } = select(pick), K = chosen.length ? threshold(pick, chosen) : null;
  const bAll = makeBoot(days - first, boot, first), bCheck = makeBoot(days - split, boot, split);
  const asRows = (x) => x.map((e) => ({ day: e.day, v: e.d20 }));
  const byScore = (set) => Array.from({ length: chosen.length + 1 }, (_, k) => ({ score: k, ...stats(set.filter((e) => score(e, chosen) === k)) }));
  let result = { verdict: chosen.length ? "KHÔNG CÓ NGƯỠNG ĐIỂM NÀO ĐỦ TIÊU CHUẨN" : "KHÔNG CÓ ĐIỀU KIỆN NÀO ĐỦ TIÊU CHUẨN CHỌN" };
  if (K != null) {
    const top = check.filter((e) => score(e, chosen) >= K), rest = check.filter((e) => score(e, chosen) < K);
    const a = stats(top), b = stats(rest), ci = bCheck(asRows(top));
    const years = ["2018", "2019", "2020"], good = years.filter((y) => rate(top.filter((e) => e.year === y), (e) => e.d20) > 0).length;
    const gates = {
      n: a.n >= 200, d: a.d >= 0.01 - 1e-9 && ci.lo > 0, hon: b.n > 0 && a.d - b.d >= 0.01 - 1e-9, lai: b.n > 0 && a.win - b.win >= 0.04 - 1e-9,
      nam: good >= 2, rong: a.ret > 0,
    };
    result = { verdict: Object.values(gates).every(Boolean) ? "ĐẠT (ứng viên, ghi sổ tiến cứu)" : "KHÔNG ĐẠT", gates, top: a, rest: b, ci, years: `${good}/3` };
  }
  const allYears = ["2014", "2015", "2016", "2017", "2018", "2019", "2020"], used = [...pick, ...check];
  const board = Object.keys(CONDS).map((name) => {
    const sel = rows.find((r) => r.name === name);
    const m = (set) => ({ d: delta(set, name, (e) => e.d20), win: delta(set, name, (e) => +e.win), ret: delta(set, name, (e) => e.r20), on: stats(split2(set, name)[0]), off: stats(split2(set, name)[1]) });
    const p = m(pick), c = m(check), yrs = allYears.filter((y) => delta(used.filter((e) => e.year === y), name, (e) => e.d20) > 0).length;
    const marks = [p.d > 0, c.d > 0, p.win > 0, c.win > 0, p.ret > 0 && c.ret > 0, yrs >= 5];
    return { name, group: CONDS[name], share: sel.share, chon: p, cham: c, ciCham: c.d == null ? null : bCheck(asRows(split2(check, name)[0]), asRows(split2(check, name)[1])), years: `${yrs}/7`, points: marks.filter(Boolean).length, marks };
  }).sort((a, b) => b.points - a.points || (b.cham.d ?? -9) - (a.cham.d ?? -9));
  const traits = Object.fromEntries([["chon", pick], ["cham", check]].map(([key, set]) => [key, Object.fromEntries(Object.keys(CONDS).map((name) => {
    const share = (f) => rate(set.filter(f), (e) => +e.cond[name]);
    return [name, { lai: share((e) => e.win), lo: share((e) => e.r20 < 0), dich: share((e) => e.bar === 1), dungLo: share((e) => e.bar === -1) }];
  }))]));
  return { counts: { events: events.length, chon: pick.length, cham: check.length }, base: { chon: stats(pick), cham: stats(check), all: bAll(asRows(events)) }, selection: rows, chosen, K, result, byScore: { chon: byScore(pick), cham: byScore(check) }, board, traits };
}

/** Nhóm điểm cao so với mọi mã cùng ngày cũng thoả điều kiện: vùng EMA có thêm gì ngoài yếu tố chung. */
export function general(events, chosen, K, ctx, days, split) {
  if (K == null) return null;
  const names = chosen.filter((n) => n !== "chamDau"), need = Math.max(0, K - (chosen.length - names.length)), cache = new Map();
  const peers = (d) => {
    if (cache.has(d)) return cache.get(d);
    const out = [];
    for (const x of ctx.day(d).universe.values()) {
      const cond = conditions(ctx, x.s, x.i);
      if (names.reduce((a, n) => a + +cond[n], 0) < need) continue;
      const t = trade(x.s, x.i, days);
      if (!t.miss) out.push({ code: x.s.code, r: t.r20, end: t.end20 });
    }
    cache.set(d, out);
    return out;
  };
  const part = (set, before = Infinity) => {
    const rows = [];
    let none = 0;
    for (const e of set.filter((x) => score(x, chosen) >= K)) {
      const others = peers(e.day).filter((p) => p.code !== e.code && p.end < before);
      if (!others.length) none++;
      else rows.push(e.r20 - mean(others.map((p) => p.r)));
    }
    return { n: rows.length, none, d: rows.length ? mean(rows) : null };
  };
  return { need, chon: part(events.filter((e) => e.date < EZ.split && e.known < split), split), cham: part(events.filter((e) => e.date >= EZ.split)) };
}
