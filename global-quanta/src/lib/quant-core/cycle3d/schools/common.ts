// @gq/quant-core · cycle3d v1.3 — tiện ích chung cho adapter.
import type { Cycle3DView, Frame, School } from "../core/contract";

export const clip = (x: number, lo: number, hi: number) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : NaN);
export const nz = (x: number | null | undefined): number | null => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1e6) / 1e6);

export function unclear(school: School, ruleVersion: string, frame: Frame, warning: string, votes = true): Cycle3DView {
  return { school, ruleVersion, frame, barIndex: -1, barDate: null, x: null, y: null, z: null, state: "KHONG_RO", nativeLabel: "—",
    window: null, invalidation: null, confidence: 0, status: "MO_TA", votes, warnings: [warning] };
}
