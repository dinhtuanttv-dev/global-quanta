// T-237 F4 (25/12/2026): một thẻ Pattern Scanner từng ghi hai giá khác nhau cùng tên "Phá vỡ":
//   - thanh cảnh báo "Phá vỡ biên (~43.516)" = đường biên kéo dài tới HÔM NAY (đường động, milestones.ts);
//   - dòng mức giá "Phá vỡ 44.900" = GIÁ ĐÓNG của phiên phá vỡ (Gateway fromPring: breakout.price).
// Chỉ đổi TÊN hiển thị ở frontend; giá, kind, thứ tự và mọi phép tính (độ chuẩn hình, Bản tin, cảnh báo) giữ nguyên.
import type { NoteModel, PatternNotesDoc } from "../../../hooks/usePatternNotes";

/** Đường biên phá vỡ kéo dài tới phiên mới nhất (mô hình chưa phá vỡ: Gateway gửi "Mức phá vỡ" = levelNow). */
export const LEVEL_EDGE_TODAY = "Biên hôm nay";
/** Giá đóng cửa của phiên phá vỡ (Gateway gửi "Phá vỡ"). */
export const LEVEL_BREAKOUT_CLOSE = "Giá đóng phiên phá vỡ";

const PRING_RENAME: Record<string, string> = { "Phá vỡ": LEVEL_BREAKOUT_CLOSE, "Mức phá vỡ": LEVEL_EDGE_TODAY };

/** Đổi tên mức pivot của thẻ Pattern Scanner (nguồn khác giữ nguyên: CAN SLIM, SEPA… có tên riêng). */
export function renamePringLevels(m: NoteModel): NoteModel {
  if (m.source !== "patterns" || !m.levels.some((l) => l.kind === "pivot" && PRING_RENAME[l.label])) return m;
  return { ...m, levels: m.levels.map((l) => (l.kind === "pivot" && PRING_RENAME[l.label] ? { ...l, label: PRING_RENAME[l.label] } : l)) };
}

/**
 * T-237 F6: mô hình "Vừa phá vỡ (chờ giữ 2 thanh)" (status BREAKOUT) — engine chưa có mục tiêu nên `plan` là kế hoạch LỆNH CHỜ tính
 * tại biên hôm nay (pring/lifecycle.js plan(): "Lệnh chờ tại điểm phá vỡ dứt khoát"), trong khi giá đã phá vỡ. Bỏ mức "Dừng lỗ" của
 * kế hoạch đó khỏi thẻ / hình / chart; kế hoạch thật có ngay khi xác nhận. Giữ `plan` nên độ chuẩn hình và thứ hạng không đổi.
 */
export function dropPendingStop(m: NoteModel): NoteModel {
  if (m.source !== "patterns" || m.status !== "BREAKOUT" || !m.levels.some((l) => l.kind === "stop")) return m;
  return { ...m, levels: m.levels.filter((l) => l.kind !== "stop") };
}

/** Chuẩn hoá thẻ Smart Note lúc tải (một chỗ, chỉ hiển thị): tên hai mức phá vỡ (F4) + bỏ dừng lỗ lệnh chờ của mô hình vừa phá vỡ (F6). */
export function renameNoteLevels(doc: PatternNotesDoc): PatternNotesDoc {
  return { ...doc, models: (doc.models ?? []).map((m) => dropPendingStop(renamePringLevels(m))) };
}

/**
 * T-237 F6: mô hình đang vẽ có còn hợp khung chart không. Mô hình tuần / ngày chỉ vẽ trên đúng khung của nó (SN4 chuyển khung lúc
 * bấm Vẽ, nhưng người dùng đổi khung SAU đó thì mô hình tuần vẫn nằm trên chart ngày, lệch nến). Nguồn khác (luôn khung ngày) giữ nguyên.
 */
export function drawnFitsTimeframe(m: Pick<NoteModel, "timeframe"> | null, timeframe: string): boolean {
  if (!m) return true;
  return !(m.timeframe === "D" || m.timeframe === "W") || m.timeframe === timeframe;
}
