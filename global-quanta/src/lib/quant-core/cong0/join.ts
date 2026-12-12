// @gq/quant-core · Cổng 0 v0.4 — nhãn kết nối hai phần của Bộ Lọc (mục 3.3, Q-15, Q-17). Chỉ mô tả cho tới khi H-JOIN đạt:
// không ẩn mã, không đổi kết quả bộ lọc, không đổi mức phù hợp (AC-29). Mã "Lệch" chỉ làm mờ.
import type { Phase } from "./types";
import type { Cong0SummaryRow } from "./output";

/** Khóa bộ lọc như SubTabNavigation của tab Kỹ thuật. */
export type FilterKey = "pattern" | "convergence" | "golden" | "camslim" | "base-breakout" | "sepa" | "aichart";
export const FILTER_KEYS: readonly FilterKey[] = ["pattern", "convergence", "golden", "camslim", "base-breakout", "sepa", "aichart"];
export const FILTER_VI: Record<FilterKey, string> = {
  pattern: "Pattern Scanner", convergence: "Hợp lưu", golden: "Golden SEPA", camslim: "CAMSLIM", "base-breakout": "Base Breakout", sepa: "SEPA Minervini", aichart: "AI Chart Vision",
};

export type JoinLabel = "HOP_LUU" | "THUAN_PHA" | "CHO_MO_HINH" | "LECH" | "KHAC_NGAY";
export const JOIN_VI: Record<JoinLabel, string> = { HOP_LUU: "Hợp lưu", THUAN_PHA: "Thuận pha", CHO_MO_HINH: "Chờ mô hình", LECH: "Lệch", KHAC_NGAY: "Dữ liệu khác ngày" };

/** Bảng ghép pha × bộ lọc (Q-15). `zone` = các bộ lọc hợp với ô "P2/P3 trong vùng điều chỉnh". P4 chỉ hợp mô hình đảo chiều phía bán. */
export const JOIN_TABLE = {
  P1: ["base-breakout", "camslim"],
  P2: ["sepa", "golden", "pattern"],
  zone: ["pattern", "camslim", "convergence"],
  P4: [] as FilterKey[],
} as const satisfies Record<string, readonly FilterKey[]>;

/** Bộ lọc có hợp với vị trí chu kỳ không. P3 luôn xét như ô vùng điều chỉnh. aichart: không ghép (null). */
export function filterFits(key: FilterKey, phase: Phase | null, inZone: boolean): boolean | null {
  if (key === "aichart") return null;
  if (!phase || phase === "P0") return null;
  if (phase === "P1") return (JOIN_TABLE.P1 as readonly FilterKey[]).includes(key);
  if (phase === "P3" || (phase === "P2" && inZone)) return (JOIN_TABLE.zone as readonly FilterKey[]).includes(key) || (phase === "P2" && (JOIN_TABLE.P2 as readonly FilterKey[]).includes(key));
  if (phase === "P2") return (JOIN_TABLE.P2 as readonly FilterKey[]).includes(key);
  return false; // P4 (bộ lọc mua phía phần 2), P5, P6
}

/** Dòng phần 1 tối thiểu cần để ghép (một mã). */
export interface Part1Row {
  ma: string; asOf: string; pha: Phase | null;
  vung: { muc: string } | null;
  /** Có sự kiện mua Granville trong HORIZON phiên gần nhất. */
  suKienMuaGanDay: boolean;
  /** Sự kiện mua gần đây có mức gốc Phù hợp / Rất phù hợp. */
  suKienMuaPhuHop: boolean;
  co: { nz: string[]; phaLech: boolean };
}

/** Dòng tóm tắt -> dữ liệu tối thiểu để ghép (dùng chung cho giao diện và Cổng 1, để hai nơi cùng nghĩa). */
export const part1FromSummary = (r: Cong0SummaryRow | null | undefined): Part1Row | null =>
  r ? { ma: r.ma, asOf: r.asOf, pha: r.pha, vung: r.vung, suKienMuaGanDay: r.suKienMuaGanDay, suKienMuaPhuHop: r.suKienMuaPhuHop, co: { nz: r.co.nz, phaLech: r.phaLech } } : null;

export interface JoinResult { label: JoinLabel | null; reason: string | null }

/**
 * Nhãn kết nối của một mã trong MỘT bộ lọc phần 2. `hit` = bộ lọc bắt được mã; `filterAsOf` = ngày dữ liệu của bộ lọc.
 * Hợp lưu: hợp pha + không cờ + có sự kiện mua gần đây. Thuận pha: hợp pha, chưa có sự kiện (hoặc có cờ NZ). Lệch: không hợp pha hoặc PHA-LECH.
 */
export function joinLabel(key: FilterKey, row: Part1Row | null, hit: boolean, filterAsOf?: string | null): JoinResult {
  if (!row || row.pha === null || key === "aichart") return { label: null, reason: null };
  if (!hit) return { label: null, reason: null };
  if (filterAsOf && filterAsOf.slice(0, 10) !== row.asOf.slice(0, 10)) return { label: "KHAC_NGAY", reason: `phần 1 ngày ${row.asOf.slice(0, 10)}, bộ lọc ngày ${filterAsOf.slice(0, 10)}` };
  const fits = filterFits(key, row.pha, !!row.vung);
  if (fits === null) return { label: null, reason: null };
  if (!fits) return { label: "LECH", reason: `${FILTER_VI[key]} không nằm trong ô phù hợp của ${row.pha}` };
  if (row.co.phaLech) return { label: "LECH", reason: "pha Cổng 0 lệch giai đoạn mtf3" };
  if (row.suKienMuaGanDay && row.co.nz.length === 0) return { label: "HOP_LUU", reason: null };
  return { label: "THUAN_PHA", reason: row.suKienMuaGanDay ? `có cờ ${row.co.nz.join(", ")}` : null };
}

/** Nhãn "Chờ mô hình" ở cấp mã: phần 1 có sự kiện mua Phù hợp gần đây nhưng không bộ lọc nào ở phần 2 bắt được mã. */
export function waitingForPattern(row: Part1Row | null, anyHit: boolean): boolean {
  return !!row && row.pha !== null && row.suKienMuaPhuHop && !anyHit;
}

/** Tỷ lệ Lệch theo bộ lọc (mục 3.3): tỷ lệ cao là tín hiệu cần xem lại bảng ghép. */
export function lechRate(labels: readonly (JoinLabel | null)[]): { n: number; lech: number; rate: number | null } {
  const xs = labels.filter((x): x is JoinLabel => x !== null && x !== "KHAC_NGAY");
  const lech = xs.filter((x) => x === "LECH").length;
  return { n: xs.length, lech, rate: xs.length ? lech / xs.length : null };
}
