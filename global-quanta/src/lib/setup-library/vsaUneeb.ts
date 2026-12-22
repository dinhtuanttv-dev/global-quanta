// vsa-uneeb-1 (T-206): 6 nến VSA theo ĐÚNG câu định nghĩa trong "Phương pháp Wyckoff VSA" (Muhammad Uneeb), trang ghi trong registry.ts.
// Khác src/lib/quant-core/vsa.ts (ngưỡng z-score tự đặt, bối cảnh EMA20): ở đây mỗi điều kiện là một câu sách; chỗ sách không nêu số
// thì dùng ngưỡng ghi rõ trong VSA_UNEEB_PARAMS và trong selfSetVi của registry. Hình pin bar dùng lại pinDirection của pa-book-2.
// Chỉ nến đã đóng; chỉ dùng dữ liệu tới nến đang xét (không nhìn trước). Hàm thuần.
import { computeCandleFeatures } from "../price-action/candleFeatures.ts";
import { pinDirection } from "../price-action/candlePatterns.ts";
import { DEFAULT_PA_PARAMS } from "../price-action/params.ts";
import type { Bar } from "../price-action/types.ts";

export const VSA_UNEEB_VERSION = "vsa-uneeb-1.0.0";

export const VSA_UNEEB_PARAMS = Object.freeze({
  /** Số phiên TRƯỚC nến để tính "trung bình" khối lượng và thân nến. */
  avgLookback: 20,
  /** "Thân nhỏ": thân ≤ tỉ lệ này của biên độ. */
  smallBodyRange: 0.3,
  /** Bấc của cao trào: 25–50% thân nến (câu sách tr. 27, 36). */
  climaxWickMin: 0.25,
  climaxWickMax: 0.5,
});

export type VsaUneebRule = "down-thrust" | "selling-climax" | "no-supply" | "upthrust" | "buying-climax" | "no-demand";

export interface VsaUneebHit {
  rule: VsaUneebRule;
  direction: "bullish" | "bearish";
  index: number;
  date: string;
  /** Khối lượng / trung bình 20 phiên trước. */
  volumeRatio: number | null;
  /** Mức tham khảo do mã đặt (sách không nêu): đáy nến cho chiều tăng, đỉnh nến cho chiều giảm. */
  invalidation: number;
  basisVi: string;
}

const DIRECTION: Readonly<Record<VsaUneebRule, "bullish" | "bearish">> = Object.freeze({
  "down-thrust": "bullish", "selling-climax": "bullish", "no-supply": "bullish",
  upthrust: "bearish", "buying-climax": "bearish", "no-demand": "bearish",
});

const round2 = (x: number) => Math.round(x * 100) / 100;

/**
 * Quét toàn chuỗi. Một nến có thể khớp nhiều luật (ví dụ vừa pin bar vừa cao trào); mỗi luật ra một dòng.
 * isClosed=false: bỏ nến cuối (chưa đóng).
 */
export function detectVsaUneeb(bars: readonly Bar[], { isClosed = true }: { isClosed?: boolean } = {}): VsaUneebHit[] {
  const P = VSA_UNEEB_PARAMS;
  const n = isClosed ? bars.length : bars.length - 1;
  if (n <= P.avgLookback) return [];
  const features = computeCandleFeatures(bars.slice(0, n), DEFAULT_PA_PARAMS.atrPeriod, true);
  const out: VsaUneebHit[] = [];
  for (let i = P.avgLookback; i < n; i++) {
    const b = bars[i], f = features[i], prev = bars[i - 1];
    if (!f || !(f.range > 0)) continue;
    let vSum = 0, bodySum = 0, vCount = 0;
    for (let j = i - P.avgLookback; j < i; j++) {
      bodySum += Math.abs(bars[j].close - bars[j].open);
      if (Number.isFinite(bars[j].volume)) { vSum += bars[j].volume; vCount++; }
    }
    const vAvg = vCount === P.avgLookback ? vSum / vCount : null;
    const bodyAvg = bodySum / P.avgLookback;
    const body = Math.abs(b.close - b.open);
    const up = b.close > b.open, down = b.close < b.open;
    const highVol = vAvg !== null && vAvg > 0 && b.volume > vAvg;
    // "Khối lượng thấp hơn 2 nến trước đó": thấp hơn CẢ hai nến.
    const lowVol2 = b.volume < bars[i - 1].volume && b.volume < bars[i - 2].volume;
    const smallBody = body <= P.smallBodyRange * f.range;
    const longBody = body > bodyAvg;
    const wickOk = (w: number) => body > 0 && w >= P.climaxWickMin * body && w <= P.climaxWickMax * body;
    const pin = pinDirection(f, DEFAULT_PA_PARAMS);
    const vr = vAvg && vAvg > 0 ? round2(b.volume / vAvg) : null;
    const push = (rule: VsaUneebRule, basisVi: string) => {
      const direction = DIRECTION[rule];
      out.push({ rule, direction, index: i, date: b.date, volumeRatio: vr, invalidation: direction === "bullish" ? b.low : b.high, basisVi });
    };
    const volTxt = vr !== null ? `KL ${vr}× TB20` : "KL";
    if (pin === "bullish" && highVol) push("down-thrust", `Pin bar tăng, ${volTxt}`);
    if (pin === "bearish" && highVol) push("upthrust", `Pin bar giảm, ${volTxt}`);
    if (down && longBody && wickOk(f.lowerWick) && highVol) push("selling-climax", `Nến giảm thân dài, bấc dưới ${Math.round((f.lowerWick / body) * 100)}% thân, ${volTxt}`);
    if (up && longBody && b.close > prev.high && wickOk(f.upperWick) && highVol) push("buying-climax", `Nến tăng thân dài đóng trên đỉnh trước, bấc trên ${Math.round((f.upperWick / body) * 100)}% thân, ${volTxt}`);
    if (down && smallBody && f.lowerWick > f.upperWick && lowVol2) push("no-supply", "Nến giảm thân nhỏ, đuôi dưới dài hơn, KL thấp hơn 2 nến trước");
    if (up && smallBody && f.upperWick > f.lowerWick && lowVol2) push("no-demand", "Nến tăng thân nhỏ, đuôi trên dài hơn, KL thấp hơn 2 nến trước");
  }
  return out;
}
