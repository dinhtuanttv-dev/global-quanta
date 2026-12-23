// ANOM-r2 — điểm S2, chính sách cảnh báo, đối chứng cùng ngân sách và cổng N1–N5 (docs/quant-models/14_PREREG_ANOM-r2.md).
// Hàm thuần trên mẫu của anomaly.buildAnomPanel (không mạng, không nhìn tương lai). Chỉ dùng z đã có sẵn trong mẫu (ANOM-r1 không đổi).
import { rng } from "../structure/ml.js";
import { ANOM2, ANOM2_PREREG } from "./anom2Defs.js";
import { chunkBySession, clusterCount, halvesBySession } from "./sessions.js";

const fin = Number.isFinite;
const byTickerAsc = (a, b) => (a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : 0);

/** S2 = giá trị lớn thứ hai của {z_khối lượng, z_biên độ, |z_vượt chỉ số|}. Còn < 2 giá trị hợp lệ -> null (không chấm). */
export function s2Of(z) {
  const v = [z?.volume, z?.range, z?.excess == null ? null : Math.abs(z.excess)].filter((x) => x != null && fin(x));
  if (v.length < 2) return null;
  v.sort((a, b) => b - a);
  return v[1];
}

const volumeZ = (s) => (s.z?.volume != null && fin(s.z.volume) ? s.z.volume : -Infinity);

/**
 * Ba tập chọn của một ngày, chọn bằng dữ liệu khả dụng tại t (KHÔNG cần kết cục): ANOM-r2 (S2 ≥ minScore, tối đa capPerDay), C1 (khối lượng)
 * và C2 (điểm r1) với ĐÚNG n_t mã. Tập đủ điều kiện = mã có S2 (≥ 2 thước đo hợp lệ); C1, C2 và tỷ lệ nền đều lấy từ tập này (cùng universe).
 */
export function pickDay(samples) {
  const P = ANOM2.policy;
  const scored = samples.map((s) => ({ ...s, s2: s2Of(s.z) })).filter((s) => s.s2 != null);
  const alerts = scored.filter((s) => s.s2 >= P.minScore).sort((a, b) => b.s2 - a.s2 || byTickerAsc(a, b)).slice(0, P.capPerDay);
  const n = alerts.length;
  const c1 = [...scored].sort((a, b) => volumeZ(b) - volumeZ(a) || byTickerAsc(a, b)).slice(0, n);
  const c2 = [...scored].sort((a, b) => (b.score ?? -Infinity) - (a.score ?? -Infinity) || byTickerAsc(a, b)).slice(0, n);
  return { n, alerts, c1, c2, scored: scored.length, eligible: scored };
}

const valid = (arr) => arr.filter((s) => s.y);
const hits = (arr) => arr.reduce((a, s) => a + s.y.hit, 0);

/**
 * Thống kê một ngày. Việc CHỌN cảnh báo dùng mọi mã được chấm tại t (kể cả mã sau này thiếu kết cục); kết cục chỉ dùng để ĐẾM trúng.
 * Mẫu số từng nhóm = số mã có kết cục hợp lệ trong nhóm (v2, vv, v1); mã thiếu kết cục bị loại khỏi tỷ lệ, không tính là sai và không bị thay thế.
 */
export function dayRecord(samples) {
  const p = pickDay(samples), a = valid(p.alerts), v = valid(p.c1), r = valid(p.c2), base = valid(p.eligible);
  return { c: samples[0]?.c ?? null, date: samples[0]?.date ?? null, n: p.n, v2: a.length, vv: v.length, v1: r.length, h2: hits(a), hv: hits(v), h1: hits(r), baseN: base.length, baseH: hits(base) };
}

/** Gom mẫu theo ngày (mọi mẫu của ngày, kể cả chưa có kết cục) -> dayRecord theo thứ tự ngày. Ngày không có mẫu nào có kết cục bị bỏ. */
export function dayRecords(samples) {
  const by = new Map();
  for (const s of samples) { if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
  return [...by.keys()].sort((a, b) => a - b).map((c) => dayRecord(by.get(c))).filter((d) => d.baseN > 0);
}

const sum = (ps, k) => ps.reduce((a, p) => a + (p[k] ?? 0), 0);
export function aggregate(ps) {
  const n = sum(ps, "n"), v2 = sum(ps, "v2"), vv = sum(ps, "vv"), v1 = sum(ps, "v1"), baseN = sum(ps, "baseN"), base = baseN ? sum(ps, "baseH") / baseN : null;
  if (!v2 || !vv || !v1 || !base) return { n, v2, base, p2: null, pv: null, p1: null, lift: null };
  const p2 = sum(ps, "h2") / v2, pv = sum(ps, "hv") / vv, p1 = sum(ps, "h1") / v1;
  return { n, v2, base, p2, pv, p1, lift: p2 / base };
}

const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(q * s.length)))]; };

/** Bootstrap khối theo PHIÊN (khối B phiên liên tiếp theo chỉ số phiên c, lấy lại cả khối) cho lift, hiệu r2−C1, r2−C2. */
export function bootstrapDays(days, { block, reps, seed, level }) {
  const blocks = chunkBySession(days, block);
  if (blocks.length < 2) return null;
  const r = rng(seed), lift = [], dv = [], d1 = [];
  for (let b = 0; b < reps; b++) {
    const ps = []; for (let i = 0; i < blocks.length; i++) ps.push(...blocks[Math.floor(r() * blocks.length)]);
    const g = aggregate(ps); if (g.lift == null) continue;
    lift.push(g.lift); dv.push(g.p2 - g.pv); d1.push(g.p2 - g.p1);
  }
  const lo = (1 - level) / 2, hi = 1 - lo, ci = (a) => (a.length ? [pct(a, lo), pct(a, hi)] : null);
  return { lift: ci(lift), diffVol: ci(dv), diffR1: ci(d1), reps: lift.length };
}

/** Chấm cổng N1–N5 + cây quyết định. `passed` (đủ N1–N5) TÁCH KHỎI `decision` (cách xếp công cụ AI dùng): trượt N3 thì KHÔNG ĐẠT nhưng dùng khối lượng. */
export function evaluateAnom2(days, { bootstrap = ANOM2_PREREG.bootstrap } = {}) {
  const G = ANOM2_PREREG.gates, tot = aggregate(days), ci = bootstrapDays(days, bootstrap);
  const clusters = clusterCount(days, G.N4.clusterSessions, (d) => d.v2 > 0); // cụm 20 PHIÊN theo chỉ số phiên c
  const halves = halvesBySession(days).map(aggregate); // hai nửa có cùng số PHIÊN (không phải cùng số ngày còn mẫu)
  const N1 = Boolean(ci?.lift) && ci.lift[0] >= G.N1.liftLowerCi;
  const N2 = Boolean(ci?.diffR1) && ci.diffR1[0] > G.N2.diffLowerCi;
  const N3 = Boolean(ci?.diffVol) && ci.diffVol[0] > G.N3.nonInferiorityPoints;
  const superior = Boolean(ci?.diffVol) && ci.diffVol[0] > G.N3.superiorityLowerCi;
  const N4 = tot.v2 >= G.N4.minAlerts && clusters >= G.N4.minClusters;
  const N5 = halves.every((h) => h.lift != null && h.lift >= G.N5.minLiftPerHalf && h.v2 >= G.N5.minAlertsPerHalf);
  const passed = N1 && N2 && N3 && N4 && N5, D = ANOM2_PREREG.decision;
  // Cây quyết định §6: trượt N3 -> dùng khối lượng; trượt N1/N2/N4/N5 -> không dùng; qua hết -> S2 nếu vượt khối lượng, không thì khối lượng.
  const decision = !N3 ? D.passButNotSuperior : !(N1 && N2 && N4 && N5) ? D.fail : superior ? D.passAllAndSuperior : D.passButNotSuperior;
  const falsePerTrue = (p) => (p ? (1 - p) / p : null), nd = days.length || null;
  const perDay = (h, v) => (nd ? { correct: h / nd, wrong: (v - h) / nd } : null);
  return {
    days: days.length, alerts: tot.n, alertsWithOutcome: tot.v2, alertsPerDay: nd ? tot.n / nd : null, base: tot.base,
    rate: { r2: tot.p2, volume: tot.pv, r1score: tot.p1 }, lift: tot.lift,
    falsePerTrue: { r2: falsePerTrue(tot.p2), volume: falsePerTrue(tot.pv), r1score: falsePerTrue(tot.p1) },
    perDay: { r2: perDay(sum(days, "h2"), sum(days, "v2")), volume: perDay(sum(days, "hv"), sum(days, "vv")), r1score: perDay(sum(days, "h1"), sum(days, "v1")) },
    missingOutcome: { r2: tot.n - tot.v2 },
    ci, clusters, halves: halves.map((h) => ({ alerts: h.v2, lift: h.lift })),
    gates: { N1, N2, N3, N4, N5, superiorToVolume: superior }, passed, decision,
  };
}
