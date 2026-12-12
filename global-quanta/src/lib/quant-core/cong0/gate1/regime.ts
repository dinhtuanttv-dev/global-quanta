// Cổng 1 · chế độ thị trường theo ngày để báo cáo tách (mục 10: "báo cáo theo chế độ thị trường"). Quy tắc công khai, không khớp tham số,
// chép đúng quy tắc của backend/src/market/research/regime.js (classifyRegime) để hai nơi cùng nghĩa:
//   UPTREND: giá > MA50, MA20 > MA50 và MA50 dốc lên trong 10 phiên · DOWNTREND: ngược lại · SIDEWAY: còn lại. Chỉ dùng dữ liệu tới ngày đó.
import type { Cong0Bar } from "../types";

export type Regime = "UPTREND" | "DOWNTREND" | "SIDEWAY";

export function regimeByDate(index: readonly Cong0Bar[]): Map<string, Regime> {
  const out = new Map<string, Regime>();
  const c = index.map((b) => b.close);
  const sma = (i: number, n: number) => { if (i + 1 < n) return NaN; let s = 0; for (let k = i - n + 1; k <= i; k++) s += c[k]; return s / n; };
  for (let i = 0; i < index.length; i++) {
    const ma20 = sma(i, 20), ma50 = sma(i, 50), ma50p = i >= 10 ? sma(i - 10, 50) : NaN;
    let r: Regime = "SIDEWAY";
    if (ma50 > 0 && ma50p > 0) {
      const slope = ma50 / ma50p - 1;
      if (c[i] > ma50 && ma20 > ma50 && slope > 0) r = "UPTREND";
      else if (c[i] < ma50 && ma20 < ma50 && slope < 0) r = "DOWNTREND";
    }
    out.set(index[i].date.slice(0, 10), r);
  }
  return out;
}
