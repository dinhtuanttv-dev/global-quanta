// candle-tudela-1 (T-207, đợt 2): mẫu nến Nhật theo câu định nghĩa trong "The Secret Code of Japanese Candlesticks" (Felipe Tudela, 2008),
// tệp "nến nhật.pdf" trong Drive của người dùng. Trang ghi trong registry.ts (số trang PDF, kèm số trang in). Chỗ sách không nêu số thì dùng
// ngưỡng trong CANDLE_TUDELA_PARAMS và ghi ở selfSetVi. Chỉ nến đã đóng, không nhìn trước. Hàm thuần.
import type { Bar } from "../price-action/types.ts";

export const CANDLE_TUDELA_VERSION = "candle-tudela-1.0.0";

export const CANDLE_TUDELA_PARAMS = Object.freeze({
  /** Số phiên TRƯỚC nến để tính thân trung bình ("long day"). */
  avgLookback: 20,
  /** "Small body": thân ≤ tỉ lệ này của biên độ. */
  smallBodyRange: 0.3,
});

export type CandleTudelaRule = "dark-cloud" | "kicker" | "star";

export interface CandleTudelaHit {
  rule: CandleTudelaRule;
  direction: "bullish" | "bearish";
  /** Phiên cuối của mẫu (phiên xác nhận). */
  index: number;
  date: string;
  /** Mức tham khảo do mã đặt (sách không nêu): đáy / đỉnh thấp nhất / cao nhất của cả mẫu. */
  invalidation: number;
  basisVi: string;
}

const top = (b: Bar) => Math.max(b.open, b.close);
const bot = (b: Bar) => Math.min(b.open, b.close);
const white = (b: Bar) => b.close > b.open;
const black = (b: Bar) => b.close < b.open;
/** Tr. 41: Marubozu "has one or both body extremes without a shadow". */
const marubozu = (b: Bar) => top(b) === b.high || bot(b) === b.low;

export function detectCandleTudela(bars: readonly Bar[], { isClosed = true }: { isClosed?: boolean } = {}): CandleTudelaHit[] {
  const P = CANDLE_TUDELA_PARAMS;
  const n = isClosed ? bars.length : bars.length - 1;
  const out: CandleTudelaHit[] = [];
  for (let i = P.avgLookback + 2; i < n; i++) {
    const b = bars[i], p = bars[i - 1], q = bars[i - 2];
    let bodySum = 0;
    for (let j = i - 2 - P.avgLookback; j < i - 2; j++) bodySum += Math.abs(bars[j].close - bars[j].open);
    const avgBody = bodySum / P.avgLookback;
    const push = (rule: CandleTudelaRule, direction: "bullish" | "bearish", span: Bar[], basisVi: string) => out.push({
      rule, direction, index: i, date: b.date, basisVi,
      invalidation: direction === "bullish" ? Math.min(...span.map((x) => x.low)) : Math.max(...span.map((x) => x.high)),
    });

    // Mây đen che (tr. 43 PDF): nến trắng rồi nến đen đóng dưới điểm giữa biên độ nến trước.
    if (white(p) && black(b) && b.close < (p.high + p.low) / 2) push("dark-cloud", "bearish", [p, b], "Nến đen đóng dưới giữa biên độ nến trắng trước");

    // Kicker (tr. 45 PDF): hai Marubozu ngược màu, có khoảng trống giữa hai nến.
    if (black(p) && white(b) && marubozu(p) && marubozu(b) && b.low > p.high) push("kicker", "bullish", [p, b], "Marubozu đen rồi Marubozu trắng nhảy giá lên");
    if (white(p) && black(b) && marubozu(p) && marubozu(b) && b.high < p.low) push("kicker", "bearish", [p, b], "Marubozu trắng rồi Marubozu đen nhảy giá xuống");

    // Sao mai / sao hôm (tr. 43 PDF, sao tr. 42): nến dài, nến thân nhỏ có khoảng trống thân với HAI nến bên cạnh, nến ngược chiều.
    const qBody = Math.abs(q.close - q.open), pRange = p.high - p.low, pBody = Math.abs(p.close - p.open);
    const smallStar = pRange > 0 && pBody <= P.smallBodyRange * pRange;
    const longDay = qBody > avgBody;
    if (longDay && smallStar && black(q) && white(b) && top(p) < bot(q) && top(p) < bot(b)) push("star", "bullish", [q, p, b], "Sao mai: nến đen dài, sao thân nhỏ cách thân hai bên, nến trắng");
    if (longDay && smallStar && white(q) && black(b) && bot(p) > top(q) && bot(p) > top(b)) push("star", "bearish", [q, p, b], "Sao hôm: nến trắng dài, sao thân nhỏ cách thân hai bên, nến đen");
  }
  return out;
}
