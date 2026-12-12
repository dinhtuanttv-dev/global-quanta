// Đọc bảng công bố v0.4 đã xuất sang JSON (scripts/export_fixtures.py) cho các bài kiểm tra đối chiếu.
import raw from "../__fixtures__/congbo_v04.json";
import type { Cong0Bar } from "../types";

export interface FxD1 { t: number; date: string; open: number; high: number; low: number; close: number; atr: number | null; ma: number | null; slope: number | null; trend: string | null; dev: number | null; raw: Record<string, number>; label: string | null; event: string | null }
export interface FxFrame { t: number; key: string; open: number; high: number; low: number; close: number; n: number; atr: number | null; ma: number | null; slope: number | null; trend: string | null; dev: number | null }
export interface Fixture {
  cauHinh: Record<string, number | string>;
  d1: FxD1[]; w1: FxFrame[]; mn: FxFrame[];
  daKhung: { t: number; d: string | null; wIdx: number | null; w: string | null; mIdx: number | null; m: string | null; label: string }[];
  bangDongThuan: { m: string; w: string; d: string; label: string; code: string }[];
  vectors: { signal: string; t: number; date: string; expected: number; missing: string | null }[];
  cooldown: { signal: string; t: number; date: string }[];
}
export const FX = raw as unknown as Fixture;
export const fxBars = (): Cong0Bar[] => FX.d1.map((r) => ({ date: r.date, open: r.open, high: r.high, low: r.low, close: r.close, volume: 0 }));
