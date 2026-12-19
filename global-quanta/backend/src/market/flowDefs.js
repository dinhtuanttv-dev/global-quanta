// Định nghĩa chung của bảng Dòng tiền (Sổ phiên đối soát PR 1, FEATURE_FLOW_LEDGER, docs/dong-tien/04_SO_PHIEN.md).
// Hàm thuần, không gọi mạng. Mọi engine dòng tiền (taFlow, flowHistory, ife, watchlistFlow) dùng chung một đồng hồ phiên
// THEO SÀN và THEO NGÀY thay cho 4 bản chép giờ HOSE; một hằng số ngưỡng phủ tick; một cách dựng ngưỡng lệnh lớn chỉ từ phiên trước.
//
// Lịch phiên (giờ VN, phút từ 0:00). Một nến phút được gắn vào pha theo phút bắt đầu của nó; khung [start, end) nửa mở.
//   HOSE  : ATO 9:00–9:15 (lệnh khớp ATO in ở nến 9:15 nên ATO gồm cả phút 9:15), liên tục 9:16–11:30 và 13:00–14:30,
//           ATC từ 14:30 (gồm phút khớp 14:45 và mọi nến sau đó, y như 17 khung hiện có ở intradayModel.js).
//   HNX   : liên tục 9:00–11:30 và 13:00–14:30 (không có ATO), ATC 14:30–14:45 (gồm phút khớp 14:45), PLO từ 14:46.
//   UPCOM : liên tục 9:00–11:30 và 13:00–15:00 (không có ATO/ATC), nến từ 15:01 là "sau phiên".
// Nguồn: lịch phiên theo sàn đã có ở strategies/sepa/intraday.js (IA0, 05/12/2026). GIẢ ĐỊNH chưa đối chiếu lại quy chế sàn hiện hành:
//   - phút 14:45 của HNX chứa lệnh khớp ATC (giống ATO HOSE in ở 9:15), PLO bắt đầu từ nến 14:46;
//   - nến UPCoM đúng 15:00 vẫn là khớp liên tục.
// Đổi quy chế: thêm một dòng vào SCHEDULE_CHANGES (sàn, ngày hiệu lực, lịch mới); phiên trước ngày hiệu lực giữ lịch cũ.

import { historicalExchange, exchangeOnDate, EXCHANGE_TRANSITIONS } from "./exchangeOf.js";

/** Phiên bản định nghĩa: ghi vào mỗi dòng sổ để biết dòng được tính theo bộ định nghĩa nào. */
export const FLOW_DEFS_VERSION = "fd-1";

export const FLOW_EXCHANGES = Object.freeze(["HOSE", "HNX", "UPCOM"]);
export const PHASES = Object.freeze(["PRE", "ATO", "LO", "BREAK", "ATC", "PLO", "AFTER"]);
/** Pha khớp định kỳ: khối KL thật nhưng KHÔNG mang chiều mua/bán chủ động. */
export const AUCTION_PHASES = Object.freeze(["ATO", "ATC", "PLO"]);

const hm = (h, m) => h * 60 + m;
const END = 24 * 60;
const win = (phase, start, end) => Object.freeze({ phase, start, end });

const HOSE_2026 = Object.freeze([
  win("ATO", hm(9, 0), hm(9, 16)),
  win("LO", hm(9, 16), hm(11, 30)),
  win("BREAK", hm(11, 30), hm(13, 0)),
  win("LO", hm(13, 0), hm(14, 30)),
  win("ATC", hm(14, 30), END),
]);
const HNX_2026 = Object.freeze([
  win("LO", hm(9, 0), hm(11, 30)),
  win("BREAK", hm(11, 30), hm(13, 0)),
  win("LO", hm(13, 0), hm(14, 30)),
  win("ATC", hm(14, 30), hm(14, 46)),
  win("PLO", hm(14, 46), END),
]);
const UPCOM_2026 = Object.freeze([
  win("LO", hm(9, 0), hm(11, 30)),
  win("BREAK", hm(11, 30), hm(13, 0)),
  win("LO", hm(13, 0), hm(15, 1)),
  win("AFTER", hm(15, 1), END),
]);

/** Lịch gốc của từng sàn (áp cho mọi ngày trước thay đổi đầu tiên trong SCHEDULE_CHANGES). */
export const BASE_SCHEDULES = Object.freeze({ HOSE: HOSE_2026, HNX: HNX_2026, UPCOM: UPCOM_2026 });
/** Thay đổi quy chế theo ngày: [{ exchange, effective: "YYYY-MM-DD", windows }]. Hiện chưa có thay đổi nào. */
export const SCHEDULE_CHANGES = Object.freeze([]);

/** Chuẩn hoá tên sàn; không rõ -> HOSE (giữ hành vi cũ của mọi engine). */
export function normalizeExchange(raw) {
  const s = String(raw ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  if (s.startsWith("HNX") && !s.includes("UPCOM")) return "HNX";
  if (s.includes("UPCOM") || s === "UPC") return "UPCOM";
  return "HOSE";
}

/** Lịch phiên của sàn tại ngày `date` (YYYY-MM-DD; thiếu ngày -> lịch hiện hành). */
export function scheduleFor(exchange, date = null, changes = SCHEDULE_CHANGES) {
  const ex = normalizeExchange(exchange);
  let out = BASE_SCHEDULES[ex];
  let at = "";
  for (const c of changes) {
    if (normalizeExchange(c.exchange) !== ex) continue;
    if ((date == null || c.effective <= date) && c.effective >= at) { out = c.windows; at = c.effective; }
  }
  return out;
}

/** Pha của nến phút bắt đầu ở phút `minute` (giờ VN) của sàn `exchange` trong phiên `date`. */
export function phaseOf(exchange, minute, date = null, changes = SCHEDULE_CHANGES) {
  if (minute === null || minute === undefined || !Number.isFinite(minute)) return null;
  const windows = scheduleFor(exchange, date, changes);
  if (minute < windows[0].start) return "PRE";
  for (const w of windows) if (minute >= w.start && minute < w.end) return w.phase;
  return "AFTER";
}

export const isAuctionPhase = (phase) => AUCTION_PHASES.includes(phase);
/** Phút khớp lệnh liên tục (cơ sở duy nhất của chiều mua/bán chủ động). */
export const isContinuousMinute = (exchange, minute, date = null) => phaseOf(exchange, minute, date) === "LO";
/** Phút khớp định kỳ (ATO / ATC / PLO): KL thật, không có chiều. */
export const isAuctionMinute = (exchange, minute, date = null) => isAuctionPhase(phaseOf(exchange, minute, date));

/** Các đoạn khớp liên tục của sàn trong ngày: [{ start, end }] (để test và vẽ trục). */
export function continuousWindows(exchange, date = null) {
  return scheduleFor(exchange, date).filter((w) => w.phase === "LO").map(({ start, end }) => ({ start, end }));
}

/** Số phút khớp liên tục của sàn trong ngày (HOSE 224, HNX 240, UPCoM 271 với lịch gốc). */
export function continuousMinutes(exchange, date = null) {
  return continuousWindows(exchange, date).reduce((s, w) => s + (w.end - w.start), 0);
}

/**
 * Sàn của một mã TẠI MỘT PHIÊN. Thứ tự tin cậy:
 *   1. sàn ghi trên dòng market_daily của chính phiên đó (dailyExchange) — số sàn công bố;
 *   2. mã đã chuyển sàn (moved, từ KV exchangeMoved): phiên trước ngày hiệu lực theo sàn nguồn (historicalExchange);
 *   3. phiên chưa có dòng ngày (hôm nay): sàn của phiên cuối có dữ liệu + lịch chuyển sàn (exchangeOnDate);
 *   4. không biết gì -> HOSE (hành vi cũ).
 */
export function sessionExchange({ symbol = null, date, dailyExchange = null, current = null, lastDate = null, moved = null, transitions = EXCHANGE_TRANSITIONS } = {}) {
  if (dailyExchange) return normalizeExchange(dailyExchange);
  if (current) {
    const hist = historicalExchange(symbol, date, normalizeExchange(current), moved);
    return normalizeExchange(lastDate ? exchangeOnDate(hist, lastDate, date, transitions) : hist);
  }
  return "HOSE";
}

/**
 * Map ngày -> sàn cho một mã từ các dòng market_daily của mã đó (cũ -> mới) và danh sách phiên cần biết.
 * Phiên không có dòng ngày (thường là hôm nay) suy từ dòng gần nhất TRƯỚC nó + lịch chuyển sàn, không nhìn dòng sau.
 */
export function exchangeByDate(dailyRows, dates, { transitions = EXCHANGE_TRANSITIONS } = {}) {
  const known = [...(dailyRows ?? [])].filter((r) => r?.date && r.exchange).sort((a, b) => a.date.localeCompare(b.date));
  const byDate = new Map(known.map((r) => [r.date, normalizeExchange(r.exchange)]));
  const out = new Map();
  for (const d of dates ?? []) {
    if (byDate.has(d)) { out.set(d, byDate.get(d)); continue; }
    let prev = null;
    for (const r of known) { if (r.date < d) prev = r; else break; }
    out.set(d, prev ? normalizeExchange(exchangeOnDate(normalizeExchange(prev.exchange), prev.date, d, transitions)) : "HOSE");
  }
  return out;
}

/** Ngưỡng phủ tick duy nhất: dùng Lee–Ready khi tick đã phân loại ≥ 60% KL khớp liên tục của phiên, ngược lại BVC. */
export const TICK_COVERAGE_MIN = 0.6;

/** Chọn phương pháp chiều cho một phiên từ KL tick đã phân loại và KL khớp liên tục (nến phút). */
export function directionMethod(classifiedVolume, continuousVolume, minCoverage = TICK_COVERAGE_MIN) {
  return continuousVolume > 0 && classifiedVolume >= minCoverage * continuousVolume ? "LEE_READY" : "BVC";
}

const median = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * Ngưỡng lệnh lớn của phiên `date` CHỈ từ các phiên TRƯỚC nó: trung vị số đo phiên (vd. p95 KL phút liên tục) của tối đa
 * `window` phiên liền trước. Chưa đủ `minPrior` phiên trước -> null (không gắn "lệnh lớn" cho phiên đó, thay vì dùng chính
 * phiên đang xét như bản cũ). Thêm phiên sau `date` không đổi kết quả.
 * @param {{ date: string, value: number|null }[]} perSession  số đo của từng phiên, thứ tự bất kỳ
 */
export function priorLargeThreshold(perSession, date, opts = {}) {
  const prior = (perSession ?? [])
    .filter((s) => s?.date && s.date < date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => s.value);
  return thresholdFromPrior(prior, opts);
}

/** Như priorLargeThreshold khi đã có sẵn số đo của các phiên TRƯỚC theo thứ tự thời gian (cũ -> mới). */
export function thresholdFromPrior(priorValues, { window = 60, minPrior = 10 } = {}) {
  const prior = (priorValues ?? []).slice(-window).filter((v) => Number.isFinite(v) && v > 0);
  return prior.length >= minPrior ? median(prior) : null;
}

/** Tổng KL theo pha của một phiên từ nến phút (date ISO "YYYY-MM-DDTHH:MM"): { ATO, LO, ATC, PLO, other, total }. */
export function phaseVolumes(bars, exchange, date = null) {
  const out = { ATO: 0, LO: 0, ATC: 0, PLO: 0, other: 0, total: 0 };
  for (const b of bars ?? []) {
    const m = String(b?.date ?? "").match(/T(\d{2}):(\d{2})/);
    const v = Number(b?.volume) || 0;
    if (!m || !(v > 0)) continue;
    const phase = phaseOf(exchange, Number(m[1]) * 60 + Number(m[2]), date ?? String(b.date).slice(0, 10));
    if (phase === "ATO" || phase === "LO" || phase === "ATC" || phase === "PLO") out[phase] += v;
    else out.other += v;
    out.total += v;
  }
  return out;
}
