// @gq/quant-core · Lõi pha chung — bộ lọc thị trường chuẩn (tài liệu tích hợp, mục 10.3): đúng quy tắc của backend/src/market/research/regime.js.
//   UPTREND   : giá > MA50, MA20 > MA50 và MA50 dốc lên so với 10 phiên trước
//   DOWNTREND : giá < MA50, MA20 < MA50 và MA50 dốc xuống
//   SIDEWAY   : còn lại (kể cả khi chưa đủ 60 phiên)
// Quy tắc công khai, không khớp tham số. Dùng để CHIA GIAI ĐOẠN và hiển thị bối cảnh; không phải cổng cấm mua (chưa giả thuyết nào chứng minh).
// Test so khớp: __tests__/market.parity.test.ts chạy cùng chuỗi qua bản JS của Gateway.

export type Regime = "UPTREND" | "DOWNTREND" | "SIDEWAY";

export function classifyRegime(close: number, ma20: number | null, ma50: number | null, ma50Prev10: number | null): Regime {
  if (!(ma50! > 0) || !(ma50Prev10! > 0)) return "SIDEWAY";
  const slope = ma50! / ma50Prev10! - 1;
  if (close > ma50! && ma20! > ma50! && slope > 0) return "UPTREND";
  if (close < ma50! && ma20! < ma50! && slope < 0) return "DOWNTREND";
  return "SIDEWAY";
}

/** SMA của n giá trị cuối trong closes[0..i], cộng theo đúng thứ tự và LÀM TRÒN 2 CHỮ SỐ như calculateSMA của Gateway
 *  (scanner/formulas.js). Bản cũ trong cong0/gate1 không làm tròn nên lệch ở vài phiên sát ngưỡng; test so khớp đo số phiên lệch. */
function smaAt(c: readonly number[], i: number, n: number): number | null {
  if (i < 0 || i + 1 < n) return null;
  let s = 0;
  for (let k = i - n + 1; k <= i; k++) s += c[k];
  return Math.round((s / n) * 100) / 100;
}

/** Chế độ theo ngày cho chuỗi chỉ số (cũ -> mới). Chỉ dùng dữ liệu tới ngày đó. Khóa = YYYY-MM-DD. */
export function regimeByDate(index: readonly { date: string; close: number }[]): Map<string, Regime> {
  const out = new Map<string, Regime>();
  const c = index.map((b) => b.close);
  for (let i = 0; i < index.length; i++) {
    const r = i < 59 ? "SIDEWAY" : classifyRegime(c[i], smaAt(c, i, 20), smaAt(c, i, 50), smaAt(c, i - 10, 50));
    out.set(index[i].date.slice(0, 10), r);
  }
  return out;
}
