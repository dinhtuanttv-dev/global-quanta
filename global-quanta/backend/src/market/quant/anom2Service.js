// ANOM-r2 — dịch vụ Gateway (sau công tắc FEATURE_QUANT_ANOM2, mặc định TẮT). docs/quant-models/14_PREREG_ANOM-r2.md §5, §8.
// Chạy sau Top 20 trên chuỗi giá alpha đã nạp. Không huấn luyện, không mạng. KV "local:" = chỉ trên volume.
// Sổ tiến BẤT BIẾN: mỗi ngày lưu bản chụp (điểm S2 + z của MỌI mã được chấm, cảnh báo, C1, C2) MỘT LẦN; sau này chỉ bổ sung kết cục. `latest` dựng từ bản chụp,
// không tính lại. Lỗi đọc KV làm dừng lượt chạy (không ghi đè sổ). Đổi băm: sổ cũ được lưu sang khoá riêng, không bị xoá.
import { buildAnomPanel } from "./anomaly.js";
import { ANOM2, ANOM2_ENGINE, ANOM2_LABEL, ANOM2_PREREG, ANOM2_PREREG_HASH } from "./anom2Defs.js";
import { evaluateAnom2, pickDay } from "./anom2.js";
import { lastCompletedSessionDate } from "../calendar.js";
import { extendCal, withSessions } from "./sessions.js";

export const ANOM2_KV = Object.freeze({ latest: "local:quant:anom2:latest", ledger: "local:quant:anom2:ledger" });
const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : null);
const MAX_DAYS = 1500;
const PENDING_SESSIONS = ANOM2.maxLabelSpan + 2;

// `cal` = lịch phiên VN-Index (chỉ nối thêm): chỉ số phiên THẬT của mỗi ngày, kể cả khi dịch vụ bỏ lỡ ngày (T-181).
export const emptyAnom2Ledger = () => ({ prereg: ANOM2_PREREG.id, engine: ANOM2_ENGINE, hash: ANOM2_PREREG_HASH, startedAt: null, cal: [], days: {} });

/** Bản chụp một ngày từ mẫu của ngày đó (chưa có kết cục). rows = [mã, S2, z_khối lượng, z_biên độ, z_vượt chỉ số, điểm r1] cho mọi mã được chấm. */
export function snapshotDay(samples) {
  const p = pickDay(samples);
  return {
    rows: p.eligible.map((s) => [s.ticker, r4(s.s2), r4(s.z?.volume), r4(s.z?.range), r4(s.z?.excess), r4(s.score)]).sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    alerts: p.alerts.map((s) => [s.ticker, r4(s.s2)]), c1: p.c1.map((s) => s.ticker), c2: p.c2.map((s) => s.ticker), out: null,
  };
}
export const scoredOf = (day) => day.rows.map((r) => r[0]);
/** KHÔNG ghi đè nếu ngày đã có trong sổ. */
export function addSnapshot(ledger, date, snap) {
  if (ledger.days[date]) return ledger;
  const days = { ...ledger.days, [date]: snap };
  const keep = Object.keys(days).sort().slice(-MAX_DAYS);
  return { ...ledger, startedAt: ledger.startedAt ?? date, days: Object.fromEntries(keep.map((k) => [k, days[k]])) };
}

/**
 * Bổ sung kết cục cho các ngày đã chốt: `matured` = Map ngày -> mẫu của ngày đó (có y). Chỉ xét mã nằm trong BẢN CHỤP (tập đã chấm tại t),
 * không dùng universe dựng lại sau này. Mã thiếu kết cục bị loại khỏi mẫu số (v2 / vv / v1), không tính là sai. Ngày đã có `out` không đổi.
 */
export function matureLedger(ledger, matured) {
  const days = { ...ledger.days };
  for (const [date, samples] of matured) {
    const d = days[date]; if (!d || d.out) continue;
    const scored = new Set(scoredOf(d)), hit = new Map(samples.filter((s) => s.y && scored.has(s.ticker)).map((s) => [s.ticker, s.y.hit]));
    const side = (tickers) => { const ok = tickers.filter((t) => hit.has(t)); return { v: ok.length, h: ok.reduce((a, t) => a + hit.get(t), 0) }; };
    const a = side(d.alerts.map(([t]) => t)), c1 = side(d.c1), c2 = side(d.c2);
    days[date] = { ...d, out: { v2: a.v, h2: a.h, vv: c1.v, hv: c1.h, v1: c2.v, h1: c2.h, baseN: hit.size, baseH: [...hit.values()].reduce((x, y) => x + y, 0), missing: d.alerts.length - a.v } };
  }
  return { ...ledger, days };
}

/** Các ngày đã có kết cục, theo thứ tự ngày -> đầu vào của evaluateAnom2. */
export function ledgerDays(ledger) {
  const rows = Object.keys(ledger.days).sort().filter((k) => ledger.days[k].out).map((date) => ({ date, n: ledger.days[date].alerts.length, ...ledger.days[date].out }));
  return withSessions(rows, ledger.cal).days; // c = chỉ số phiên thật
}

export function anom2Forward(ledger) {
  const days = ledgerDays(ledger), need = ANOM2_PREREG.phases.forward.minSessions;
  const base = { sessions: days.length, need, startedAt: ledger.startedAt };
  if (days.length < need) return { ...base, verdict: "ĐANG GHI" };
  const ev = evaluateAnom2(days);
  return { ...base, ...ev, verdict: !ev.passed ? "KHÔNG ĐẠT" : ev.decision === "S2" ? "ĐẠT (vượt khối lượng)" : "ĐẠT (không phân biệt được với khối lượng)" };
}

export function createAnom2Service({ service, now = Date.now, log = console, isFresh = (date, t) => date >= lastCompletedSessionDate(new Date(t)) }) {
  const store = service.store;
  // Lỗi đọc KV được ném lên (không đổi thành "chưa có sổ") để lượt chạy dừng và KHÔNG ghi đè sổ đang có.
  const get = async (k) => (await store.getKv(k))?.value ?? null;

  async function onAlphaBuilt({ seriesOf, benchBars }) {
    const started = now();
    if (!seriesOf?.size || !benchBars?.length) return null;
    const cal = benchBars.map((b) => b.date), lastDate = cal.at(-1);
    let ledger = (await get(ANOM2_KV.ledger)) ?? emptyAnom2Ledger();
    if (ledger.hash !== ANOM2_PREREG_HASH) {
      await store.setKv(`${ANOM2_KV.ledger}:${ledger.hash}`, ledger); // lưu nguyên sổ cũ trước khi chuyển băm
      ledger = { ...emptyAnom2Ledger(), archived: { hash: ledger.hash, days: Object.keys(ledger.days ?? {}).length } };
    }
    const pending = Object.keys(ledger.days).filter((d) => !ledger.days[d].out).sort();
    const windowFrom = cal[Math.max(0, cal.length - 1 - PENDING_SESSIONS)], from = pending[0] && pending[0] < windowFrom ? pending[0] : windowFrom;
    const panel = buildAnomPanel({ benchBars, seriesOf }, { fromDate: from });
    const byDate = new Map(); for (const s of panel.samples) { if (!byDate.has(s.date)) byDate.set(s.date, []); byDate.get(s.date).push(s); }
    const today = byDate.get(lastDate) ?? [];
    if (today.length && !ledger.days[lastDate]) {
      if (isFresh(lastDate, now())) ledger = addSnapshot(ledger, lastDate, snapshotDay(today));
      else log.warn?.(`[quant-anom2] ${lastDate} chưa phải phiên đã đóng gần nhất: không ghi bản chụp`);
    }
    const ripe = cal[Math.max(0, cal.length - 1 - ANOM2.maxLabelSpan)]; // đã qua đủ 8 phiên lịch: kết cục của mọi mã đã chốt
    const matured = new Map(); for (const [d, ss] of byDate) if (d <= ripe && ledger.days[d] && !ledger.days[d].out) matured.set(d, ss);
    ledger = matureLedger({ ...ledger, cal: extendCal(ledger.cal, cal) }, matured);
    await store.setKv(ANOM2_KV.ledger, ledger);
    const snap = ledger.days[lastDate], forward = anom2Forward(ledger);
    const rowOf = new Map((snap?.rows ?? []).map((r) => [r[0], r]));
    const view = (t) => { const r = rowOf.get(t); return r ? { ticker: t, s2: r[1], z: { volume: r[2], range: r[3], excess: r[4] } } : { ticker: t }; };
    const doc = {
      engine: ANOM2_ENGINE, prereg: ANOM2_PREREG.id, hash: ANOM2_PREREG_HASH, label: ANOM2_LABEL, dataAsOf: lastDate, builtAt: new Date(now()).toISOString(),
      policy: ANOM2.policy, snapshotDate: snap ? lastDate : null, scored: snap?.rows.length ?? 0, scoredTickers: snap ? scoredOf(snap) : null,
      alerts: snap ? snap.alerts.map(([t]) => view(t)) : [], volumeAlerts: snap ? snap.c1.map(view) : [],
      forward: { sessions: forward.sessions, need: forward.need, verdict: forward.verdict, decision: forward.decision ?? null }, ms: now() - started,
    };
    await store.setKv(ANOM2_KV.latest, doc);
    log.info?.(`[quant-anom2] ${lastDate}: ${doc.alerts.length} cảnh báo / ${doc.scored} mã chấm, sổ tiến ${forward.sessions} phiên, ${doc.ms} ms`);
    return doc;
  }
  return { onAlphaBuilt, latest: () => get(ANOM2_KV.latest), forward: async () => anom2Forward((await get(ANOM2_KV.ledger)) ?? emptyAnom2Ledger()) };
}
