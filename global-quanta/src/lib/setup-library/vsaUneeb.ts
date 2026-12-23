// vsa-uneeb-1 (T-206; 1.1.0 đợt 2: thêm 4 nến nỗ lực / kết quả, 2 nến giả lực đẩy, 2 mẫu kiểm tra lại khối lượng thấp): nến VSA theo ĐÚNG câu định nghĩa trong "Phương pháp Wyckoff VSA" (Muhammad Uneeb), trang ghi trong registry.ts.
// Khác src/lib/quant-core/vsa.ts (ngưỡng z-score tự đặt, bối cảnh EMA20): ở đây mỗi điều kiện là một câu sách; chỗ sách không nêu số
// thì dùng ngưỡng ghi rõ trong VSA_UNEEB_PARAMS và trong selfSetVi của registry. Hình pin bar dùng lại pinDirection của pa-book-2.
// Chỉ nến đã đóng; chỉ dùng dữ liệu tới nến đang xét (không nhìn trước). Hàm thuần.
import { computeCandleFeatures } from "../price-action/candleFeatures.ts";
import { pinDirection } from "../price-action/candlePatterns.ts";
import { DEFAULT_PA_PARAMS } from "../price-action/params.ts";
import type { Bar } from "../price-action/types.ts";

export const VSA_UNEEB_VERSION = "vsa-uneeb-1.1.0";

export const VSA_UNEEB_PARAMS = Object.freeze({
  /** Số phiên TRƯỚC nến để tính "trung bình" khối lượng và thân nến. */
  avgLookback: 20,
  /** "Thân nhỏ": thân ≤ tỉ lệ này của biên độ. */
  smallBodyRange: 0.3,
  /** Bấc của cao trào: 25–50% thân nến (câu sách tr. 27, 36). */
  climaxWickMin: 0.25,
  climaxWickMax: 0.5,
  /** Kiểm tra lại Điểm Mạnh / Điểm Yếu: tối đa bao nhiêu phiên sau nến gốc. */
  retestMaxBars: 20,
});

export type VsaUneebRule = "down-thrust" | "selling-climax" | "no-supply" | "upthrust" | "buying-climax" | "no-demand"
  | "effort-less-result-down" | "effort-more-result-down" | "effort-less-result-up" | "effort-more-result-up"
  | "pseudo-down-thrust" | "pseudo-upthrust" | "sos-retest" | "sow-retest";

export interface VsaUneebHit {
  rule: VsaUneebRule;
  direction: "bullish" | "bearish";
  index: number;
  date: string;
  /** Khối lượng / trung bình 20 phiên trước (kiểm tra lại: khối lượng / khối lượng nến gốc). */
  volumeRatio: number | null;
  /** Mức tham khảo do mã đặt (sách không nêu): đáy nến cho chiều tăng, đỉnh nến cho chiều giảm. */
  invalidation: number;
  basisVi: string;
}

const DIRECTION: Readonly<Record<VsaUneebRule, "bullish" | "bearish">> = Object.freeze({
  "down-thrust": "bullish", "selling-climax": "bullish", "no-supply": "bullish",
  upthrust: "bearish", "buying-climax": "bearish", "no-demand": "bearish",
  "effort-less-result-down": "bullish", "effort-more-result-down": "bullish", "effort-less-result-up": "bearish", "effort-more-result-up": "bearish",
  "pseudo-down-thrust": "bullish", "pseudo-upthrust": "bearish", "sos-retest": "bullish", "sow-retest": "bearish",
});

/** Nến Điểm Mạnh / Điểm Yếu "gốc" (nhóm 1–4 trong phân loại của sách, tr. 26–30 và 35–39) và nến được tính là lần kiểm tra lại (tr. 60, 62). */
const SOS_ORIGIN: ReadonlySet<VsaUneebRule> = new Set(["down-thrust", "selling-climax", "effort-less-result-down", "effort-more-result-down"]);
const SOW_ORIGIN: ReadonlySet<VsaUneebRule> = new Set(["upthrust", "buying-climax", "effort-less-result-up", "effort-more-result-up"]);
const SOS_RETEST: ReadonlySet<VsaUneebRule> = new Set([...SOS_ORIGIN, "no-supply", "pseudo-down-thrust"]);
const SOW_RETEST: ReadonlySet<VsaUneebRule> = new Set([...SOW_ORIGIN, "no-demand", "pseudo-upthrust"]);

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
    // Nỗ lực / kết quả (tr. 29, 30, 38, 39): so thân và khối lượng với ĐÚNG nến trước.
    const prevBody = Math.abs(prev.close - prev.open);
    if (down && longBody && body > prevBody && b.volume < prev.volume) push("effort-less-result-down", "Nến giảm thân dài hơn nến trước, KL thấp hơn nến trước");
    if (down && body < prevBody && b.volume > prev.volume) push("effort-more-result-down", "Nến giảm thân nhỏ hơn nến trước, KL cao hơn nến trước");
    if (up && longBody && body > prevBody && b.volume < prev.volume) push("effort-less-result-up", "Nến tăng thân dài hơn nến trước, KL thấp hơn nến trước");
    if (up && body < prevBody && b.volume > prev.volume) push("effort-more-result-up", "Nến tăng thân nhỏ hơn nến trước, KL cao hơn nến trước");
    // Giả lực đẩy (tr. 31, 41): hình pin bar như lực đẩy nhưng KL thấp hơn 2 nến trước.
    if (pin === "bullish" && lowVol2) push("pseudo-down-thrust", "Pin bar tăng, KL thấp hơn 2 nến trước");
    if (pin === "bearish" && lowVol2) push("pseudo-upthrust", "Pin bar giảm, KL thấp hơn 2 nến trước");
  }
  return [...out, ...retests(bars, out)].sort((a, b) => a.index - b.index || a.rule.localeCompare(b.rule));
}

/**
 * Kiểm tra lại khối lượng thấp (tr. 60, 62, 71–72): sau nến Điểm Mạnh gốc (SOS1), giá đi lên (có phiên đóng cửa trên đỉnh SOS1), rồi một nến
 * Điểm Mạnh hoặc No Supply mới (SOS2) có khối lượng THẤP HƠN SOS1 trong retestMaxBars phiên. Sách chấp nhận SOS2 ở cùng hoặc không gần mức giá
 * SOS1 (tr. 72), nên không đòi khoảng cách giá. SOS2 khối lượng cao hơn là lần kiểm tra thất bại (tr. 62): không ra dòng. Điểm Yếu đối xứng.
 * Mỗi nến SOS2 ra tối đa một dòng, gắn với SOS1 gần nhất hợp lệ.
 */
function retests(bars: readonly Bar[], hits: readonly VsaUneebHit[]): VsaUneebHit[] {
  const out: VsaUneebHit[] = [];
  const byIndex = new Map<number, VsaUneebHit[]>();
  for (const h of hits) { const l = byIndex.get(h.index) ?? []; l.push(h); byIndex.set(h.index, l); }
  const sides = [
    { rule: "sos-retest" as const, origin: SOS_ORIGIN, retest: SOS_RETEST, moved: (j: number, o: Bar) => bars[j].close > o.high, label: "Điểm Mạnh" },
    { rule: "sow-retest" as const, origin: SOW_ORIGIN, retest: SOW_RETEST, moved: (j: number, o: Bar) => bars[j].close < o.low, label: "Điểm Yếu" },
  ];
  for (const side of sides) {
    for (const [i, list] of byIndex) {
      if (!list.some((h) => side.retest.has(h.rule))) continue;
      const b = bars[i];
      for (let k = i - 1; k >= Math.max(0, i - VSA_UNEEB_PARAMS.retestMaxBars); k--) {
        if (!(byIndex.get(k) ?? []).some((h) => side.origin.has(h.rule))) continue;
        const o = bars[k];
        let moved = false;
        for (let j = k + 1; j < i; j++) if (side.moved(j, o)) { moved = true; break; }
        if (!moved || !(b.volume < o.volume)) continue;
        const direction = DIRECTION[side.rule];
        out.push({ rule: side.rule, direction, index: i, date: b.date, volumeRatio: o.volume > 0 ? round2(b.volume / o.volume) : null,
          invalidation: direction === "bullish" ? Math.min(b.low, o.low) : Math.max(b.high, o.high),
          basisVi: `${side.label} KL thấp kiểm tra lại ${side.label} ngày ${o.date} (KL bằng ${o.volume > 0 ? round2(b.volume / o.volume) : "—"}× nến gốc)` });
        break;
      }
    }
  }
  return out;
}
