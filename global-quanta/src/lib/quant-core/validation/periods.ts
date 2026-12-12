// @gq/quant-core · Mốc dữ liệu dùng chung cho mọi kiểm định (tài liệu tích hợp mục 5.2 và 10.4; đặc tả v1.3 mục 7).
//   dev   2012-01-01 → 2020-12-31 : chọn tham số, tính MDE
//   mô tả 2021-01-01 → 2024-12-31 : chỉ báo cáo, không chọn tham số
//   khóa  2025-01-01 → nay        : chạy MỘT lần sau khi đăng ký trước có mã commit
// Rổ kiểm định 546 mã kể cả mã đã hủy niêm yết (chống thiên lệch sống sót); rổ quét hằng ngày 300 mã thanh khoản.
export const PERIODS = Object.freeze({
  dev: { from: "2012-01-01", to: "2020-12-31" },
  descriptive: { from: "2021-01-01", to: "2024-12-31" },
  lock: { from: "2025-01-01", to: null as string | null },
});
export const UNIVERSE = Object.freeze({ validation: 546, dailyScan: 300 });
export type Period = keyof typeof PERIODS;

export function periodOf(date: string): Period {
  const d = date.slice(0, 10);
  if (d >= PERIODS.lock.from) return "lock";
  if (d >= PERIODS.descriptive.from) return "descriptive";
  return "dev";
}

/** Chặn dùng nhầm tập khóa khi chọn tham số hoặc chạy thử: ném lỗi nếu có ngày nào từ 2025-01-01. */
export function assertNoLockData(dates: readonly string[], what = "dữ liệu"): void {
  const bad = dates.find((d) => d.slice(0, 10) >= PERIODS.lock.from);
  if (bad) throw new Error(`${what} chứa ngày ${bad.slice(0, 10)} thuộc tập khóa (từ ${PERIODS.lock.from}). Chọn tham số chỉ trên dev.`);
}
