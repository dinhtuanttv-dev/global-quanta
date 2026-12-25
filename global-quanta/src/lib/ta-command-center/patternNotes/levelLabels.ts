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

export function renameNoteLevels(doc: PatternNotesDoc): PatternNotesDoc {
  return { ...doc, models: (doc.models ?? []).map(renamePringLevels) };
}
