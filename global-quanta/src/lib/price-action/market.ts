// PA1 (16/12/2026, docs/price-action-dock): bối cảnh thị trường Việt Nam cho engine Price Action, MỘT nguồn.
// Trước đây chép tay ở hai nơi: Hồ sơ 360° (PriceActionConfirmation.tsx) và Phòng họp AI (evidenceBrain/priceObservation.ts).
// Chỉ gom lại, không đổi quy tắc: bước giá HOSE 10/50/100 đ (mốc 10.000 / 50.000), HNX/UPCoM 100 đ; biên độ 7% / 10% / 15%;
// nến ngày coi là đã đóng từ 15:15 giờ Việt Nam (sau ATC + thoả thuận).
import { analyzePriceAction } from "./index.ts";
import type { Bar, PriceActionResult } from "./types.ts";
import type { PAParamsOverrides } from "./params.ts";
import type { LimitPct } from "./math.ts";
import type { VenueMove } from "./venueMove.ts";

export type Venue = "HOSE" | "HNX" | "UPCOM";

/** Mã chỉ số: Price Action xác nhận mua cổ phiếu không áp dụng. */
export const INDEX_TICKERS: ReadonlySet<string> = new Set(["VNINDEX", "VN30", "HNXINDEX", "HNX30", "UPCOMINDEX", "VN100"]);
export const isIndexTicker = (ticker: string) => INDEX_TICKERS.has(ticker.toUpperCase());

/** Nguồn chuỗi giá ghi vào context của engine (giữ nguyên chuỗi cũ để vân tay kết quả không đổi). */
export const PA_SERIES_SOURCE = "Market Gateway /api/market/ta-series";

export function normalizeVenue(exchange: string | null | undefined): Venue | null {
  const value = (exchange ?? "").trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (value === "HOSE" || value === "HSX") return "HOSE";
  if (value === "HNX") return "HNX";
  if (value === "UPCOM" || value === "UPCO") return "UPCOM";
  return null;
}

export const venueTickSize = (venue: Venue, price: number) => (venue === "HOSE" ? (price < 10_000 ? 10 : price < 50_000 ? 50 : 100) : 100);
export const venueLimitPct = (venue: Venue) => (venue === "HOSE" ? 0.07 : venue === "HNX" ? 0.1 : 0.15);
/** Sàn của mã TẠI một phiên: mã đã chuyển sàn thì nến trước ngày hiệu lực theo sàn cũ (T-251). */
export const venueOn = (venue: Venue, moved: VenueMove | null | undefined, date: string): Venue => (moved && date.slice(0, 10) < moved.effective ? moved.from : venue);
/** Biên độ cho nến NGÀY; nến tuần gộp nhiều phiên nên không xét khoá biên. Mã đổi sàn giữa chuỗi -> hàm theo ngày. */
export const limitFor = (timeframe: string, venue: Venue | null, moved?: VenueMove | null): LimitPct =>
  timeframe !== "D" || !venue ? null : moved ? (date) => venueLimitPct(venueOn(venue, moved, date)) : venueLimitPct(venue);
/** Nhãn bước giá cho giao diện. */
export const venueTickLabel = (venue: Venue) => (venue === "HOSE" ? "10/50/100 đ" : "100 đ");

const marketClock = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** Nến ngày `date` (YYYY-MM-DD) đã đóng tại thời điểm `at`: ngày trước hôm nay, hoặc hôm nay từ 15:15 giờ Việt Nam. */
export function isDailyBarClosed(date: string, at: Date | string = new Date()): boolean {
  const observation = typeof at === "string" ? new Date(at) : at;
  if (!Number.isFinite(observation.getTime())) return false;
  const parts = Object.fromEntries(marketClock.formatToParts(observation).map(({ type, value }) => [type, value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && (date < today || (date === today && Number(parts.hour) * 60 + Number(parts.minute) >= 915));
}

export interface MarketPriceActionInput {
  bars: readonly Bar[];
  ticker: string;
  timeframe?: string;
  priceBasis: string | null;
  venue: Venue | null;
  /** Mã vừa chuyển sàn: nến trước ngày hiệu lực dùng biên độ + bước giá của sàn cũ. */
  moved?: VenueMove | null;
  closed: boolean;
  overrides?: PAParamsOverrides;
}

/** Chạy engine với bối cảnh thị trường VN (sàn → bước giá + biên độ). null khi không có nến hoặc là mã chỉ số. */
export function analyzeMarketPriceAction({ bars, ticker, timeframe = "D", priceBasis, venue, moved, closed, overrides }: MarketPriceActionInput): PriceActionResult | null {
  const last = bars[bars.length - 1];
  if (!last || isIndexTicker(ticker)) return null;
  return analyzePriceAction(bars, {
    symbol: ticker.toUpperCase(), timeframe, priceBasis: priceBasis ?? "unknown",
    source: PA_SERIES_SOURCE, asOf: last.date,
    isIndex: false, limitPct: venue ? venueLimitPct(venue) : null, isClosed: closed,
    ...(venue ? { tickSize: (price: number, date?: string) => venueTickSize(date ? venueOn(venue, moved, date) : venue, price) } : {}),
    ...(venue && moved ? { limitAt: (date: string) => venueLimitPct(venueOn(venue, moved, date)) } : {}),
  }, overrides);
}

/** Nến tuần (ngày đại diện = thứ Hai, như aggregateToWeekly của chart) đã đóng khi phiên thứ Sáu của tuần đó đã đóng. */
export function isWeeklyBarClosed(monday: string, at: Date | string = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(monday)) return false;
  const d = new Date(`${monday}T00:00:00Z`);
  if (!Number.isFinite(d.getTime())) return false;
  d.setUTCDate(d.getUTCDate() + 4);
  return isDailyBarClosed(d.toISOString().slice(0, 10), at);
}

/** Nến cuối (theo khung) đã đóng chưa. Khung khác D / W: coi như chưa đóng. */
export function isBarClosed(timeframe: string, date: string, at: Date | string = new Date()): boolean {
  if (timeframe === "W") return isWeeklyBarClosed(date, at);
  if (timeframe === "D") return isDailyBarClosed(date, at);
  return false;
}

/**
 * Số phiên tính từ phiên kích hoạt tới phiên ĐANG XEM (F1, PA2). Khi nến cuối chưa đóng, engine bỏ nến đó nên phiên cuối của engine
 * (trend.asOfIndex) là phiên TRƯỚC — setup kích hoạt ở phiên đó là "1 phiên trước", không phải "hôm nay".
 */
export function sessionsSinceTrigger(stateIndex: number, asOfIndex: number, closed: boolean): number {
  return asOfIndex - stateIndex + (closed ? 0 : 1);
}
