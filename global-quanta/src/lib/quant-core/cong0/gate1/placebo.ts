// Cổng 1 · giả dược chính của TC-1 (mục 2): với mỗi sự kiện, lấy ngẫu nhiên một ngày KHÁC của cùng mã trong cùng năm, lặp 1.000 lần.
// Giả dược phụ (khớp thêm cùng pha W1) có ở `matchPhase`, không dùng cho H11 (PB-05).
import { mulberry32 } from "../synthetic";

export interface PlaceboOpts { draws?: number; seed?: number; matchPhase?: boolean }

/**
 * Trung bình giả dược cho sự kiện tại t. `valueAt(j)` = lợi nhuận vượt nếu vào lệnh sau phiên j (null nếu không mô phỏng được).
 * `dates` = ngày của chuỗi; `phase` dùng khi matchPhase. Trả về null nếu không có ngày ứng viên.
 */
export function placeboMean(t: number, dates: readonly string[], valueAt: (j: number) => number | null, opts: PlaceboOpts & { phase?: readonly string[] } = {}): number | null {
  const year = dates[t].slice(0, 4);
  const cand: number[] = [];
  for (let j = 0; j < dates.length; j++) {
    if (j === t || dates[j].slice(0, 4) !== year) continue;
    if (opts.matchPhase && opts.phase && opts.phase[j] !== opts.phase[t]) continue;
    cand.push(j);
  }
  if (!cand.length) return null;
  const cache = new Map<number, number | null>();
  const val = (j: number) => { if (!cache.has(j)) cache.set(j, valueAt(j)); return cache.get(j)!; };
  const rnd = mulberry32((opts.seed ?? 1) ^ (t * 2654435761));
  let s = 0, n = 0;
  const draws = opts.draws ?? 1000;
  for (let k = 0; k < draws; k++) {
    const v = val(cand[Math.floor(rnd() * cand.length)]);
    if (v !== null) { s += v; n++; }
  }
  return n ? s / n : null;
}
