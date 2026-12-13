// @gq/quant-core · Chu kỳ 3D v1.2 — góc phần tư trên mặt Y–Z (xoay theo chiều kim đồng hồ như RRG), vùng trung tính, xác nhận 2 tuần.
import type { Cycle3dParams } from "./params";
import type { Quadrant } from "./types";

/** Góc thô của một điểm: 1 = Y<0,Z≥0 (cải thiện / nền), 2 = Y≥0,Z≥0 (dẫn dắt), 3 = Y≥0,Z<0 (suy yếu), 4 = Y<0,Z<0 (tụt hậu). */
export function rawQuadrant(y: number, z: number): Quadrant {
  if (!Number.isFinite(y) || !Number.isFinite(z)) return 0;
  if (y >= 0) return z >= 0 ? 2 : 3;
  return z >= 0 ? 1 : 4;
}

/**
 * Chuỗi góc đã xác nhận. Trong vùng trung tính (|Y| và |Z| < neutral) điểm giữ góc cũ. Đổi góc cần `confirmWeeks` tuần liên tiếp
 * cùng góc mới; góc đầu tiên (từ 0) nhận ngay.
 */
export function confirmQuadrants(ys: number[], zs: number[], p: Cycle3dParams): { raw: Quadrant[]; confirmed: Quadrant[] } {
  const raw: Quadrant[] = [], confirmed: Quadrant[] = [];
  let cur: Quadrant = 0, cand: Quadrant = 0, run = 0;
  for (let t = 0; t < ys.length; t++) {
    const y = ys[t], z = zs[t];
    let r = rawQuadrant(y, z);
    if (r !== 0 && Math.abs(y) < p.neutral && Math.abs(z) < p.neutral && cur !== 0) r = cur;
    raw.push(r);
    if (r === 0 || r === cur) { cand = 0; run = 0; }
    else if (cur === 0) { cur = r; cand = 0; run = 0; }
    else {
      if (r === cand) run++; else { cand = r; run = 1; }
      if (run >= p.confirmWeeks) { cur = r; cand = 0; run = 0; }
    }
    confirmed.push(cur);
  }
  return { raw, confirmed };
}
