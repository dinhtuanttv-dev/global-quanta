// T-149 (Chart Pro C5b, cờ taChartExtras): đếm ngược tới lúc nến cuối đóng — như TradingView (dưới nhãn giá cuối trên trục giá).
// Giờ sàn Việt Nam (UTC+7): phiên sáng 9:00–11:30, phiên chiều 13:00–15:00 (HOSE khớp ATC 14:30–14:45, HNX / UPCoM tới 15:00 —
// lấy 15:00 = lúc dữ liệu phiên chốt hẳn). Nến trong ngày chia theo đồng hồ (9:00, 9:15…), nến cuối mỗi phiên cắt ở 11:30 / 15:00.
// D đóng 15:00 hôm nay; W đóng 15:00 thứ Sáu; M đóng 15:00 ngày làm việc cuối tháng (chưa tính lịch nghỉ lễ — sai số vài ngày dịp Tết).
// Ngoài giờ giao dịch (nến trong ngày) hoặc nến đã đóng -> null (không hiện).
import type { Timeframe } from "../TimeframeController";

const VN = 7 * 3600_000;
const CLOSE_MIN = 15 * 60;
const SESSIONS: [number, number][] = [[9 * 60, 11 * 60 + 30], [13 * 60, CLOSE_MIN]];
const TF_MIN: Partial<Record<Timeframe, number>> = { "1m": 1, "5m": 5, "15m": 15, "1H": 60, "4H": 240 };

/** Số ms tới khi nến hiện tại của khung `tf` đóng, tính tại `now` (ms epoch). null = không có nến đang chạy. */
export function msToBarClose(tf: Timeframe, now: number): number | null {
  const vn = new Date(now + VN);                       // đọc bằng getUTC* = giờ Việt Nam
  const dow = vn.getUTCDay(), min = vn.getUTCHours() * 60 + vn.getUTCMinutes() + vn.getUTCSeconds() / 60 + vn.getUTCMilliseconds() / 60_000;
  const dayStart = now - (min * 60_000);               // 00:00 giờ VN hôm nay (ms epoch)
  const weekday = dow >= 1 && dow <= 5;
  const at = (daysAhead: number, m: number) => dayStart + daysAhead * 86_400_000 + m * 60_000 - now;
  const step = TF_MIN[tf];
  if (step) {
    if (!weekday) return null;
    const s = SESSIONS.find(([a, b]) => min >= a && min < b);
    if (!s) return null;
    const next = Math.min(s[1], (Math.floor(min / step) + 1) * step);
    return at(0, next);
  }
  if (tf === "D") return weekday && min < CLOSE_MIN ? at(0, CLOSE_MIN) : null;
  if (tf === "W") {
    if (!weekday) return null;
    const toFri = 5 - dow;
    return toFri === 0 && min >= CLOSE_MIN ? null : at(toFri, CLOSE_MIN);
  }
  if (tf === "M") {
    const y = vn.getUTCFullYear(), mo = vn.getUTCMonth(), d = vn.getUTCDate();
    let lastD = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
    while ([0, 6].includes(new Date(Date.UTC(y, mo, lastD)).getUTCDay())) lastD--;
    if (d > lastD || (d === lastD && min >= CLOSE_MIN)) return null;
    return at(lastD - d, CLOSE_MIN);
  }
  return null;
}

/** 75s -> "01:15"; 3h -> "03:00:00"; 2 ngày 3 giờ -> "2n 03:00". */
export function fmtCountdown(ms: number): string {
  // T-151: làm tròn lên — còn 999 ms vẫn hiện 00:01 (không báo 00:00 khi nến chưa đóng).
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  if (d > 0) return `${d}n ${p(h)}:${p(m)}`;
  return h > 0 ? `${p(h)}:${p(m)}:${p(x)}` : `${p(m)}:${p(x)}`;
}
