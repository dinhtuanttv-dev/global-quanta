// SN5-A (16/12/2026, docs/smartnote-coverage): Smart Note vẽ lên chart / hình "Trên mã" giống bảng chi tiết của bộ lọc.
// Mỗi ca lỗi trên mã trước SN5-A.
import { describe, expect, it } from "vitest";
import fixtures from "../cupHandle/cupFixtures.json";
import type { NoteBar, NoteModel } from "../../../hooks/usePatternNotes";
import type { CompactBar } from "../../../hooks/usePatterns";
import { actualSketch, noteSceneItems, notePrimitives } from "./noteScene";
import { cupHandleSceneItems } from "../chart/cupHandleScene";

const day = (i: number) => new Date(Date.UTC(2026, 8, 1) + i * 86_400_000).toISOString().slice(0, 10);
const bars: NoteBar[] = Array.from({ length: 120 }, (_, i) => [day(i), 100, 111, 87, 100, 1000]);
const vcp: NoteModel = {
  id: "sepa:VCP:x", source: "sepa", sourceLabel: "SEPA Minervini", template: "VCP", title: "VCP", family: "SEPA", timeframe: "D", dir: "bull",
  status: "BREAKOUT", statusLabel: "", score: 80, window: { from: day(0), to: day(85) }, connect: false,
  points: [{ label: "Đỉnh T1", date: day(0), price: 110 }, { label: "Đáy T1", date: day(30), price: 88 }, { label: "Đỉnh T2", date: day(49), price: 101 }, { label: "Đáy T2", date: day(65), price: 93 }],
  lines: [{ label: "T1 −20%", a: { date: day(0), price: 110 }, b: { date: day(30), price: 88 } }, { label: "T2 −8%", a: { date: day(49), price: 101 }, b: { date: day(65), price: 93 } }],
  zones: [{ label: "Vùng mua (pivot → +5%)", from: day(80), to: null, low: 100, high: 105 }],
  levels: [{ label: "Dừng lỗ", kind: "stop", price: 96 }], ratios: [], checks: [], plan: null, evidence: null,
};

describe("SEPA VCP trên chart như SepaSketch", () => {
  it("không nối đáy T1 → đỉnh T2: chỉ 2 đoạn đỉnh → đáy, không có đường gấp khúc qua mọi điểm", () => {
    const items = noteSceneItems(vcp);
    expect(items.filter((i) => i.kind === "poly" && (i.width ?? 1.5) > 0)).toHaveLength(0);
    const segs = items.filter((i) => i.kind === "segment") as Extract<(typeof items)[number], { kind: "segment" }>[];
    expect(segs.map((s) => [s.a.t, s.b.t])).toEqual([[day(0), day(30)], [day(49), day(65)]]);
    expect(segs[0].dash).toEqual([5, 3]);
    expect(segs[1].dash).toBeUndefined();
  });
  it("nhãn Tk −x% ở đáy nhịp", () => {
    const items = noteSceneItems(vcp);
    const t = items.filter((i) => i.kind === "text") as Extract<(typeof items)[number], { kind: "text" }>[];
    expect(t.map((x) => [x.label.text, x.t, x.price])).toEqual([["T1 −20%", day(30), 88], ["T2 −8%", day(65), 93]]);
  });
  it("Lưu thành hình vẽ không tạo nét gấp khúc nối các nhịp", () => {
    expect(notePrimitives(vcp, day(119)).filter((p) => p.toolType === "shape" && (p as { kind?: string }).kind === "brush")).toHaveLength(0);
  });
});

describe("Mức tham chiếu (POC / VAH / biên range)", () => {
  it("vẽ được mức loại ref", () => {
    const items = noteSceneItems({ ...vcp, levels: [{ label: "POC 60 phiên", kind: "ref", price: 95 }] });
    expect(items.some((i) => i.kind === "hline" && i.price === 95)).toBe(true);
  });
});

describe("Hình nhỏ 'Trên mã'", () => {
  it("cửa sổ phủ cả hai đầu mọi đoạn (đoạn kết thúc sau window.to không vượt khung)", () => {
    const m: NoteModel = { ...vcp, window: { from: day(40), to: day(50) }, points: [], zones: [], lines: [{ label: "x", a: { date: day(10), price: 100 }, b: { date: day(90), price: 95 } }] };
    const s = actualSketch(m, bars)!;
    for (const [a, , c] of s.lines) { expect(a).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
    expect(s.connect).toBe(false);
  });
});

describe("Cốc tay cầm v2 trên chart như CupHandleSketch", () => {
  const bo = fixtures.breakout as unknown as { note: NoteModel; bars: CompactBar[] };
  const cup = bo.note.cup!, dates = bo.bars.map((b) => b[0]);
  const draw = () => cupHandleSceneItems(cup, dates, { stop: bo.note.plan!.stop, target: bo.note.plan!.target, buyZoneTop: null });
  it("có đường giữa tay cầm", () => {
    expect(draw().some((i) => i.kind === "hline" && i.price === cup.handleMid)).toBe(true);
  });
  it("cắt lỗ luôn vẽ, kể cả khi cách đáy tay cầm < 0,3%", () => {
    expect(Math.abs(bo.note.plan!.stop! - cup.handleLow!.price) / bo.note.plan!.stop!).toBeLessThan(0.003);
    expect(draw().some((i) => i.kind === "hline" && i.price === bo.note.plan!.stop)).toBe(true);
  });
  it("vùng mua pivot → +5% khi kế hoạch không có buyZoneTop", () => {
    const z = draw().find((i) => i.kind === "zone") as { bottom: number; top: number } | undefined;
    expect(z && [z.bottom, z.top]).toEqual([cup.pivot, cup.pivot * 1.05]);
  });
});
