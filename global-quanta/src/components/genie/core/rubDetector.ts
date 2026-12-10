// Nghi thức "xoa đèn" (đặc tả mục 8): đếm số lần ĐỔI CHIỀU kéo ngang trong cửa sổ 1,5 s; 2 lần đổi chiều (≈ 2–3 nét) -> triệu hồi.
export const RUB = Object.freeze({ windowMs: 1500, minStrokePx: 12, reversals: 2 });

export interface RubState { lastX: number | null; dir: 0 | 1 | -1; travel: number; marks: number[] }
export const rubInit = (): RubState => ({ lastX: null, dir: 0, travel: 0, marks: [] });

/** Nạp một điểm con trỏ; trả về trạng thái mới và có kích hoạt không. */
export function rubFeed(s: RubState, x: number, t: number, R = RUB): { s: RubState; fire: boolean } {
  if (s.lastX == null) return { s: { ...s, lastX: x }, fire: false };
  const dx = x - s.lastX, d = dx === 0 ? 0 : dx > 0 ? 1 : -1;
  let { dir, travel } = s;
  let marks = s.marks.filter((m) => t - m <= R.windowMs);
  if (d !== 0) {
    if (dir === 0 || d === dir) { dir = d; travel += Math.abs(dx); }
    else if (travel >= R.minStrokePx) { marks = [...marks, t]; dir = d; travel = Math.abs(dx); }
    else { dir = d; travel = Math.abs(dx); }
  }
  const fire = marks.length >= R.reversals;
  return { s: fire ? rubInit() : { lastX: x, dir, travel, marks }, fire };
}
