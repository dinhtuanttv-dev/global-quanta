// @gq/quant-core · Chu kỳ 3D v1.2 — chế độ thị trường từ độ rộng. B% = tỉ lệ mã có C > MA30w; U% = tỉ lệ mã có MA30w đi lên.
// Chế độ là BIẾN ĐIỀU KIỆN cho mô hình xác suất, không phải cổng chặn (khuyến nghị v1.3 số 7).
import type { Bar } from "../../math";
import { atr, finite, isoWeekKey, sma, weeklyBars } from "./series";

export interface RegimeRow { week: string; date: string; regime: 1 | 2 | 3 | 4; breadth: number; up: number; n: number; indexClose: number; indexMa30w: number; indexS30: number }

/** Đọc nhanh MA30w và độ dốc cho một chuỗi ngày (dùng cho chỉ số và từng mã trong độ rộng). */
export function weeklyTrend(bars: Bar[]): { week: string[]; date: string[]; close: number[]; ma30w: number[]; s30: number[]; rising: boolean[] } {
  const { bars: wb } = weeklyBars(bars);
  const close = wb.map((b) => b.close), ma30w = sma(close, 30), a = atr(wb, 14);
  const s30 = ma30w.map((m, i) => (i >= 4 && finite(m, ma30w[i - 4]) && a[i] > 0 ? (m - ma30w[i - 4]) / a[i] : NaN));
  return { week: wb.map((b) => isoWeekKey(b.date)), date: wb.map((b) => b.date), close, ma30w, s30, rising: ma30w.map((m, i) => i > 0 && m > ma30w[i - 1]) };
}

/**
 * Chế độ theo tuần của chỉ số:
 *  2: chỉ số > MA30w, S30 > 0, B% > 50% và không thấp hơn 4 tuần trước (≥, để B% bão hoà 100% vẫn được tính là đang mở rộng)
 *  3: chỉ số > MA30w, B% giảm 4 tuần liền, U% < 50%
 *  4: chỉ số < MA30w, S30 < 0, B% < 40%
 *  còn lại 1. Ưu tiên kiểm 4, rồi 2, rồi 3.
 */
export function marketRegime(index: Bar[], universe: Bar[][], minMembers = 20): RegimeRow[] {
  const ix = weeklyTrend(index);
  const above = new Map<string, [number, number]>(), up = new Map<string, [number, number]>();
  for (const bars of universe) {
    const s = weeklyTrend(bars);
    s.week.forEach((k, i) => {
      if (!Number.isFinite(s.ma30w[i])) return;
      const a = above.get(k) ?? [0, 0]; a[0] += s.close[i] > s.ma30w[i] ? 1 : 0; a[1]++; above.set(k, a);
      if (i > 0 && Number.isFinite(s.ma30w[i - 1])) { const u = up.get(k) ?? [0, 0]; u[0] += s.rising[i] ? 1 : 0; u[1]++; up.set(k, u); }
    });
  }
  const B = ix.week.map((k) => { const a = above.get(k); return a && a[1] >= minMembers ? a[0] / a[1] : NaN; });
  const U = ix.week.map((k) => { const u = up.get(k); return u && u[1] >= minMembers ? u[0] / u[1] : NaN; });
  return ix.week.map((k, t) => {
    const c = ix.close[t], m = ix.ma30w[t], s = ix.s30[t], b = B[t], u = U[t];
    let regime: 1 | 2 | 3 | 4 = 1;
    const down4 = t >= 4 && [1, 2, 3, 4].every((j) => finite(B[t - j + 1], B[t - j]) && B[t - j + 1] < B[t - j]);
    if (finite(c, m, s, b) && c < m && s < 0 && b < 0.4) regime = 4;
    else if (finite(c, m, s, b) && t >= 4 && Number.isFinite(B[t - 4]) && c > m && s > 0 && b > 0.5 && b >= B[t - 4]) regime = 2;
    else if (finite(c, m, u) && c > m && down4 && u < 0.5) regime = 3;
    return { week: k, date: ix.date[t], regime, breadth: b, up: u, n: above.get(k)?.[1] ?? 0, indexClose: c, indexMa30w: m, indexS30: s };
  });
}

/** Tra chế độ cho một ngày: tuần ISO trùng, nếu không có thì tuần gần nhất trước đó; 1 khi không có dữ liệu. */
export function regimeAt(rows: RegimeRow[], date: string): 1 | 2 | 3 | 4 {
  const k = isoWeekKey(date);
  let lo = 0, hi = rows.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (rows[mid].week <= k) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
  return ans >= 0 ? rows[ans].regime : 1;
}
