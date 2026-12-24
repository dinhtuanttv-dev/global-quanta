import type { OhlcvBar } from "../types";
import { mondayOf, pringInsightSceneItems, ROLE_VI, type PringInsightSceneResult, type PringInsightShape } from "./pringScene";
import { insightDetailSceneItems, insightToChartWeekly } from "./pringInsightDetail";
import { GQ_COLORS, LABEL_PRIORITY, rgba, type SceneItem } from "./scene";

export type InsightView =
  | { mode: "off" }
  | { mode: "pattern"; key: string | null }
  | { mode: "chain" };

const distance = (p: PringInsightShape) =>
  p.distancePct != null && Number.isFinite(p.distancePct) ? Math.abs(p.distancePct) : Infinity;

const confirmedAt = (p: PringInsightShape) => p.confirmDate ?? p.breakout?.date ?? p.endDate;

/** Trong cùng nhóm ưu tiên, lấy forming gần nhất hoặc confirmed mới nhất.
 * Nếu bằng nhau, giữ thứ tự Gateway. Không sửa mảng đầu vào.
 */
function best(patterns: readonly PringInsightShape[], rank: (p: PringInsightShape) => number) {
  let pick: PringInsightShape | null = null;
  for (const p of patterns) {
    if (!pick || rank(p) < rank(pick)) pick = p;
    else if (rank(p) === rank(pick)) {
      const better = p.kind === "forming" ? distance(p) < distance(pick) : confirmedAt(p) > confirmedAt(pick);
      if (better) pick = p;
    }
  }
  return pick;
}

/** T-062: mô hình chi tiết của khung đang xem. Khoá người dùng chọn luôn thắng nếu còn hợp lệ. */
export function selectInsightPattern(patterns: readonly PringInsightShape[], focusKey: string | null = null) {
  const focused = focusKey == null ? null : patterns.find((p) => p.key === focusKey);
  return focused ?? best(patterns, (p) => {
    // T-066 PR4: mô hình hai chiều chưa phá vỡ ("chưa rõ hướng", chỉ có khi Gateway bật FEATURE_INSIGHT_MAP) KHÔNG được coi là tiếp diễn.
    const continuation = p.role === "continuation" && p.unclear !== true;
    if (p.kind === "forming") return continuation && p.scenario != null ? 0 : 2;
    return continuation ? 1 : 3;
  });
}

/** Khung lớn ưu tiên cấu trúc đã xác nhận, bất kể vai trò tiếp diễn hay đảo chiều. */
export function selectStructurePattern(patterns: readonly PringInsightShape[]) {
  return best(patterns, (p) => p.kind === "confirmed" ? 0 : 1);
}

/** Cấu trúc tuần trên chart ngày: biên mờ, liền, 1px và duy nhất một nhãn.
 * Giữ ngày phiên cuối tuần của Gateway. Dùng lại phép kẹp nến và nội suy mép trái của PI-3b.
 */
export function structureSceneItems(bars: OhlcvBar[], shape: PringInsightShape): SceneItem[] {
  const lines = shape.lines.filter((l) => l.name !== "Cột cờ");
  if (!bars.length || !lines.length) return [];

  const base = pringInsightSceneItems(bars, [{ ...shape, lines }]);
  const color = shape.dir === "bull" ? GQ_COLORS.bull : GQ_COLORS.bear;
  const edges = base.items.filter((x): x is Extract<SceneItem, { kind: "segment" }> => x.kind === "segment");
  if (!edges.length) return [];

  // Dựng lại segment để không mang theo dash, độ đậm hay thuộc tính của hình chi tiết.
  const items: SceneItem[] = edges.map(({ a, b }) => ({
    kind: "segment", a, b, color: rgba(color, 0.3), width: 1,
  }));
  const role = shape.role ? ROLE_VI[shape.role] : null;
  items.push({
    kind: "text", ...edges[0].a,
    label: {
      text: `Tuần: ${shape.label}${role ? ` (${role})` : ""}`,
      color: rgba(color, 0.7), priority: LABEL_PRIORITY.other,
    },
  });
  return items;
}

/** T-066 PR1: có HÌNH CHI TIẾT của một mô hình đang vẽ không. Nền cấu trúc tuần (đoạn thẳng mờ) KHÔNG tính: chỉ có nền thì
 * không được ẩn P5 / Bộ lọc trùng nguồn (trước đây `items.some(kind !== "text")` coi nền là đang vẽ). */
export const isDrawingInsight = (scene: PringInsightSceneResult | null | undefined): boolean => (scene?.drawn ?? 0) > 0;

/** Một mô hình chi tiết + cấu trúc tuần nếu đang ở D.
 * Bộ đếm drawn/dropped/clipped chỉ mô tả mô hình chi tiết.
 */
export function insightPatternScene(
  bars: OhlcvBar[],
  timeframe: string,
  daily: PringInsightShape[],
  weekly: PringInsightShape[],
  focusKey: string | null,
  asOf: { daily?: string | null; weekly?: string | null } = {},
  { waves = false }: { waves?: boolean } = {},
): PringInsightSceneResult | null {
  if (timeframe !== "D" && timeframe !== "W") return null;

  const pick = selectInsightPattern(timeframe === "W" ? weekly : daily, focusKey);
  const structure = timeframe === "D" ? selectStructurePattern(weekly) : null;
  const background = structure ? structureSceneItems(bars, structure) : [];

  if (!pick) return background.length ? { items: background, drawn: 0, dropped: 0, clipped: 0 } : null;

  // T-063 PR2: mô phỏng đầy đủ như Bộ lọc, mức hữu hạn; khung tuần đổi MỌI trường ngày sang thứ Hai.
  const W = timeframe === "W", selected = W ? insightToChartWeekly(pick) : pick;
  const asOfDate = W ? (asOf.weekly ? mondayOf(asOf.weekly) : null) : asOf.daily ?? null;
  const detail = insightDetailSceneItems(bars, selected, { dataAsOf: asOfDate, waves, timeframe });
  return { ...detail, items: [...background, ...detail.items] };
}
