// Giá trực tiếp cho chart tab Kỹ thuật (05/12/2026): nến HÔM NAY dựng từ luồng giá SSI (/api/market/stream), gộp vào nến đang vẽ.
// Trước đây chuỗi nến Ngày chỉ tải MỘT lần (nến hôm nay đứng yên ở giá lúc mở tab). Hàm thuần — không gọi mạng.
import type { OhlcvBar } from "./types";
import { aggregateToMonthly, aggregateToWeekly, isIntradayTf, type Timeframe } from "./TimeframeController";

export interface LiveQuoteLike { price: number | null; open: number | null; high: number | null; low: number | null; totalVolume: number | null; time?: string | null }
export interface LiveIndexLike { value: number }

/** Ngày giờ VN (UTC+7, không giờ mùa hè). */
export const vnDay = (now = Date.now()) => new Date(now + 7 * 3600_000).toISOString().slice(0, 10);
export const vnMinuteOfDay = (now = Date.now()) => { const d = new Date(now + 7 * 3600_000); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
/** Trong giờ có thể có khớp lệnh (thứ Hai–Sáu, 08:45–15:10) — dùng để tải lại chuỗi nến; không thay lịch nghỉ lễ. */
export function inTradingWindow(now = Date.now()): boolean {
  const dow = new Date(now + 7 * 3600_000).getUTCDay();
  const m = vnMinuteOfDay(now);
  return dow >= 1 && dow <= 5 && m >= 8 * 60 + 45 && m <= 15 * 60 + 10;
}

/**
 * Nến ngày hôm nay từ bản tin giá cổ phiếu. null nếu chưa có giá khớp, hoặc bản tin thuộc ngày khác
 * (`time` có ngày ≠ hôm nay: cuối tuần / trước giờ mở cửa SSI vẫn gửi giá phiên trước).
 */
export function liveBarFromQuote(q: LiveQuoteLike | null, today: string): OhlcvBar | null {
  if (!q || !(Number(q.price) > 0)) return null;
  if (q.time && /^\d{4}-\d{2}-\d{2}/.test(q.time) && q.time.slice(0, 10) !== today) return null;
  const close = Number(q.price);
  const open = Number(q.open) > 0 ? Number(q.open) : close;
  const high = Math.max(Number(q.high) || close, open, close);
  const low = Math.min(Number(q.low) > 0 ? Number(q.low) : close, open, close);
  return { date: today, open, high, low, close, volume: Math.max(0, Number(q.totalVolume) || 0) };
}

/**
 * Nến ngày hôm nay của CHỈ SỐ: luồng chỉ có điểm hiện tại, không có mở / cao / thấp.
 * Mở cửa = nến hôm nay đã có trong chuỗi (nếu có), nếu không = điểm đầu tiên quan sát được; cao / thấp = cực trị đã quan sát (gần đúng).
 */
export function liveIndexBar(snap: LiveIndexLike | null, today: string, prev: OhlcvBar | null, existing: OhlcvBar | null): OhlcvBar | null {
  if (!snap || !(snap.value > 0)) return null;
  const v = snap.value;
  const base = prev && prev.date === today ? prev : existing && existing.date === today ? existing : null;
  if (!base) return { date: today, open: v, high: v, low: v, close: v, volume: 0 };
  return { date: today, open: base.open, high: Math.max(base.high, v), low: Math.min(base.low, v), close: v, volume: base.volume };
}

/** Thay / nối nến hôm nay vào chuỗi nến ngày (tăng dần). Nến trực tiếp cũ hơn nến cuối -> giữ nguyên. */
export function mergeLiveDaily(daily: OhlcvBar[], live: OhlcvBar | null): OhlcvBar[] {
  if (!live) return daily;
  const last = daily[daily.length - 1];
  if (last && last.date > live.date) return daily;
  return last?.date === live.date ? [...daily.slice(0, -1), live] : [...daily, live];
}

/**
 * Nến đang vẽ của khung `tf` sau khi áp giá trực tiếp.
 * - D: thay / nối nến hôm nay. W / M: gộp lại từ nến ngày đã áp giá trực tiếp.
 * - Khung phút: chỉ cập nhật giá đóng / cao / thấp của nến cuối nếu nến đó thuộc hôm nay (KL giữ theo lần tải nến phút gần nhất).
 */
export function applyLiveToFrame(tf: Timeframe, current: OhlcvBar[], daily: OhlcvBar[], live: OhlcvBar | null): OhlcvBar[] {
  if (!live || !current.length) return current;
  if (isIntradayTf(tf)) {
    const last = current[current.length - 1];
    if (last.date.slice(0, 10) !== live.date) return current;
    const close = live.close;
    return [...current.slice(0, -1), { ...last, close, high: Math.max(last.high, close), low: Math.min(last.low, close) }];
  }
  if (tf === "D") return mergeLiveDaily(current, live);
  const merged = mergeLiveDaily(daily, live);
  return tf === "W" ? aggregateToWeekly(merged) : aggregateToMonthly(merged);
}
