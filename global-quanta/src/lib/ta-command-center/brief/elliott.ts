// T-236 (L17) — dòng Elliott của Bản tin dựng từ CẤU TRÚC (cây sóng + kịch bản), không tách chuỗi tóm tắt trên chart.
// Lỗi cũ: mũi tên trong "B của ZZ ↑" là hướng của CẢ zigzag, trong khi sóng B đang đi xuống; và nửa đầu (cây đang chạy, gồm
// pivot chưa xác nhận) với nửa sau (kịch bản trên cây đã xác nhận) bị ghép thành một câu như cùng một nguồn.
// Ở đây: nêu hướng của SÓNG CON đang chạy, ghi nguồn từng vế, và không hiện giá mục tiêu (Elliott chưa đo). Hàm thuần.
import type { WaveTree } from "../../quant-core/elliott/v3/waveTree";
import { STATE_LABEL } from "../../quant-core/elliott/v3/scenarios";
import { displayLevel, primaryScenario, type ScenarioView } from "../chart/elliottProScene";
import { vnPrice } from "./wording";

const PATTERN_VI: Record<string, string> = { IM: "xung lực", LD: "nêm mở đầu", ED: "nêm kết thúc", ZZ: "zigzag", DZ: "zigzag kép", FL: "flat",
  "EX-FL": "flat mở rộng", RFL: "flat chạy", TR: "tam giác", RTR: "tam giác chạy", ETR: "tam giác mở rộng", D3: "W-X-Y", T3: "W-X-Y-X-Z" };

export interface ElliottBriefParts {
  /** "Sóng b của zigzag tăng · sóng b đang đi xuống (đếm tạm)" — null khi chưa dựng được cấu trúc. */
  position: string | null;
  /** "Kịch bản đã xác nhận: … ▼ (Chờ kích hoạt) · kích hoạt 43.150 · vô hiệu 45.500" — không có mục tiêu. */
  scenario: string | null;
}

export function elliottBriefParts(tree: WaveTree | null, scenarios: readonly ScenarioView[]): ElliottBriefParts {
  if (!tree) return { position: null, scenario: null };
  const lv = displayLevel(tree);
  const n = lv ? tree.levels[lv][tree.levels[lv].length - 1] : null;
  let position: string | null = null;
  if (n) {
    const label = n.childLabels[n.childLabels.length - 1] ?? "?";
    const child = n.children[n.children.length - 1];
    const what = `${PATTERN_VI[n.pattern ?? ""] ?? n.pattern ?? "cấu trúc"} ${n.dir > 0 ? "tăng" : "giảm"}`;
    const run = child ? ` · sóng ${label} ${n.complete ? "đã đi" : "đang đi"} ${child.dir > 0 ? "lên" : "xuống"}` : "";
    position = `Sóng ${label} của ${what}${run}${n.provisional ? " (đếm tạm, gồm đỉnh/đáy chưa xác nhận)" : ""}`;
  }
  const p = primaryScenario([...scenarios]);
  const scenario = p
    ? `${p.sc.provisional ? "Kịch bản tạm" : "Kịch bản đã xác nhận"}: ${p.sc.title} ${p.sc.dir > 0 ? "▲" : "▼"} (${p.sc.provisional ? "tạm" : STATE_LABEL[p.lc.state]}) · kích hoạt ${vnPrice(p.sc.trigger.price)} · vô hiệu ${vnPrice(p.sc.invalidation.price)}`
    : null;
  return { position, scenario };
}

/** Một dòng cho Bản tin; khung là khung chart đang xem (cây sóng tính trên nến của khung đó). */
export function elliottBriefText(parts: ElliottBriefParts | null, timeframe: string): string | null {
  if (!parts || (!parts.position && !parts.scenario)) return null;
  return `Elliott v3 (chưa đo, khung ${timeframe}): ${[parts.position, parts.scenario].filter(Boolean).join(" · ")}`;
}
