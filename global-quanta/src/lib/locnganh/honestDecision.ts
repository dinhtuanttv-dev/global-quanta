// T-263: chỉnh quyết định ngành TRƯỚC KHI hiển thị. Engine (Gateway /api/locnganh/sector-timing-signals) vẫn trả:
//   - "xác suất tổng hợp" ngay cả khi ngành chưa có xác suất thống kê (chỉ là điểm Confluence / 100, hoặc 50% khi không có tín hiệu nào);
//   - câu "Confluence Score đang đi ngược xác suất thống kê" khi không có xác suất thống kê nào để so;
//   - mức Thuận lợi dù luật chưa đạt kiểm định đặt trước (L3).
// Hàm thuần, chỉ HẠ mức hoặc bỏ số, không bao giờ nâng.
import type { ConditionCheck, DecisionState, DecisionView, SectorTimingSignalV2 } from "./types";

export type HonestSignal = Omit<SectorTimingSignalV2, "decision"> & { decision: DecisionView };

const NO_STAT: Record<string, string> = {
  probability: "Chưa có xác suất thống kê cho ngành này",
  confluenceAgrees: "Chưa so được vì ngành chưa có xác suất thống kê",
};

/** T-264: engine gọi cửa sổ xác suất là "vùng mua", trùng chữ với vùng mua của đường giá ngành (T-263) mà khác nghĩa -> đổi chữ, không đổi kết quả. */
const windowText = (c: ConditionCheck): ConditionCheck => (c.key === "inWindow" ? { ...c, label: "Đang trong cửa sổ vào theo thống kê", detail: c.detail.replace(/vùng mua/g, "cửa sổ vào theo thống kê") } : c);

export function honestDecision(d: DecisionState, { hasStat, validated }: { hasStat: boolean; validated: boolean }): DecisionView {
  const named = d.checks.map(windowText), checks: ConditionCheck[] = hasStat ? named : named.map((c) => (NO_STAT[c.key] ? { ...c, passed: null, detail: NO_STAT[c.key] } : c));
  const capped = d.level === "FAVORABLE" && (!validated || !hasStat);
  return {
    ...d, checks,
    level: capped ? "WATCH" : d.level,
    headline: capped ? "Quan sát: luật này chưa đạt kiểm định nên không xếp Thuận lợi" : d.headline,
    combinedProbability: hasStat ? d.combinedProbability : null,
  };
}

export const honestSignal = (s: SectorTimingSignalV2, validated: boolean): HonestSignal => ({ ...s, decision: honestDecision(s.decision, { hasStat: s.reactionProbability !== null, validated }) });
