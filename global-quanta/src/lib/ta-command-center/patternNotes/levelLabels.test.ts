// T-237 F4: hai giá cùng tên "Phá vỡ" trong một thẻ Pattern Scanner được đặt tên khác nhau.
import { describe, expect, it } from "vitest";
import type { NoteModel, PatternNotesDoc } from "../../../hooks/usePatternNotes";
import { LEVEL_BREAKOUT_CLOSE, LEVEL_EDGE_TODAY, renameNoteLevels, renamePringLevels } from "./levelLabels";
import { ROLE_LABEL } from "../patterns/milestones";
import { shapeScore } from "./shapeScore";

const model = (over: Partial<NoteModel> = {}): NoteModel => ({
  id: "patterns:D:SYM_TRIANGLE:2026-01-15", source: "patterns", sourceLabel: "Pattern Scanner v2", template: "SYM_TRIANGLE", title: "Tam giác đối xứng",
  family: "Tam giác", timeframe: "D", dir: "bull", status: "PULLBACK", statusLabel: "Pullback", score: 91, window: { from: "2026-01-15", to: "2026-11-20" },
  points: [], lines: [], zones: [], ratios: [], checks: [], evidence: "EXPERIMENTAL", asOf: "2026-12-25", priceBasis: "ADJ", stale: false,
  levels: [
    { label: "Phá vỡ", kind: "pivot", price: 44_900 },
    { label: "Mục tiêu 1", kind: "target", price: 61_342.87 },
    { label: "Dừng lỗ", kind: "stop", price: 43_160.71 },
  ],
  plan: { entry: 44_500, stop: 43_160.71, target: 61_342.87, rr: 3.2 },
  ...over,
} as NoteModel);

describe("T-237 F4 tên hai mức phá vỡ", () => {
  it("SAB: dòng mức giá ghi 'Giá đóng phiên phá vỡ 44.900', thanh cảnh báo ghi 'Biên hôm nay' — không còn hai chữ 'Phá vỡ'", () => {
    const m = renamePringLevels(model());
    expect(m.levels[0]).toEqual({ label: LEVEL_BREAKOUT_CLOSE, kind: "pivot", price: 44_900 });
    expect(ROLE_LABEL.breakout).toBe(LEVEL_EDGE_TODAY);
    expect(m.levels.map((l) => l.label)).not.toContain("Phá vỡ");
    expect(ROLE_LABEL.breakout).not.toMatch(/Phá vỡ/);
  });

  it("mô hình chưa phá vỡ: 'Mức phá vỡ' (đường biên tới hôm nay) -> 'Biên hôm nay', cùng tên với thanh cảnh báo", () => {
    const m = renamePringLevels(model({ status: "FORMING", levels: [{ label: "Mức phá vỡ", kind: "pivot", price: 43_516 }] }));
    expect(m.levels[0].label).toBe(LEVEL_EDGE_TODAY);
  });

  it("chỉ đổi tên: giá, kind, thứ tự, độ chuẩn hình giữ nguyên; nguồn khác (CAN SLIM) không đổi", () => {
    const before = model(), after = renamePringLevels(before);
    expect(after.levels.map((l) => [l.kind, l.price])).toEqual(before.levels.map((l) => [l.kind, l.price]));
    expect(shapeScore(after)).toEqual(shapeScore(before));
    const cup = model({ source: "camslim", levels: [{ label: "Phá vỡ", kind: "pivot", price: 10 }] });
    expect(renamePringLevels(cup)).toBe(cup);
    const doc = { symbol: "SAB", models: [before, cup] } as unknown as PatternNotesDoc;
    expect(renameNoteLevels(doc).models.map((x) => x.levels[0].label)).toEqual([LEVEL_BREAKOUT_CLOSE, "Phá vỡ"]);
  });
});
