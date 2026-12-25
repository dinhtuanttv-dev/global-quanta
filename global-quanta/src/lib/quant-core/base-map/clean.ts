// @gq/quant-core · Nền giá — lọc chuỗi nến đầu vào. Tách khỏi engine.ts vì khung Tuần phải gộp từ nến ngày ĐÃ lọc: một nến ngày hỏng lọt vào
// phép gộp sẽ làm hỏng cả tuần. Không sửa mảng gốc.
import type { Bar } from "../math";

export interface CleanBars {
  bars: Bar[];
  /** Chỉ số của từng nến giữ lại trong mảng gốc (để ánh xạ giai đoạn tính sẵn). */
  source: number[];
  badDates: string[];
  /** Ngày bị trùng hoặc đứng sai thứ tự trong mảng gốc. */
  unsortedDates: string[];
  /** Nến có ngày mới nhất của mảng gốc còn được giữ — false: nến mới nhất hỏng, nến cuối còn lại là một phiên cũ hơn. */
  lastKept: boolean;
}

const px = (x: number) => Number.isFinite(x) && x > 0;

/** Bỏ nến có giá không hữu hạn / ≤ 0 hoặc cao < thấp; xếp theo ngày; ngày trùng giữ bản ĐẾN SAU CÙNG. Khối lượng hỏng / âm -> 0 (vẫn giữ nến). */
export function cleanBars(input: readonly Bar[]): CleanBars {
  const badDates: string[] = [], unsortedDates: string[] = [], kept: number[] = [];
  let maxSeen = "", newest = "";
  for (let i = 0; i < input.length; i++) {
    const b = input[i], date = typeof b?.date === "string" && /^\d{4}-\d{2}-\d{2}/.test(b.date) ? b.date : "";
    if (date > newest) newest = date;
    if (!date || !px(b.open) || !px(b.high) || !px(b.low) || !px(b.close) || b.high < b.low) { badDates.push(date || `nến thứ ${i + 1}`); continue; }
    if (date <= maxSeen) unsortedDates.push(date); else maxSeen = date;
    kept.push(i);
  }
  if (unsortedDates.length) kept.sort((x, y) => (input[x].date < input[y].date ? -1 : input[x].date > input[y].date ? 1 : x - y));
  const source = kept.filter((i, k) => k === kept.length - 1 || input[kept[k + 1]].date !== input[i].date);
  const bars = source.map((i) => { const b = input[i]; return { date: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: Number.isFinite(b.volume) && b.volume > 0 ? b.volume : 0 }; });
  return { bars, source, badDates, unsortedDates, lastKept: bars.length > 0 && bars[bars.length - 1].date === newest };
}
