// ANOM-r1 G3 — dịch vụ Gateway (sau công tắc FEATURE_QUANT_ANOMALY, mặc định TẮT). Chạy sau Top 20 (16:10) trên chuỗi giá alpha đã nạp.
// Không huấn luyện (luật cố định), không mạng, không mô hình ngôn ngữ. KV "local:" = chỉ trên volume.
//   - Mỗi phiên: điểm bất thường cho universe theo thời điểm, danh sách mã có cờ.
//   - Sổ tiến: thống kê theo ngày khi đủ 5 phiên kết cục; cổng A1 như prereg khi ≥ 60 phiên.
import { buildAnomPanel, dayStats, evaluateDays } from "./anomaly.js";
import { ANOM, ANOM_ENGINE, ANOM_LABEL, ANOM_PREREG, ANOM_PREREG_HASH } from "./anomDefs.js";
import { extendCal, withSessions } from "./sessions.js";

export const ANOM_KV = Object.freeze({ latest: "local:quant:anom:latest", ledger: "local:quant:anom:ledger" });
const r2 = (x) => (Number.isFinite(x) ? Math.round(x * 100) / 100 : null);
const PENDING_SESSIONS = ANOM.maxLabelSpan + 2;

// `cal` = lịch phiên VN-Index (chỉ nối thêm) để đánh số phiên THẬT cho cụm / khối bootstrap, kể cả khi dịch vụ bỏ lỡ ngày (T-181).
export const emptyAnomLedger = () => ({ prereg: ANOM_PREREG.id, engine: ANOM_ENGINE, hash: ANOM_PREREG_HASH, startedAt: null, cal: [], days: [] });

/** Thêm các ngày mới đã đủ kết cục (mỗi ngày một lần). */
export function mergeAnomDays(ledger, days) {
  const have = new Set(ledger.days.map((d) => d.date));
  const add = days.filter((d) => !have.has(d.date)).map((d) => ({ date: d.date, v: d.v }));
  const all = [...ledger.days, ...add].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-500);
  return { ...ledger, startedAt: ledger.startedAt ?? all[0]?.date ?? null, days: all };
}

/** Cổng sổ tiến: c = thứ tự ngày trong sổ (cụm 20 phiên tính trên thứ tự này). */
export function anomForward(ledger) {
  const { days } = withSessions(ledger.days.map((d) => ({ date: d.date, v: d.v })), ledger.cal); // c = chỉ số phiên thật (sổ cũ chưa có lịch: vị trí mảng)
  const ev = evaluateDays(days);
  return { sessions: days.length, need: ANOM_PREREG.phases.forward.minSessions, startedAt: ledger.startedAt, ...ev, verdict: days.length < ANOM_PREREG.phases.forward.minSessions ? "ĐANG GHI" : ev.gates.A1 ? "ĐẠT" : "KHÔNG ĐẠT" };
}

export function createAnomService({ service, now = Date.now, log = console, startDate = null }) {
  const store = service.store;
  const get = async (k) => (await store.getKv(k).catch(() => null))?.value ?? null;

  async function onAlphaBuilt({ seriesOf, benchBars }) {
    const started = now();
    if (!seriesOf?.size || !benchBars?.length) return null;
    const cal = benchBars.map((b) => b.date);
    let ledger = (await get(ANOM_KV.ledger)) ?? emptyAnomLedger();
    if (ledger.hash !== ANOM_PREREG_HASH) ledger = { ...emptyAnomLedger(), archived: { hash: ledger.hash, days: ledger.days?.length ?? 0 } };
    // bảng nhỏ: PENDING_SESSIONS phiên gần nhất là đủ cho cờ hôm nay và các ngày vừa đủ kết cục
    const from = cal[Math.max(0, cal.length - 1 - PENDING_SESSIONS)];
    const panel = buildAnomPanel({ benchBars, seriesOf }, { fromDate: startDate && startDate > from ? startDate : from });
    const lastDate = cal.at(-1);
    // chỉ ghi ngày từ khi bắt đầu sổ (lần chạy đầu: chỉ các ngày sau hôm nay về sau mới vào sổ)
    const since = ledger.startedAt ?? lastDate;
    const ripe = cal[Math.max(0, cal.length - 1 - ANOM.maxLabelSpan)]; // ngày đã qua đủ 8 phiên lịch: kết cục của mọi mã đã chốt
    const matured = dayStats(panel.samples.filter((s) => s.date >= since && s.date <= ripe));
    ledger = mergeAnomDays({ ...ledger, startedAt: since, cal: extendCal(ledger.cal, cal) }, matured);
    await store.setKv(ANOM_KV.ledger, ledger);
    const today = panel.samples.filter((s) => s.date === lastDate);
    const flags = today.filter((s) => s.flag).sort((a, b) => b.score - a.score).map((s) => ({ ticker: s.ticker, score: r2(s.score), z: Object.fromEntries(Object.entries(s.z).map(([k, v]) => [k, r2(v)])) }));
    const forward = anomForward(ledger);
    const doc = { engine: ANOM_ENGINE, prereg: ANOM_PREREG.id, hash: ANOM_PREREG_HASH, label: ANOM_LABEL, dataAsOf: lastDate, builtAt: new Date(now()).toISOString(),
      threshold: ANOM.threshold, scored: today.length, scoredTickers: today.map((s) => s.ticker).sort(), flags, forward: { sessions: forward.sessions, need: forward.need, verdict: forward.verdict }, ms: now() - started };
    await store.setKv(ANOM_KV.latest, doc);
    log.info?.(`[quant-anom] ${lastDate}: ${flags.length}/${today.length} mã có cờ, sổ tiến ${forward.sessions} phiên, ${doc.ms} ms`);
    return doc;
  }

  return { onAlphaBuilt, latest: () => get(ANOM_KV.latest), forward: async () => anomForward((await get(ANOM_KV.ledger)) ?? emptyAnomLedger()) };
}
