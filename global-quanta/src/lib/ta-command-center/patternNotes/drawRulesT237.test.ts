// T-237 F6 — hình vẽ Smart Note: vòng "Đỉnh tam giác" ở giao điểm hai biên, mô hình vừa phá vỡ không mang dừng lỗ lệnh chờ,
// mô hình tuần không nằm lại trên chart ngày khi đổi khung.
import { describe, expect, it } from "vitest";
import type { NoteModel } from "../../../hooks/usePatternNotes";
import { apexPriceAt } from "../patterns/apex";
import { day, pattern } from "../patterns/fixtures";
import { patternFullSceneItems } from "../chart/patternFullScene";
import { drawnFitsTimeframe, dropPendingStop, renameNoteLevels } from "./levelLabels";
import { shapeScore } from "./shapeScore";

// Tam giác đối xứng: biên trên 110 -> 106 (nến 0 -> 39), biên dưới 90 -> 94; hai đường gặp nhau ở nến 97,5 (giá 100).
const lines = [
  { name: "Biên trên", i0: 0, p0: 110, i1: 39, p1: 106, d0: day(0), d1: day(39) },
  { name: "Biên dưới", i0: 0, p0: 90, i1: 39, p1: 94, d0: day(0), d1: day(39) },
];

describe("T-237 F6 vòng Đỉnh tam giác", () => {
  it("apexPriceAt: trung bình hai biên tại chỉ số đỉnh; thiếu biên -> null", () => {
    const at = new Map(lines.flatMap((l) => [[l.d0, l.i0], [l.d1, l.i1]] as [string, number][]));
    expect(apexPriceAt(lines, (d) => at.get(d), 97.5)).toBeCloseTo(100, 6);
    expect(apexPriceAt(lines.slice(0, 1), (d) => at.get(d), 97.5)).toBeNull();
  });
  it("chart: vòng đặt ở giao điểm hai biên (≈100), không ở biên phá vỡ hôm nay (levelNow 104)", () => {
    const dates = Array.from({ length: 60 }, (_, i) => day(i));
    // đỉnh ở nến 50 (trong 60 nến) -> giá hai biên tại 50: trên 110 − 4·50/39, dưới 90 + 4·50/39 -> trung bình 100
    const items = patternFullSceneItems(pattern({ lines, apexDate: day(50), levelNow: 104 }), dates);
    const ring = items.find((x) => x.kind === "ring" && "label" in x && x.label?.text === "Đỉnh tam giác");
    expect(ring && "price" in ring ? ring.price : null).toBeCloseTo(100, 6);
  });
});

const model = (over: Partial<NoteModel> = {}): NoteModel => ({
  id: "patterns:D:SYM_TRIANGLE:2026-01-05", source: "patterns", sourceLabel: "Pattern Scanner v2", template: "SYM_TRIANGLE", title: "Tam giác đối xứng",
  family: "Tam giác", timeframe: "D", dir: "bull", status: "BREAKOUT", statusLabel: "Vừa phá vỡ (chờ giữ 2 thanh)", score: 70,
  window: { from: day(0), to: day(39) }, points: [], lines: [], zones: [], ratios: [], checks: [], evidence: "EXPERIMENTAL",
  asOf: day(40), priceBasis: "ADJ", stale: false,
  levels: [{ label: "Phá vỡ", kind: "pivot", price: 106.5 }, { label: "Vô hiệu", kind: "invalid", price: 95 }, { label: "Dừng lỗ", kind: "stop", price: 100.2 }],
  plan: { entry: 106.8, stop: 100.2, target: 118, rr: 1.7 },
  ...over,
} as NoteModel);

describe("T-237 F6 mô hình Vừa phá vỡ", () => {
  it("bỏ 'Dừng lỗ' của kế hoạch lệnh chờ khỏi thẻ; giữ plan nên độ chuẩn hình không đổi", () => {
    const m = model(), d = dropPendingStop(m);
    expect(d.levels.map((l) => l.kind)).toEqual(["pivot", "invalid"]);
    expect(d.plan).toEqual(m.plan);
    expect(shapeScore(d)).toEqual(shapeScore(m));
  });
  it("đã xác nhận / nguồn khác giữ nguyên; renameNoteLevels áp cả hai bước", () => {
    const conf = model({ status: "CONFIRMED" });
    expect(dropPendingStop(conf)).toBe(conf);
    const cup = model({ source: "camslim" });
    expect(dropPendingStop(cup)).toBe(cup);
    const out = renameNoteLevels({ models: [model()] } as never).models[0];
    expect(out.levels.map((l) => l.label)).toEqual(["Giá đóng phiên phá vỡ", "Vô hiệu"]);
  });
});

describe("T-237 F6 mô hình đang vẽ khác khung chart", () => {
  it("tuần trên chart ngày -> không hợp; đúng khung / chưa vẽ / nguồn khung khác -> giữ", () => {
    expect(drawnFitsTimeframe({ timeframe: "W" }, "D")).toBe(false);
    expect(drawnFitsTimeframe({ timeframe: "D" }, "W")).toBe(false);
    expect(drawnFitsTimeframe({ timeframe: "W" }, "W")).toBe(true);
    expect(drawnFitsTimeframe(null, "D")).toBe(true);
  });
});
