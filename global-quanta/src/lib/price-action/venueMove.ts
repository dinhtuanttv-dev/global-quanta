// T-251 (26/12/2026): mã chuyển sàn HNX -> HOSE ngày 28/12/2026 (~299 mã, biên độ ±10% -> ±7%, bước giá 100 đ -> 10/50/100 đ).
// Danh sách mã chỉ cho sàn HIỆN TẠI, nên từ ngày hiệu lực nến cũ của các mã này bị xét theo biên độ HOSE: phiên cũ tăng ~8% đóng cửa ở
// giá cao nhất bị đọc nhầm là khoá trần. Ở đây suy sàn cũ từ giá trần / sàn / tham chiếu CÔNG BỐ của phiên cuối trên HNX
// (Gateway /price-limits?date=…), không đoán từ biến động giá. Chỉ dùng cho nến trước ngày hiệu lực.
import { venueLimitPct, venueTickSize, type Venue } from "./market.ts";

export interface VenueMove { from: Venue; /** Phiên đầu tiên trên sàn mới (YYYY-MM-DD). */ effective: string }

/** Cùng lịch với backend/src/market/exchangeOf.js (EXCHANGE_TRANSITIONS). */
export const HNX_TO_HOSE: VenueMove = Object.freeze({ from: "HNX", effective: "2026-12-28" });
/** Phiên cuối giao dịch trên HNX, và phiên trước đó cho mã không có dòng đọc được ở phiên cuối (VD ngày GDKHQ có biên độ riêng). */
export const LAST_HNX_SESSIONS = ["2026-12-23", "2026-12-22"] as const;

export interface PriceLimitRow { symbol: string; refPrice: number; ceiling: number; floor: number }

/** Giá trần / sàn theo quy chế từ giá tham chiếu: trần làm tròn xuống, sàn làm tròn lên bước giá; trùng tham chiếu thì cách một bước giá. */
function band(venue: Venue, ref: number): { ceiling: number; floor: number } {
  const pct = Math.round(venueLimitPct(venue) * 100);
  const hi = (ref * (100 + pct)) / 100, lo = (ref * (100 - pct)) / 100;
  const ceiling = Math.floor(hi / venueTickSize(venue, hi) + 1e-9) * venueTickSize(venue, hi);
  const floor = Math.ceil(lo / venueTickSize(venue, lo) - 1e-9) * venueTickSize(venue, lo);
  return { ceiling: ceiling > ref ? ceiling : ref + venueTickSize(venue, ref), floor: floor < ref ? floor : ref - venueTickSize(venue, ref) };
}

/** Sàn khớp ĐÚNG cả giá trần và giá sàn đã công bố; không khớp sàn nào -> null (không đoán).
 *  Giá dưới ~2.000 đ, HNX và UPCoM cho cùng trần / sàn (bước giá 100 đ lấn át biên độ): đọc là HNX, vì nơi dùng (moveOf) chỉ hỏi mã đang ở HOSE có phải từ HNX sang không và đợt chuyển này không có UPCoM. */
export function venueOfLimits({ refPrice, ceiling, floor }: PriceLimitRow): Venue | null {
  if (![refPrice, ceiling, floor].every((x) => Number.isFinite(x) && x > 0)) return null;
  const hit = (["HOSE", "HNX", "UPCOM"] as const).filter((v) => { const b = band(v, refPrice); return b.ceiling === ceiling && b.floor === floor; });
  return hit.includes("HOSE") && hit.length > 1 ? null : hit[0] ?? null;
}

/** Mã -> sàn đọc được từ các phiên (phiên đứng trước trong mảng được ưu tiên). */
export function venuesFromLimits(sessions: readonly (readonly PriceLimitRow[])[]): Map<string, Venue> {
  const out = new Map<string, Venue>();
  for (const rows of sessions) for (const r of rows) {
    const symbol = String(r?.symbol ?? "").toUpperCase();
    if (!symbol || out.has(symbol)) continue;
    const v = venueOfLimits(r);
    if (v) out.set(symbol, v);
  }
  return out;
}

/** Mã đang ở HOSE mà phiên cuối trước ngày hiệu lực còn theo biên độ HNX -> đã chuyển sàn. Mọi trường hợp khác (HOSE từ trước, UPCoM, còn HNX, chưa có số liệu) -> null. */
export const moveOf = (ticker: string, current: Venue | null, before: ReadonlyMap<string, Venue> | null | undefined): VenueMove | null =>
  current === "HOSE" && before?.get(ticker.toUpperCase()) === HNX_TO_HOSE.from ? HNX_TO_HOSE : null;

const NONE: readonly { from: string; exchange: string }[] = Object.freeze([]);
/** Các giai đoạn sàn (cũ -> mới) theo dạng bảng Cấu trúc MTF đọc; không chuyển sàn -> mảng rỗng. */
const PERIODS = Object.freeze([{ from: "0000-01-01", exchange: HNX_TO_HOSE.from as string }, { from: HNX_TO_HOSE.effective, exchange: "HOSE" }]);
export const exchangePeriods = (moved: VenueMove | null): readonly { from: string; exchange: string }[] => (moved ? PERIODS : NONE);
