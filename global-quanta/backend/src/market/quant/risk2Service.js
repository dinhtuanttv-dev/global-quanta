// RISK-r2 — dịch vụ Gateway (sau công tắc FEATURE_QUANT_RISK2, mặc định TẮT). docs/quant-models/04_PREREG_RISK-r2.md §5, §7, §10.
// Không huấn luyện (xếp hạng lnPK22 trong ngày). Sổ tiến BẤT BIẾN, riêng cho băm r2. KV "local:". Lỗi đọc KV làm dừng lượt chạy (không ghi đè sổ);
// đổi băm thì sổ cũ được lưu sang khoá riêng. AI chỉ được nói LIFT tương đối đã quan sát; không phát biểu xác suất tuyệt đối.
import { FEATURES } from "./riskDefs.js";
import { RISK2, RISK2_ENGINE, RISK2_LABEL, RISK2_PREREG, RISK2_PREREG_HASH } from "./risk2Defs.js";
import { alertCount, evaluateRisk2, pickTop, relabel, statementAt } from "./risk2.js";
import { buildPanel } from "./riskFeatures.js";
import { RISK_KV } from "./riskService.js";
import { lastCompletedSessionDate } from "../calendar.js";
import { extendCal, ordinalMap, withSessions } from "./sessions.js";

export const RISK2_KV = Object.freeze({ latest: "local:quant:risk2:latest", ledger: "local:quant:risk2:ledger" });
const PK22 = FEATURES.indexOf("lnPK22"), r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const MAX_DAYS = 1500;
/** Đối chứng E1 chỉ hợp lệ khi r1 đang chạy ĐÚNG cấu hình D mà prereg ghi (không nhận cấu hình dự phòng). */
export const E1_CONFIG = "D-LOGIT-1";

// `cal` = lịch phiên VN-Index (chỉ nối thêm): chỉ số phiên THẬT của mỗi ngày, kể cả khi dịch vụ bỏ lỡ ngày (T-181).
export const emptyRisk2Ledger = () => ({ prereg: RISK2_PREREG.id, engine: RISK2_ENGINE, hash: RISK2_PREREG_HASH, startedAt: null, cal: [], days: {} });
export const scoredOf = (day) => day.rows.map((r) => r[0]);

/** Bản chụp một ngày. rows = [mã, lnPK22, RV22, xác suất r1 hoặc null] cho mọi mã được chấm. `p1Map` = Map mã -> xác suất r1 (chỉ khi r1 chạy đúng E1_CONFIG). */
export function snapshotDay(samples, p1Map = null) {
  const k = alertCount(samples.length), key = (s) => s.x[PK22];
  const rows = samples.map((s) => [s.ticker, r4(key(s)), r4(s.rv22), p1Map?.has(s.ticker) ? Math.round(p1Map.get(s.ticker) * 1e6) / 1e6 : null]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const snap = { n: samples.length, k, rows, alerts: pickTop(samples, key, k).map((s) => [s.ticker, r4(key(s))]), e2: pickTop(samples, (s) => s.rv22, k).map((s) => s.ticker), e1: null, e1Config: null, out: null };
  if (p1Map && samples.every((s) => p1Map.has(s.ticker))) { snap.e1 = pickTop(samples, (s) => p1Map.get(s.ticker), k).map((s) => s.ticker); snap.e1Config = E1_CONFIG; }
  return snap;
}
/** KHÔNG ghi đè nếu ngày đã có trong sổ. */
export function addSnapshot(ledger, date, snap) {
  if (ledger.days[date]) return ledger;
  const days = { ...ledger.days, [date]: snap };
  return { ...ledger, startedAt: ledger.startedAt ?? date, days: Object.fromEntries(Object.keys(days).sort().slice(-MAX_DAYS).map((d) => [d, days[d]])) };
}
/**
 * `matured` = Map ngày -> Map mã -> { d, endDate } (chỉ gọi cho ngày ĐÃ QUA trần 25 phiên lịch, nên mọi nhãn sẽ có đã có). Chỉ xét mã trong bản chụp.
 * Mã thiếu nhãn bị loại khỏi mẫu số (v2 / ve2 / ve1). Ngày đã có `out` không đổi.
 */
export function matureLedger(ledger, matured) {
  const days = { ...ledger.days };
  for (const [date, labels] of matured) {
    const d = days[date]; if (!d || d.out) continue;
    const scored = new Set(scoredOf(d)), L = new Map([...labels].filter(([t]) => scored.has(t)));
    const side = (ts) => { const ok = ts.filter((t) => L.has(t)); return { v: ok.length, h: ok.reduce((a, t) => a + L.get(t).d, 0) }; };
    const a = side(d.alerts.map(([t]) => t)), e2 = side(d.e2), e1 = d.e1 ? side(d.e1) : null;
    let maxEndDate = ""; for (const l of L.values()) if (l.endDate > maxEndDate) maxEndDate = l.endDate;
    let pbar1 = null; if (e1?.v) { const p = new Map(d.rows.map((r) => [r[0], r[3]])); const ok = d.e1.filter((t) => L.has(t)); pbar1 = ok.reduce((x, t) => x + p.get(t), 0) / ok.length; }
    days[date] = { ...d, out: { v2: a.v, h2: a.h, ve2: e2.v, he2: e2.h, ...(e1 ? { ve1: e1.v, he1: e1.h, pbar1 } : {}), baseN: L.size, baseH: [...L.values()].reduce((x, l) => x + l.d, 0), maxEndDate, missing: d.alerts.length - a.v } };
  }
  return { ...ledger, days };
}
export function ledgerDays(ledger) {
  const rows = Object.keys(ledger.days).sort().filter((k) => ledger.days[k].out).map((date) => ({ date, n: ledger.days[date].n, k: ledger.days[date].k, ...ledger.days[date].out }));
  return withSessions(rows, ledger.cal).days; // c = chỉ số phiên thật
}
export function risk2Forward(ledger) {
  const days = ledgerDays(ledger), need = RISK2_PREREG.phases.forward.minSessions;
  const base = { sessions: days.length, need, startedAt: ledger.startedAt };
  if (days.length < need) return { ...base, verdict: "ĐANG GHI" };
  const ev = evaluateRisk2(days);
  const verdict = ev.decision === "none" ? "KHÔNG ĐẠT" : ev.decision === "pending-e1" ? "CHƯA ĐỦ ĐỐI CHỨNG (thiếu E1 của r1)" : ev.decision === "keep-r1-rank-relative-statement" ? "KHÔNG ĐẠT Q3 (kém r1)"
    : ev.decision === "relative-statement-q4-pending" ? "ĐẠT Q1–Q3 (Q4 chưa đủ đoạn)" : "ĐẠT (phát biểu tương đối)";
  return { ...base, ...ev, verdict };
}

/** Phát biểu lift ĐÚNG như prereg §6: đầu mỗi đoạn 20 phiên, từ 250 phiên gần nhất đã biết kết cục, làm tròn 0,1. null khi chưa đủ 250 phiên đã chốt. */
export function observedLift(ledger, asOfDate = null) {
  const days = ledgerDays(ledger); if (!days.length) return null;
  // Đoạn 20 PHIÊN neo tại phiên đầu của sổ (c0); đầu đoạn hiện tại cb = c0 + 20 · floor((c_nay − c0) / 20); ngày "đã biết kết cục" xét tại ngày của cb (cố định cả đoạn).
  const refresh = RISK2.statement.refreshSessions, cNow = asOfDate ? ordinalMap(ledger.cal).get(asOfDate) : days.at(-1).c;
  if (cNow == null) return null;
  const c0 = days[0].c, cb = c0 + refresh * Math.floor((cNow - c0) / refresh);
  const lift = statementAt(days, cb, RISK2.statement.trailingSessions, ledger.cal?.[cb] ?? null);
  return lift == null ? null : { lift, sessions: RISK2.statement.trailingSessions, blockStartSession: cb };
}

export function createRisk2Service({ service, now = Date.now, log = console, isFresh = (date, t) => date >= lastCompletedSessionDate(new Date(t)) }) {
  const store = service.store;
  const get = async (k) => (await store.getKv(k))?.value ?? null; // lỗi đọc được ném lên: không ghi đè sổ

  async function onAlphaBuilt({ seriesOf, benchBars }) {
    const started = now();
    if (!seriesOf?.size || !benchBars?.length) return null;
    const cal = benchBars.map((b) => b.date), lastDate = cal.at(-1);
    let ledger = (await get(RISK2_KV.ledger)) ?? emptyRisk2Ledger();
    if (ledger.hash !== RISK2_PREREG_HASH) {
      await store.setKv(`${RISK2_KV.ledger}:${ledger.hash}`, ledger);
      ledger = { ...emptyRisk2Ledger(), archived: { hash: ledger.hash, days: Object.keys(ledger.days ?? {}).length } };
    }
    const pending = Object.keys(ledger.days).filter((d) => !ledger.days[d].out).sort();
    const panel = buildPanel({ benchBars, seriesOf }, { fromDate: pending[0] && pending[0] < lastDate ? pending[0] : lastDate });
    const byDate = new Map(); for (const s of panel.samples) { if (!byDate.has(s.date)) byDate.set(s.date, []); byDate.get(s.date).push(s); }
    const today = byDate.get(lastDate) ?? [];
    if (today.length && !ledger.days[lastDate]) {
      if (isFresh(lastDate, now())) {
        const r1doc = await get(RISK_KV.latest);
        const ok = r1doc?.dataAsOf === lastDate && r1doc.active?.D === E1_CONFIG && Array.isArray(r1doc.rows); // E1 chỉ khi r1 chạy đúng cấu hình prereg
        const p1 = ok ? new Map(r1doc.rows.filter((r) => Number.isFinite(r.drawdown10Pct)).map((r) => [r.ticker, r.drawdown10Pct / 100])) : null;
        ledger = addSnapshot(ledger, lastDate, snapshotDay(today, p1));
      } else log.warn?.(`[quant-risk2] ${lastDate} chưa phải phiên đã đóng gần nhất: không ghi bản chụp`);
    }
    // Chốt một ngày khi đã qua đủ trần 25 phiên lịch (mọi mã, kể cả mã tạm ngừng, đã có nhãn hoặc không bao giờ có).
    const ripe = cal[Math.max(0, cal.length - 1 - RISK2.maxLabelSpan)], labels = relabel(panel, seriesOf), matured = new Map();
    for (const [d, ss] of byDate) {
      if (!ledger.days[d] || ledger.days[d].out || d > ripe) continue;
      const m = new Map(); for (const s of ss) { const l = labels.get(`${s.ticker}|${s.date}`); if (l) m.set(s.ticker, l); }
      matured.set(d, m);
    }
    ledger = matureLedger({ ...ledger, cal: extendCal(ledger.cal, cal) }, matured);
    await store.setKv(RISK2_KV.ledger, ledger);
    const snap = ledger.days[lastDate], forward = risk2Forward(ledger), obs = observedLift(ledger, lastDate);
    const rank = snap ? new Map([...snap.rows].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((r, i) => [r[0], i + 1])) : new Map();
    const doc = {
      engine: RISK2_ENGINE, prereg: RISK2_PREREG.id, hash: RISK2_PREREG_HASH, label: RISK2_LABEL, dataAsOf: lastDate, builtAt: new Date(now()).toISOString(),
      ranker: RISK2.ranker.feature, alertFraction: RISK2.ranker.alertFraction, snapshotDate: snap ? lastDate : null, scored: snap?.rows.length ?? 0, scoredTickers: snap ? scoredOf(snap) : null,
      alerts: snap ? snap.alerts.map(([ticker]) => ({ ticker, rank: rank.get(ticker) })) : [], ranks: snap ? Object.fromEntries([...rank].filter(([, r]) => r <= snap.k * 4)) : {},
      observedLift: obs, forward: { sessions: forward.sessions, need: forward.need, verdict: forward.verdict, decision: forward.decision ?? null }, ms: now() - started,
    };
    await store.setKv(RISK2_KV.latest, doc);
    log.info?.(`[quant-risk2] ${lastDate}: ${doc.alerts.length} cảnh báo / ${doc.scored} mã, sổ tiến ${forward.sessions} phiên, ${doc.ms} ms`);
    return doc;
  }
  return { onAlphaBuilt, latest: () => get(RISK2_KV.latest), forward: async () => risk2Forward((await get(RISK2_KV.ledger)) ?? emptyRisk2Ledger()) };
}
