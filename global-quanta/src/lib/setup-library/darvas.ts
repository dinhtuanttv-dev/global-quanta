// darvas-1 (T-207, đợt 2): hộp Darvas theo tài liệu "Lý thuyết hộp Darvas" (tệp trong Drive của người dùng; tài liệu tổng hợp, người soạn tự dịch).
// Hộp: đỉnh mới → đường ngang tại đỉnh, rồi đáy tiếp theo → đường ngang tại đáy (tr. 6). Mua khi giá vượt đỉnh hộp kèm khối lượng tăng vọt (tr. 13);
// bán khi phá xuống dưới hộp hiện tại (tr. 16). Tài liệu không nói bao nhiêu phiên thì đỉnh / đáy "xác lập", cũng không nói "mức mới" so với bao lâu:
// các số đó nằm trong DARVAS_PARAMS và ghi ở selfSetVi. Chỉ nến đã đóng, không nhìn trước. Hàm thuần.
import { DEFAULT_PA_PARAMS } from "../price-action/params.ts";
import type { Bar } from "../price-action/types.ts";

export const DARVAS_VERSION = "darvas-1.0.0";

export const DARVAS_PARAMS = Object.freeze({
  /** "Đỉnh mới": đỉnh cao nhất của N phiên trước. */
  newHighLookback: 60,
  /** Đỉnh / đáy xác lập khi N phiên sau đó không vượt (cách đọc phổ biến của Darvas, tài liệu không nêu số). */
  confirmBars: 3,
  /** "Khối lượng tăng vọt": ≥ bội số này của trung bình 20 phiên trước (dùng chung tham số breakoutRvol của pa-book-2). */
  breakoutRvol: DEFAULT_PA_PARAMS.volume.breakoutRvol,
  avgLookback: 20,
});

export type DarvasRule = "breakout" | "breakdown";

export interface DarvasHit {
  rule: DarvasRule;
  direction: "bullish" | "bearish";
  index: number;
  date: string;
  boxTop: number;
  boxBottom: number;
  /** Phá đỉnh: cắt lỗ "ngay dưới giá mua" (tr. 13) → đỉnh hộp; phá đáy: đáy hộp. */
  invalidation: number;
  volumeRatio: number | null;
  basisVi: string;
}

type State =
  | { s: "seek" }
  | { s: "top"; top: number; topIdx: number }
  | { s: "bottom"; top: number; bottom: number; botIdx: number }
  | { s: "box"; top: number; bottom: number };

export function detectDarvas(bars: readonly Bar[], { isClosed = true }: { isClosed?: boolean } = {}): DarvasHit[] {
  const P = DARVAS_PARAMS;
  const n = isClosed ? bars.length : bars.length - 1;
  const out: DarvasHit[] = [];
  let st: State = { s: "seek" };
  const round2 = (x: number) => Math.round(x * 100) / 100;
  for (let i = Math.max(P.newHighLookback, P.avgLookback); i < n; i++) {
    const b = bars[i];
    switch (st.s) {
      case "seek": {
        let hh = -Infinity;
        for (let j = i - P.newHighLookback; j < i; j++) hh = Math.max(hh, bars[j].high);
        if (b.high > hh) st = { s: "top", top: b.high, topIdx: i };
        break;
      }
      case "top": {
        if (b.high > st.top) st = { s: "top", top: b.high, topIdx: i };
        else if (i - st.topIdx >= P.confirmBars) {
          const topVal: number = st.top, from: number = st.topIdx + 1;
          let low = Infinity;
          let lowIdx: number = from;
          for (let j = from; j <= i; j++) if (bars[j].low < low) { low = bars[j].low; lowIdx = j; }
          st = i - lowIdx >= P.confirmBars ? { s: "box", top: topVal, bottom: low } : { s: "bottom", top: topVal, bottom: low, botIdx: lowIdx };
        }
        break;
      }
      case "bottom": {
        if (b.high > st.top) st = { s: "top", top: b.high, topIdx: i };
        else if (b.low < st.bottom) st = { s: "bottom", top: st.top, bottom: b.low, botIdx: i };
        else if (i - st.botIdx >= P.confirmBars) st = { s: "box", top: st.top, bottom: st.bottom };
        break;
      }
      case "box": {
        if (b.close > st.top) {
          let v = 0;
          for (let j = i - P.avgLookback; j < i; j++) v += bars[j].volume;
          const avg = v / P.avgLookback;
          const vr = avg > 0 ? round2(b.volume / avg) : null;
          if (vr !== null && vr >= P.breakoutRvol) {
            out.push({ rule: "breakout", direction: "bullish", index: i, date: b.date, boxTop: st.top, boxBottom: st.bottom, invalidation: st.top, volumeRatio: vr,
              basisVi: `Đóng cửa vượt đỉnh hộp ${st.top.toLocaleString("vi-VN")} (hộp ${st.bottom.toLocaleString("vi-VN")}–${st.top.toLocaleString("vi-VN")}), KL ${vr}× TB20` });
          }
          // Hộp cũ hết hiệu lực khi giá vượt đỉnh: tìm hộp mới cao hơn từ phiên này.
          st = { s: "top", top: b.high, topIdx: i };
        } else if (b.close < st.bottom) {
          out.push({ rule: "breakdown", direction: "bearish", index: i, date: b.date, boxTop: st.top, boxBottom: st.bottom, invalidation: st.bottom, volumeRatio: null,
            basisVi: `Đóng cửa dưới đáy hộp ${st.bottom.toLocaleString("vi-VN")} (hộp ${st.bottom.toLocaleString("vi-VN")}–${st.top.toLocaleString("vi-VN")})` });
          st = { s: "seek" };
        }
        break;
      }
    }
  }
  return out;
}
