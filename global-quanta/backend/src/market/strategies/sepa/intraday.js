// SEPA SP6 — cảnh báo PHÁ VỠ TRONG PHIÊN [s.265, s.270]: giá vượt pivot với khối lượng tăng đáng kể (≥ 1,4× TB50), mua trong vùng
// pivot → +5%, không đuổi giá. Khối lượng cả phiên được NGOẠI SUY từ khối lượng tới thời điểm hiện tại (s.270 — sách dùng 390 phút
// của Mỹ; HOSE: 9:00–11:30 + 13:00–14:45 ≈ 255 phút, kể cả ATO/ATC).
// Chỉ tính trên dữ liệu đã có; mỗi lần gọi trả trạng thái tại thời điểm đó (không nhìn trước).

import { SEPA } from "./config.js";
import { projectIntradayVolume } from "./indicators.js";

export const HOSE_SESSION_MINUTES = 255;
/** Dưới số phút này, ngoại suy khối lượng kém tin cậy (ATO chiếm tỷ trọng lớn). */
export const INTRADAY_MIN_RELIABLE = 15;

/** Số phút giao dịch HOSE đã trôi qua tại giờ VN `minutes` (phút từ 0:00): 0 … 255. */
export function hoseMinutesElapsed(minutes) {
  const am = Math.max(0, Math.min(minutes, 11 * 60 + 30) - 9 * 60); // 0–150
  const pm = Math.max(0, Math.min(minutes, 14 * 60 + 45) - 13 * 60); // 0–105
  return Math.min(150, am) + Math.min(105, pm);
}

// IA0 (05/12/2026): đồng hồ THEO SÀN. HOSE: ATO 9:00–9:15, liên tục tới 11:30 và 13:00–14:30, ATC 14:30–14:45 (255 phút).
// HNX: liên tục từ 9:00 (không ATO), ATC 14:30–14:45, PLO 14:45–15:00 (270 phút). UPCoM: liên tục 9:00–11:30, 13:00–15:00 (270 phút).
export const EXCHANGES = Object.freeze(["HOSE", "HNX", "UPCOM"]);
export const SESSION_MINUTES = Object.freeze({ HOSE: 255, HNX: 270, UPCOM: 270 });
const PM_END = { HOSE: 14 * 60 + 45, HNX: 15 * 60, UPCOM: 15 * 60 };

/** Chuẩn hoá tên sàn từ quote / bộ lọc; không rõ -> HOSE (hành vi cũ). */
export function exchangeOf(raw) {
  const s = String(raw ?? "").toUpperCase().replace(/[^A-Z]/g, "");
  if (s.startsWith("HNX") && !s.includes("UPCOM")) return "HNX";
  if (s.includes("UPCOM") || s === "UPC") return "UPCOM";
  return "HOSE";
}

/** Số phút giao dịch đã trôi qua của sàn tại giờ VN `minutes` (phút từ 0:00). */
export function minutesElapsedAt(exchange, minutes) {
  const ex = EXCHANGES.includes(exchange) ? exchange : "HOSE";
  const am = Math.max(0, Math.min(minutes, 11 * 60 + 30) - 9 * 60);
  const pm = Math.max(0, Math.min(minutes, PM_END[ex]) - 13 * 60);
  return Math.min(150, am) + Math.min(PM_END[ex] - 13 * 60, pm);
}

/** Pha giao dịch của sàn tại giờ VN `minutes` (ngày giao dịch): PRE_OPEN | ATO | LO | BREAK | ATC | PLO | CLOSED. */
export function exchangePhase(exchange, minutes) {
  const ex = EXCHANGES.includes(exchange) ? exchange : "HOSE";
  if (minutes >= 8 * 60 + 30 && minutes < 9 * 60) return "PRE_OPEN";
  if (minutes < 9 * 60) return "CLOSED";
  if (ex === "HOSE" && minutes < 9 * 60 + 15) return "ATO";
  if (minutes < 11 * 60 + 30) return "LO";
  if (minutes < 13 * 60) return "BREAK";
  if (ex === "UPCOM") return minutes < 15 * 60 ? "LO" : "CLOSED";
  if (minutes < 14 * 60 + 30) return "LO";
  if (minutes < 14 * 60 + 45) return "ATC";
  if (ex === "HNX" && minutes < 15 * 60) return "PLO";
  return "CLOSED";
}
export const LIVE_PHASES = Object.freeze(["ATO", "LO", "BREAK", "ATC", "PLO"]);

export const INTRADAY_STATE_VI = Object.freeze({
  BREAKOUT: "Phá vỡ đạt KL dự phóng",
  BREAKOUT_LOW_VOL: "Vượt pivot, KL dự phóng yếu",
  BREAKOUT_NO_VOL: "Vượt pivot, chưa có dữ liệu KL",
  EXTENDED: "Đã quá vùng mua (> pivot + 5%)",
  NEAR: "Gần pivot (≤ 3%)",
  BELOW: "Dưới pivot",
});

/**
 * Trạng thái phá vỡ trong phiên của một mã.
 * @param {{ pivot: number, vol50: number, price: number, totalVolume: number, minutesElapsed: number, volumeMissing?: boolean }} p
 *   volumeMissing: giá đã khớp nhưng nguồn trả KL = 0 (đo 23/10/2026: SSI REST với một số mã UPCoM như ABB, VGR) -> KHÔNG ngoại suy
 *   từ 0 (sẽ ra "KL yếu" giả); trạng thái vượt pivot thành BREAKOUT_NO_VOL, không đánh dấu tin cậy.
 */
export function intradayBreakout({ pivot, vol50, price, totalVolume, minutesElapsed, volumeMissing = false, sessionMinutes = HOSE_SESSION_MINUTES, ceiling = null, askEmpty = null }, cfg = SEPA.vcp) {
  if (!(pivot > 0) || !(price > 0)) return null;
  const minutes = Math.max(0, Math.min(sessionMinutes, minutesElapsed));
  const projected = !volumeMissing && minutes > 0 && Number.isFinite(totalVolume) ? projectIntradayVolume(totalVolume, minutes, sessionMinutes) : null;
  const projRatio = projected != null && vol50 > 0 ? projected / vol50 : null;
  const distPct = (price / pivot - 1) * 100;
  let state;
  if (price > pivot * (1 + cfg.maxChasePct)) state = "EXTENDED";
  else if (price > pivot) state = volumeMissing ? "BREAKOUT_NO_VOL" : projRatio != null && projRatio >= cfg.breakoutVolRatio ? "BREAKOUT" : "BREAKOUT_LOW_VOL";
  else if (price >= pivot * 0.97) state = "NEAR";
  else state = "BELOW";
  return {
    state, label: INTRADAY_STATE_VI[state], distPct, projectedVolume: projected, projRatio,
    volRatioReq: cfg.breakoutVolRatio, buyZoneTop: pivot * (1 + cfg.maxChasePct),
    reliable: !volumeMissing && minutes >= INTRADAY_MIN_RELIABLE, minutesElapsed: minutes, volumeMissing, sessionMinutes,
    // IA1: KL ĐÃ KHỚP thật ≥ ngưỡng (không cần ngoại suy) — đo 05/12/2026 (docs/intraday-alerts/01): khi báo, đúng 100% trong mẫu.
    volumeMet: !volumeMissing && vol50 > 0 && Number.isFinite(totalVolume) && totalVolume >= cfg.breakoutVolRatio * vol50,
    // IA0: chạm trần — chỉ gắn cờ, không đổi trạng thái (chạm trần tự nó chưa chứng minh không mua được). NO_ASK = trắng bên bán.
    ceilingFlag: ceiling > 0 && price >= ceiling ? (askEmpty === true ? "NO_ASK" : "AT_CEILING") : null,
  };
}
