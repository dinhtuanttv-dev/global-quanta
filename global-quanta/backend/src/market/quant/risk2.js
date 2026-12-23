// RISK-r2 — nhãn D có dung sai, xếp hạng Parkinson 22 phiên trong ngày, đối chứng cùng ngân sách, cổng Q1–Q5 và độ lệch phát biểu
// (docs/quant-models/04_PREREG_RISK-r2.md). Hàm thuần, không huấn luyện (không rò nhãn), không nhìn tương lai. RISK-r1 không đổi.
import { rng } from "../structure/ml.js";
import { FEATURES } from "./riskDefs.js";
import { RISK2, RISK2_PREREG } from "./risk2Defs.js";
import { prepareSeries } from "./riskFeatures.js";
import { chunkBySession, clusterCount } from "./sessions.js";

const fin = Number.isFinite;
const PK22 = FEATURES.indexOf("lnPK22");
const byTickerAsc = (a, b) => (a.ticker < b.ticker ? -1 : a.ticker > b.ticker ? 1 : 0);

/** Nhãn D có dung sai (sửa R01: 90/100 − 1 = −0,09999999999999998 không còn bị tính 0). */
export const isDrawdown = (minClose, close) => minClose / close - 1 <= RISK2.drawdown + RISK2.epsilon;

/** Nhãn D theo r2 cho mọi mẫu của bảng r1: Map "mã|ngày" -> { d, endC } (endC = chỉ số lịch của phiên thứ 20, lúc nhãn được biết). Mẫu thiếu nhãn r1 (chưa đủ 20 phiên / quá trần phiên lịch) bị bỏ. */
export function relabel(panel, seriesOf) {
  const S = new Map(), out = new Map();
  for (const s of panel.samples) {
    if (!s.y) continue;
    let ser = S.get(s.ticker);
    if (!ser) { const p = prepareSeries(seriesOf.get(s.ticker)); ser = { p, pos: new Map(p.dates.map((d, i) => [d, i])) }; S.set(s.ticker, ser); }
    const e = ser.pos.get(s.date); if (e == null) continue;
    let mn = Infinity; for (let i = e + 1; i <= e + RISK2.horizon; i++) if (ser.p.close[i] < mn) mn = ser.p.close[i];
    if (!fin(mn)) continue;
    out.set(`${s.ticker}|${s.date}`, { d: isDrawdown(mn, ser.p.close[e]) ? 1 : 0, endC: s.y.endC, endDate: s.y.endDate });
  }
  return out;
}

const lnPK22 = (s) => s.x[PK22];

/** Chọn k mã đầu theo khoá giảm dần (hoà: mã tăng dần). */
export function pickTop(samples, key, k) {
  return [...samples].sort((a, b) => key(b) - key(a) || byTickerAsc(a, b)).slice(0, k);
}
export const alertCount = (n) => Math.max(RISK2.ranker.minAlerts, Math.round(RISK2.ranker.alertFraction * n));

/**
 * Một ngày: nhóm cảnh báo r2 (lnPK22), E1 (xác suất r1, nếu có), E2 (RV22) cùng ngân sách k_t. CHỌN bằng mọi mã được chấm tại t (không cần nhãn);
 * nhãn (`labelOf(s)` -> { d, endC, endDate } hoặc null) chỉ dùng để ĐẾM. Mẫu số từng nhóm = số mã có nhãn trong nhóm; mã thiếu nhãn bị loại, không thay thế.
 */
export function dayRecord(samples, labelOf, p1Of = () => null) {
  if (!samples.length) return null;
  const rows = samples.map((s) => { const l = labelOf(s); return { ...s, d: l?.d ?? null, endDate: l?.endDate ?? null, p1: p1Of(s) }; });
  const labeled = rows.filter((s) => s.d != null);
  if (!labeled.length) return null;
  const k = alertCount(rows.length), cnt = (a) => ({ v: a.filter((s) => s.d != null).length, h: a.reduce((x, s) => x + (s.d ?? 0), 0) });
  const r2 = cnt(pickTop(rows, lnPK22, k)), e2 = cnt(pickTop(rows, (s) => s.rv22, k)), base = cnt(rows);
  const out = { c: rows[0].c, date: rows[0].date, n: rows.length, k, v2: r2.v, h2: r2.h, ve2: e2.v, he2: e2.h, baseN: base.v, baseH: base.h,
    maxEndDate: labeled.reduce((m, s) => (s.endDate > m ? s.endDate : m), "") };
  const withP = rows.filter((s) => s.p1 != null);
  if (withP.length >= 1 && withP.length === rows.length) {
    const e1 = pickTop(withP, (s) => s.p1, k), c = cnt(e1), ok = e1.filter((s) => s.d != null);
    out.ve1 = c.v; out.he1 = c.h; out.pbar1 = ok.length ? ok.reduce((x, s) => x + s.p1, 0) / ok.length : null;
  }
  return out;
}

export function dayRecords(samples, labelOf, p1Of) {
  const by = new Map(); for (const s of samples) { if (!by.has(s.c)) by.set(s.c, []); by.get(s.c).push(s); }
  return [...by.keys()].sort((a, b) => a - b).map((c) => dayRecord(by.get(c), labelOf, p1Of)).filter(Boolean);
}

const sum = (a, k) => a.reduce((x, d) => x + (d[k] ?? 0), 0);
export function aggregate(days) {
  const N = sum(days, "baseN"), V = sum(days, "v2"), base = N ? sum(days, "baseH") / N : null;
  if (!V || !base) return { N, K: V, base, rate2: null, lift: null };
  const out = { N, K: V, base, rate2: sum(days, "h2") / V, lift: sum(days, "h2") / V / base, rateE2: sum(days, "ve2") ? sum(days, "he2") / sum(days, "ve2") : null };
  const m = days.filter((d) => d.ve1 > 0 && d.pbar1 != null);
  if (m.length) { const V1 = sum(m, "ve1"), V2 = sum(m, "v2"); out.matched = { days: m.length, K: V2, rate2: sum(m, "h2") / V2, rateE1: sum(m, "he1") / V1, rateE2: sum(m, "ve2") ? sum(m, "he2") / sum(m, "ve2") : null }; }
  return out;
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))]; };

export function bootstrapDays(days, { block, reps, seed, level }) {
  const blocks = chunkBySession(days, block); // khối `block` PHIÊN liên tiếp theo chỉ số phiên c (T-181)
  if (blocks.length < 2) return null;
  const r = rng(seed), lift = [], dE1 = []; const lo = (1 - level) / 2, hi = 1 - lo;
  for (let b = 0; b < reps; b++) {
    const ps = []; for (let i = 0; i < blocks.length; i++) ps.push(...blocks[Math.floor(r() * blocks.length)]);
    const g = aggregate(ps); if (g.lift == null) continue; lift.push(g.lift);
    if (g.matched) dE1.push(g.matched.rate2 - g.matched.rateE1);
  }
  return { lift: lift.length ? [q(lift, lo), q(lift, hi)] : null, diffE1: dE1.length ? [q(dE1, lo), q(dE1, hi)] : null, reps: lift.length };
}

/** Phân đoạn theo prereg đã sửa 22/12: các khối 125 phiên liên tiếp; khối cuối ngắn hơn 125 phiên được ghép vào khối trước. */
export function segments(days, size = RISK2_PREREG.gates.Q2.segmentSessions) {
  if (!days.length) return [];
  const parts = chunkBySession(days, size); // đoạn = `size` PHIÊN liên tiếp theo chỉ số phiên c (T-181), không phải `size` phần tử
  const c0 = days[0].c, lastC = days.at(-1).c;
  if (parts.length > 1 && lastC - (c0 + Math.floor((lastC - c0) / size) * size) + 1 < size) { const tail = parts.pop(); parts[parts.length - 1] = [...parts.at(-1), ...tail]; }
  return parts.map((ds, i) => ({ label: `đoạn ${i + 1} (${ds[0].date} → ${ds.at(-1).date})`, days: ds, ...aggregate(ds) }));
}

const round1 = (x) => Math.round(x * 10) / 10;
/**
 * Phát biểu lift tại đầu một đoạn 20 phiên có chỉ số phiên `cb`: từ các ngày có c ∈ [cb − trailing, cb) ĐÃ BIẾT kết cục trước `asOf`, làm tròn 0,1.
 * null khi sổ chưa trải đủ `trailing` phiên trước cb (T-181: tính theo PHIÊN thật, không theo số ngày còn mẫu).
 */
export function statementAt(days, cb, trailing = RISK2.statement.trailingSessions, asOf = days.find((d) => d.c === cb)?.date ?? null) {
  if (!days.length || days[0].c + trailing > cb) return null;
  const hist = days.filter((d) => d.c >= cb - trailing && d.c < cb && (d.maxEndDate == null || asOf == null || d.maxEndDate < asOf));
  const g = aggregate(hist);
  return g.lift != null ? round1(g.lift) : null;
}

/**
 * Độ lệch phát biểu (Q4). Cứ 20 phiên (từ phiên thứ `trailing`): L̂ = statementAt (làm tròn 0,1, chỉ dùng ngày đã biết kết cục);
 * độ lệch r2 = |L̂ − lift thực của đoạn| / lift thực. r1: nhóm top theo xác suất r1, độ lệch = |p̄ − tỷ lệ D thực| / tỷ lệ thực.
 * Hai sai số được tính trên CÙNG tập đoạn (đoạn thiếu E1 hoặc tỷ lệ thực r1 = 0 bị loại khỏi cả hai); `blocks` = số đoạn dùng, `dropped` = số đoạn bị loại.
 */
export function statementErrors(days, { refresh = RISK2.statement.refreshSessions, trailing = RISK2.statement.trailingSessions } = {}) {
  const e2 = [], e1 = []; let dropped = 0;
  if (!days.length) return { blocks: 0, dropped: 0, err2: null, err1: null, ratio: null };
  const c0 = days[0].c, lastC = days.at(-1).c;
  for (let cb = c0 + trailing; cb + refresh - 1 <= lastC; cb += refresh) { // đoạn 20 PHIÊN: c ∈ [cb, cb + refresh)
    const asOf = days.find((d) => d.c >= cb)?.date ?? null;
    const L = statementAt(days, cb, trailing, asOf), cur = days.filter((d) => d.c >= cb && d.c < cb + refresh), gc = aggregate(cur), m = cur.filter((d) => d.ve1 > 0 && d.pbar1 != null);
    if (!cur.length) { dropped++; continue; }
    if (L == null || !gc.lift || !m.length) { dropped++; continue; }
    const V1 = sum(m, "ve1"), realized = sum(m, "he1") / V1, pbar = m.reduce((x, d) => x + d.pbar1 * d.ve1, 0) / V1;
    if (!(realized > 0)) { dropped++; continue; }
    e2.push(Math.abs(L - gc.lift) / gc.lift); e1.push(Math.abs(pbar - realized) / realized);
  }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const err2 = mean(e2), err1 = mean(e1);
  return { blocks: e2.length, dropped, err2, err1, ratio: err2 != null && err1 != null ? (err2 > 0 ? err1 / err2 : Infinity) : null };
}

/**
 * Chấm cổng Q1–Q5 + cây quyết định. Q3 / Q4 = null khi CHƯA ĐỦ ĐỐI CHỨNG (không có E1 hoặc chưa đủ đoạn), khác với false (đã đo và trượt).
 * `decision`: none | pending-e1 | keep-r1-rank-relative-statement | relative-statement-q4-pending | relative-statement | relative-statement-better.
 */
export function evaluateRisk2(days, { bootstrap = RISK2_PREREG.bootstrap } = {}) {
  const G = RISK2_PREREG.gates, tot = aggregate(days), ci = bootstrapDays(days, bootstrap), segs = segments(days);
  const clusters = clusterCount(days, G.Q5.clusterSessions), st = statementErrors(days); // cụm 20 PHIÊN theo chỉ số phiên c
  const Q1 = tot.lift != null && tot.lift >= G.Q1.minLift && Boolean(ci?.lift) && ci.lift[0] >= G.Q1.liftLowerCi;
  const Q2 = segs.length > 0 && segs.every((s) => s.lift != null && s.lift >= G.Q2.minLiftPerSegment && s.K >= G.Q2.minAlertsPerSegment);
  const Q3 = ci?.diffE1 ? ci.diffE1[0] > G.Q3.nonInferiorityPoints : null;
  const superiorToR1 = ci?.diffE1 ? ci.diffE1[0] > G.Q3.superiorityLowerCi : null;
  const Q4 = st.blocks > 0 && st.ratio != null ? st.ratio >= G.Q4.minErrorRatio : null;
  const Q5 = segs.length > 0 && segs.every((s) => s.K >= G.Q5.minAlertsPerSegment) && clusters >= G.Q5.minClusters;
  const decision = !Q1 || !Q2 || !Q5 ? "none" : Q3 === null ? "pending-e1" : !Q3 ? "keep-r1-rank-relative-statement" : Q4 === null ? "relative-statement-q4-pending" : Q4 ? "relative-statement-better" : "relative-statement";
  return { days: days.length, alerts: tot.K, base: tot.base, rate: { r2: tot.rate2, rv22: tot.rateE2, r1: tot.matched?.rateE1 ?? null }, lift: tot.lift, ci,
    segments: segs.map((s) => ({ label: s.label, alerts: s.K, lift: s.lift })), clusters, statement: st, gates: { Q1, Q2, Q3, Q4, Q5, superiorToR1 }, decision,
    matchedDays: tot.matched?.days ?? 0 };
}
