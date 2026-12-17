// Nhóm cổ phiếu NG-v1 — phân nhóm theo thời điểm + chỉ báo nhóm + tín hiệu 6 giả thuyết (hàm thuần trên panel.js).
// Mọi phép tính tại phiên t chỉ dùng dữ liệu ≤ t (sổ ghi tiến không nhìn trước).
import { GROUPS, LEDGER_FAMILIES, NG, EXCHANGE_CODE, ROOM_RULE } from "./groupDefs.js";
import { historyAt, maAt, median } from "./panel.js";
import { weeklyCloses, computeRrg } from "../sectors/rrg.js";

const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const GROUP_BY_ID = new Map(GROUPS.map((g) => [g.id, g]));

/** Chỉ số ngân hàng trong ICB cấp 2 (VNDirect "Banks"). */
export function bankSymbols(icb) {
  const l2 = (icb?.levels?.[2] ?? []).filter((x) => /^banks?$/i.test(x.en ?? "") || /^ngân hàng$/i.test(x.name ?? "")).map((x) => x.code);
  const codes = new Set(l2);
  return new Set(Object.entries(icb?.symbols ?? {}).filter(([, v]) => codes.has(v?.l2)).map(([s]) => s));
}

/** VN-Index căn theo ngày của panel, điền tiếp giá trước (ngày thiếu). */
export function alignBench(P, benchBars) {
  const m = new Map((benchBars ?? []).map((b) => [b.date, b.close]));
  const out = new Float64Array(P.T).fill(NaN); let last = NaN;
  for (let t = 0; t < P.T; t++) { const v = m.get(P.dates[t]); if (v > 0) last = v; out[t] = last; }
  return out;
}

/** Số liệu từng mã tại t: có mặt, giá, trung vị GTGD 20 phiên, số phiên có GD / 20, số phiên lịch sử. */
export function symbolStatsAt(P, t) {
  const { N, T } = P;
  const present = new Uint8Array(N), med20 = new Float64Array(N).fill(NaN), traded20 = new Uint8Array(N), hist = new Uint16Array(N);
  const buf = [];
  for (let s = 0; s < N; s++) {
    const k = s * T + t;
    if (!(P.close[k] > 0)) continue;
    present[s] = 1; hist[s] = historyAt(P, s, t);
    buf.length = 0; let tr = 0;
    for (let j = Math.max(0, t - 19); j <= t; j++) { const v = P.value[s * T + j]; if (v > 0) { buf.push(v); tr++; } else if (P.close[s * T + j] > 0) buf.push(0); }
    med20[s] = median(buf); traded20[s] = tr;
  }
  return { present, med20, traded20, hist };
}

/** Có giao dịch khối ngoại (mua − bán ≠ 0) trong n phiên tới t. */
export function foreignActive(P, s, t, n = ROOM_RULE.activitySessions) {
  for (let j = Math.max(0, t - n + 1); j <= t; j++) { const f = P.fnet[s * P.T + j]; if (Number.isFinite(f) && f !== 0) return true; }
  return false;
}
const exchangeOrigin = (P, s) => { for (let t = 0; t < P.T; t++) { const e = P.exch[s * P.T + t]; if (e) return e; } return 0; };

/**
 * Phân nhóm tại phiên t. ctx: { shares: Map<mã, số CP>, banks: Set<mã>, indexMembers: { VN30?: Set, VNMIDCAP?: Set, VNSMALLCAP?: Set } }.
 * Trả { all: Map<groupId, s[]>, tradable: Map<groupId, s[]>, stats, missingShares }.
 */
export function classifyAt(P, t, ctx = {}) {
  const stats = symbolStatsAt(P, t);
  const { N, T } = P, all = new Map(GROUPS.map((g) => [g.id, []]));
  const put = (id, s) => all.get(id).push(s);
  const capRows = []; let missingShares = 0;
  for (let s = 0; s < N; s++) {
    if (!stats.present[s]) continue;
    const sym = P.symbols[s], k = s * T + t, close = P.close[k];
    for (const [code, set] of Object.entries(ctx.indexMembers ?? {})) if (set?.has?.(sym) && all.has(code)) put(code, s);
    const sh = ctx.shares?.get?.(sym);
    if (sh > 0) capRows.push([s, sh * close]); else missingShares++;
    if (close < NG.pennyBelow) put("PENNY", s);
    const m = stats.med20[s], [b50, b10, b5, b1] = NG.liqBandsBn;
    put(m >= b50 ? "LIQ_50" : m >= b10 ? "LIQ_10" : m >= b5 ? "LIQ_5" : m >= b1 ? "LIQ_1" : "LIQ_0", s);
    const ex = P.exch[k];
    if (ex === EXCHANGE_CODE.HOSE) put("EX_HOSE", s); else if (ex === EXCHANGE_CODE.HNX) put("EX_HNX", s); else if (ex === EXCHANGE_CODE.UPCOM) put("EX_UPCOM", s);
    if (ex === EXCHANGE_CODE.HOSE && exchangeOrigin(P, s) === EXCHANGE_CODE.HNX) put("EX_GOC_HNX", s);
    if (ctx.banks?.has?.(sym)) put("BANKS", s);
    const room = P.room[k];
    if (Number.isFinite(room)) {
      if (room <= 0) { if (foreignActive(P, s, t)) put("ROOM_HET", s); }
      else if (sh > 0 && room / sh < NG.nearRoomPct) put("ROOM_GAN_HET", s);
    }
  }
  capRows.sort((a, b) => b[1] - a[1]);
  const [c1, c2, c3] = NG.capRanks;
  capRows.forEach(([s], i) => put(i < c1 ? "CAP_LON" : i < c2 ? "CAP_VUA" : i < c3 ? "CAP_NHO" : "CAP_SIEUNHO", s));
  const isTradable = (s) => stats.med20[s] >= NG.tradable.med20Bn && stats.traded20[s] >= NG.tradable.tradedOf20 && stats.hist[s] >= NG.tradable.minHistory;
  const tradable = new Map([...all].map(([id, list]) => [id, list.filter(isTradable)]));
  return { all, tradable, stats, missingShares };
}

/** Chỉ số nhóm bình quân đều (adj) trên [t0, t1], thành phần cố định; level[t0] = 1. Trả Float64Array độ dài t1 − t0 + 1. */
export function groupLevel(P, members, t0, t1) {
  const T = P.T, out = new Float64Array(t1 - t0 + 1); out[0] = 1;
  for (let t = t0 + 1; t <= t1; t++) {
    let sum = 0, c = 0;
    for (const s of members) {
      const a = P.adj[s * T + t - 1], b = P.adj[s * T + t];
      if (a > 0 && b > 0) { const r = b / a - 1; if (Math.abs(r) <= NG.maxAbsDailyRet) { sum += r; c++; } }
    }
    out[t - t0] = out[t - t0 - 1] * (1 + (c ? sum / c : 0));
  }
  return out;
}
const benchRet = (bench, a, b) => (bench[a] > 0 && bench[b] > 0 ? bench[b] / bench[a] - 1 : NaN);

/** Lợi suất nhóm trên [a, b] (thành phần cố định). */
export const groupRet = (P, members, a, b) => (a < 0 || b <= a ? NaN : groupLevel(P, members, a, b).at(-1) - 1);

function valueSum(P, s, t0, t1) { let v = 0; for (let t = Math.max(0, t0); t <= t1; t++) { const x = P.value[s * P.T + t]; if (x > 0) v += x; } return v; }
const ceilHit = (P, k) => P.ceilP[k] > 0 && P.close[k] >= P.ceilP[k] * 0.9995;
const floorHit = (P, k) => P.floorP[k] > 0 && P.close[k] <= P.floorP[k] * 1.0005;

/** Tỷ lệ mã chạm trần của nhóm tại phiên k (trên số mã có giá phiên đó). */
export function ceilingShare(P, members, k) {
  let n = 0, c = 0;
  for (const s of members) { const i = s * P.T + k; if (P.close[i] > 0) { n++; if (ceilHit(P, i)) c++; } }
  return n ? c / n : NaN;
}
/** % mã trên MA n tại t (chỉ mã đủ n phiên). */
export function breadthMa(P, members, t, n) {
  let k = 0, c = 0;
  for (const s of members) { const ma = maAt(P, s, t, n), v = P.adj[s * P.T + t]; if (Number.isFinite(ma) && v > 0) { k++; if (v > ma) c++; } }
  return k ? c / k : NaN;
}
/** FlowBreadth tại t: % mã có GTGD > 1,5 × trung vị 20 phiên và giá tăng. */
export function flowBreadth(P, members, t, stats) {
  let k = 0, c = 0;
  for (const s of members) {
    const i = s * P.T + t, v = P.value[i], m = stats.med20[s];
    if (!(P.close[i] > 0) || !(m > 0)) continue; k++;
    const prev = P.adj[i - 1];
    if (v > NG.flowSpike * m && t > 0 && prev > 0 && P.adj[i] > prev) c++;
  }
  return k ? c / k : NaN;
}

/** Bộ chỉ báo đầy đủ của một nhóm tại t (đặc tả mục 6). */
export function groupIndicators(P, t, members, { bench, stats, marketValue, marketValue20 }) {
  const T = P.T, n = members.length;
  // Nhóm rỗng: không có chỉ số -> mọi số liệu trống (trước 17/12: chỉ số phẳng bị so với VN-Index thành RS giả).
  if (!n) {
    const none = Object.fromEntries(NG.horizons.map((h) => [h, null]));
    return { n: 0, thin: true, ret: { ...none }, rs: { ...none },
      breadth: { ma50: null, ma200: null, nh52: 0, nl52: 0, window52: Math.min(NG.week52, t + 1), shortWindow: t + 1 < NG.week52, ceiling: 0, floor: 0 },
      concentration: { nEff: null, top3Share: null, top3: [], rs20Ex3: null, leadershipGap: null },
      flow: { valueBn: 0, valueShare: null, valueShare20: null, flowBreadth: null, flowGain: null, hhi: null },
      foreign: { netBn: null, net20Bn: null, netToValue20: null, persistence10: 0, breadth: null },
      exit: { days10Bn: null, amihud: null, dealShare20: null }, rrg: null, spark: [], leaders: [] };
  }
  const t0 = Math.max(0, t - Math.max(...NG.horizons));
  const lvl = groupLevel(P, members, 0, t);
  const ret = {}, rs = {};
  for (const h of NG.horizons) {
    const a = t - h;
    ret[h] = a >= 0 ? r4(lvl[t] / lvl[a] - 1) : null;
    rs[h] = a >= 0 && Number.isFinite(benchRet(bench, a, t)) ? r4(lvl[t] / lvl[a] - 1 - benchRet(bench, a, t)) : null;
  }
  // Tập trung: tỷ trọng GTGD 20 phiên.
  const v20 = members.map((s) => [s, valueSum(P, s, t - 19, t)]).sort((a, b) => b[1] - a[1]);
  const tot20 = v20.reduce((x, [, v]) => x + v, 0);
  const nEff = tot20 > 0 ? 1 / v20.reduce((x, [, v]) => x + (v / tot20) ** 2, 0) : null;
  const top3 = v20.slice(0, 3).map(([s]) => s);
  const top3Share = tot20 > 0 ? v20.slice(0, 3).reduce((x, [, v]) => x + v, 0) / tot20 : null;
  const rest = members.filter((s) => !top3.includes(s));
  const rs20Ex3 = t >= 20 && rest.length ? groupRet(P, rest, t - 20, t) - benchRet(bench, t - 20, t) : NaN;
  // Độ rộng.
  const W = Math.min(NG.week52, t + 1);
  let nh = 0, nl = 0, ceil = 0, flo = 0, valT = 0, med20Sum = 0, hhiS = 0, fNow = 0, fPos = 0, fKnown = 0, dealV = 0, dealT = 0;
  const exitDays = [], amihud = [];
  for (const s of members) {
    const b = s * T, k = b + t, v = P.adj[k];
    if (v > 0 && historyAt(P, s, t) >= 20) {
      let hi = -Infinity, lo = Infinity;
      for (let j = t - W + 1; j <= t; j++) { const x = P.adj[b + j]; if (x > 0) { if (x > hi) hi = x; if (x < lo) lo = x; } }
      if (v >= hi) nh++; if (v <= lo) nl++;
    }
    if (ceilHit(P, k)) ceil++; if (floorHit(P, k)) flo++;
    const val = P.value[k] > 0 ? P.value[k] : 0; valT += val;
    if (stats.med20[s] > 0) { med20Sum += stats.med20[s]; exitDays.push(NG.exitBn / (NG.participation * stats.med20[s])); }
    const fn = P.fnet[k]; if (Number.isFinite(fn)) { fKnown++; fNow += fn; if (fn > 0) fPos++; }
    const am = [];
    for (let j = Math.max(1, t - 19); j <= t; j++) {
      const a = P.adj[b + j - 1], c = P.adj[b + j], vv = P.value[b + j];
      if (a > 0 && c > 0 && vv > 0) am.push((Math.abs(c / a - 1) * 100) / vv);
      if (vv > 0) { dealV += P.deal[b + j] > 0 ? P.deal[b + j] : 0; dealT += vv; }
    }
    if (am.length) amihud.push(median(am));
  }
  for (const s of members) { const val = P.value[s * T + t] > 0 ? P.value[s * T + t] : 0; if (valT > 0) hhiS += (val / valT) ** 2; }
  let net20 = 0, val20 = 0, persist = 0;
  for (let j = Math.max(0, t - 19); j <= t; j++) {
    let day = 0;
    for (const s of members) { const k = s * T + j, fn = P.fnet[k]; if (Number.isFinite(fn)) day += fn; if (P.value[k] > 0) val20 += P.value[k]; }
    net20 += day; if (j > t - 10 && day > 0) persist++;
  }
  // RRG tuần trên chỉ số nhóm.
  const series = [], bseries = [];
  for (let j = 0; j <= t; j++) { series.push({ date: P.dates[j], close: lvl[j] }); if (bench[j] > 0) bseries.push({ date: P.dates[j], close: bench[j] }); }
  const rrg = computeRrg(weeklyCloses(series), weeklyCloses(bseries));
  const last = rrg.at(-1) ?? null;
  // Đường RS (nhóm / VN-Index, chuẩn hoá = 100 tại đầu cửa sổ 130 phiên), lấy mỗi 5 phiên cho gọn.
  const spark = [];
  if (bench[t0] > 0) for (let j = t0; j <= t; j += 5) if (bench[j] > 0) spark.push([P.dates[j], r2((100 * lvl[j] / lvl[t0]) / (bench[j] / bench[t0]))]);
  if (spark.length && spark.at(-1)[0] !== P.dates[t] && bench[t] > 0 && bench[t0] > 0) spark.push([P.dates[t], r2((100 * lvl[t] / lvl[t0]) / (bench[t] / bench[t0]))]);
  // Mã dẫn dắt: RS20 cao nhất (chỉ mã có giá t−20 và t).
  const leaders = members.map((s) => { const a = P.adj[s * T + t - 20], b = P.adj[s * T + t]; return [s, a > 0 && b > 0 ? b / a - 1 : NaN]; })
    .filter(([, r]) => Number.isFinite(r)).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([s, r]) => ({ symbol: P.symbols[s], ret20: r4(r), rs20: r4(r - benchRet(bench, t - 20, t)) }));
  return {
    n, thin: n < NG.minMembers,
    ret, rs,
    breadth: { ma50: r4(breadthMa(P, members, t, 50)), ma200: r4(breadthMa(P, members, t, 200)), nh52: nh, nl52: nl, window52: W, shortWindow: W < NG.week52, ceiling: ceil, floor: flo },
    concentration: { nEff: r2(nEff), top3Share: r4(top3Share), top3: top3.map((s) => P.symbols[s]), rs20Ex3: r4(rs20Ex3), leadershipGap: Number.isFinite(rs20Ex3) && rs[20] != null ? r4(rs[20] - rs20Ex3) : null },
    flow: { valueBn: r2(valT), valueShare: marketValue > 0 ? r4(valT / marketValue) : null, valueShare20: marketValue20 > 0 ? r4(tot20 / marketValue20) : null,
      flowBreadth: r4(flowBreadth(P, members, t, stats)), flowGain: med20Sum > 0 ? r2(valT / med20Sum) : null, hhi: valT > 0 ? r4(hhiS) : null },
    foreign: { netBn: fKnown ? r2(fNow) : null, net20Bn: r2(net20), netToValue20: val20 > 0 ? r4(net20 / val20) : null, persistence10: persist, breadth: fKnown ? r4(fPos / fKnown) : null },
    exit: { days10Bn: r2(median(exitDays)), amihud: r4(median(amihud)), dealShare20: dealT > 0 ? r4(dealV / dealT) : null },
    rrg: last ? { quadrant: last.quadrant, ratio: last.ratio, momentum: last.momentum, heading: last.heading, velocity: last.velocity, tail: rrg.slice(-8).map((p) => [p.week, p.ratio, p.momentum]) } : null,
    spark, leaders,
  };
}

/** Nhóm đủ điều kiện vào sổ tại t: phạm vi giao dịch được, ≥ 5 mã, thuộc họ sổ. */
export function eligibleGroups(cls) {
  return [...cls.tradable].filter(([id, list]) => LEDGER_FAMILIES.has(GROUP_BY_ID.get(id)?.family) && list.length >= NG.minMembers);
}

const topBy = (rows, k, dir = -1) => rows.filter(([, x]) => Number.isFinite(x)).sort((a, b) => dir * (a[1] - b[1]) || (a[0] < b[0] ? -1 : 1)).slice(0, k).map(([id]) => id);

/** Tín hiệu 6 giả thuyết tại t (prereg NG-r1 mục 2). Trả { H1: [groupId] | null, ... } — null = không có tín hiệu. */
export function hypothesisPicks(P, t, cls, bench) {
  const el = eligibleGroups(cls), out = {};
  out.H1 = t >= 130 ? topBy(el.map(([id, m]) => [id, groupRet(P, m, t - 130, t - 5) - benchRet(bench, t - 130, t - 5)]), 3) : null;
  out.H2 = t >= 5 ? topBy(el.map(([id, m]) => [id, groupRet(P, m, t - 5, t)]), 3, 1) : null;
  if (t >= 10) {
    const h3 = el.filter(([, m]) => {
      if (!(breadthMa(P, m, t, 50) >= 0.6)) return false;
      for (let j = t - 10; j <= t - 1; j++) if (breadthMa(P, m, j, 50) < 0.4) return true;
      return false;
    }).map(([id]) => id).sort();
    out.H3 = h3.length ? h3 : null;
  } else out.H3 = null;
  const nho = cls.tradable.get("CAP_NHO"), lon = cls.tradable.get("CAP_LON");
  if (t >= 20 && nho?.length >= NG.minMembers && lon?.length >= NG.minMembers) {
    const d = groupRet(P, nho, t - 20, t) - groupRet(P, lon, t - 20, t);
    out.H4 = Number.isFinite(d) && d !== 0 ? [d > 0 ? "CAP_NHO" : "CAP_LON"] : null;
  } else out.H4 = null;
  if (t >= 60) {
    const h5 = el.filter(([, m]) => {
      const now = ceilingShare(P, m, t); if (!(now >= 0.05)) return false;
      const hist = []; for (let j = t - 60; j < t; j++) hist.push(ceilingShare(P, m, j));
      const med = median(hist);
      return Number.isFinite(med) && now >= 2 * med;
    }).map(([id]) => id).sort();
    out.H5 = h5.length ? h5 : null;
  } else out.H5 = null;
  out.H6 = topBy(el.map(([id, m]) => [id, flowBreadth(P, m, t, cls.stats)]), 3);
  for (const k of Object.keys(out)) if (Array.isArray(out[k]) && !out[k].length) out[k] = null;
  return out;
}

/** Vượt trội h phiên của tập nhóm chọn tại t: TB lợi suất nhóm chọn − TB mọi nhóm đủ điều kiện (thành phần cố định tại t). */
export function forwardExcess(P, t, h, picks, cls) {
  if (t + h >= P.T) return null;
  const el = eligibleGroups(cls), rets = new Map(el.map(([id, m]) => [id, groupRet(P, m, t, t + h)]));
  const all = [...rets.values()].filter(Number.isFinite), sel = picks.map((id) => rets.get(id)).filter(Number.isFinite);
  if (!all.length || !sel.length) return null;
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  return { excess: r4(mean(sel) - mean(all)), picksRet: r4(mean(sel)), allRet: r4(mean(all)), nGroups: all.length };
}
