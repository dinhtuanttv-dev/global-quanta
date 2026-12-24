// T-231 (FEATURE_PSV2_EW): lớp Pring trên chart (P5 + Pring Insight "Hiện trên chart") đổi nhãn Đỉnh/Đáy sang đếm sóng Elliott
// khi mẫu khớp luật; tắt hoặc không khớp -> y như main.
import { describe, expect, it } from "vitest";
import { pringSceneItems, pringShapeWaves, type PringInsightShape, type PringScenePattern } from "./pringScene";
import { insightDetailSceneItems } from "./pringInsightDetail";
import { buildScene } from "./buildScene";
import { DEFAULT_LAYER_STATE } from "../LayerManager";
import type { SceneItem } from "./scene";

const D = Array.from({ length: 30 }, (_, k) => new Date(Date.UTC(2026, 8, 1 + k)).toISOString().slice(0, 10));
const bars = D.map((date, i) => ({ date, open: 90, high: 101 + (i % 3), low: 79 - (i % 3), close: 90, volume: 1 }));
const NAMES = ["Đỉnh 1", "Đáy 1", "Đỉnh 2", "Đáy 2", "Đỉnh 3", "Đáy 3"];
// Tam giác đối xứng thu hẹp chuẩn (ảnh 55, tăng): 0·A·B·C·D·E.
const tri = (prices: number[], extra: Partial<PringScenePattern> = {}): PringScenePattern => ({
  type: "SYM_TRIANGLE", label: "Tam giác đối xứng", dir: "bull", stateLabel: "Phá vỡ đã xác nhận", startDate: D[0], endDate: D[20],
  family: "triangle", role: "continuation",
  points: prices.map((price, k) => ({ name: NAMES[k], i: k * 4, date: D[k * 4], price })),
  lines: [{ name: "Biên trên", p0: 100, p1: 91, d0: D[0], d1: D[16] }, { name: "Biên dưới", p0: 80, p1: 87, d0: D[4], d1: D[20] }],
  breakout: { date: D[22], price: 95 }, failLevel: 88, targets: [107], ...extra,
});
const GOOD = [100, 80, 95, 84, 91, 87];
const BAD = [100, 80, 95, 70, 91, 87]; // C (70) vượt điểm đầu A (80) -> không thu hẹp

const poly = (items: SceneItem[]) => items.find((x) => x.kind === "poly" && !!x.nodeLabels) as Extract<SceneItem, { kind: "poly" }> | undefined;

describe("pringShapeWaves", () => {
  it("điểm thiếu chỉ số nến (Pring Insight) -> dùng số ngày, vẫn đếm được", () => {
    const p = tri(GOOD);
    const noI = { ...p, points: p.points.map(({ i: _i, ...x }) => x) };
    const w = pringShapeWaves(noI, "D");
    expect(w).not.toBeNull();
    expect(w!.waves.tag).toBe("TR");
    expect([...w!.byDate.values()]).toEqual(["", "A", "B", "C", "D", "E"]);
  });
  it("khung tuần -> ký hiệu bậc (A)", () => {
    expect([...pringShapeWaves(tri(GOOD, { timeframe: "W" }), "W")!.byDate.values()]).toEqual(["", "(A)", "(B)", "(C)", "(D)", "(E)"]);
  });
});

describe("lớp P5 Mô hình giá (Pring) — nhãn sóng", () => {
  it("waves: nhãn A–E thay Đỉnh/Đáy, tiêu đề có Elliott, thêm mức vô hiệu đếm sóng", () => {
    const it = pringSceneItems(bars, [tri(GOOD)], { waves: true, timeframe: "D" });
    expect(poly(it)!.nodeLabels).toEqual(["", "A", "B", "C", "D", "E"]);
    expect(poly(it)!.label!.text).toContain("Elliott: Tam giác thu hẹp");
    const inv = it.filter((x) => x.kind === "hline" && x.label?.text.startsWith("Vô hiệu đếm sóng"));
    expect(inv).toHaveLength(1);
    expect(inv[0].kind === "hline" && inv[0].price).toBe(87);
  });
  it("không truyền waves -> y như main (Đỉnh/Đáy, không mức Elliott)", () => {
    const it = pringSceneItems(bars, [tri(GOOD)]);
    expect(poly(it)!.nodeLabels).toEqual(NAMES);
    expect(poly(it)!.label!.text).not.toContain("Elliott");
    expect(it.some((x) => x.kind === "hline" && x.label?.text.startsWith("Vô hiệu đếm sóng"))).toBe(false);
  });
  it("mẫu không khớp luật -> giữ Đỉnh/Đáy dù bật waves", () => {
    const it = pringSceneItems(bars, [tri(BAD)], { waves: true, timeframe: "D" });
    expect(poly(it)!.nodeLabels).toEqual(NAMES);
    expect(poly(it)!.label!.text).not.toContain("Elliott");
  });
  it("buildScene: pringWaves truyền tới lớp; không truyền -> như main", () => {
    const base = { bars, smc: { obs: [], fvgs: [], liquidity: [], bos: [], choch: [], sweeps: [], premiumDiscount: null } as never, wyckoff: null, primitives: [], draft: null, elliottDraft: [], fibExtension: false, highlight: null, pring: [tri(GOOD)], layers: { ...DEFAULT_LAYER_STATE, pring: true } };
    expect(poly(buildScene({ ...base, pringWaves: { timeframe: "D" } }).items)!.nodeLabels).toEqual(["", "A", "B", "C", "D", "E"]);
    expect(poly(buildScene(base).items)!.nodeLabels).toEqual(NAMES);
  });
});

describe("Pring Insight (Hiện trên chart) — nhãn sóng", () => {
  const shape = (prices: number[]): PringInsightShape => ({
    ...tri(prices), role: "continuation", key: "k", kind: "confirmed", levelNow: 90, distancePct: null, invalidation: null, apexBarsAhead: null, apexDate: D[26],
    confirmDate: D[23], outcome: null,
  });
  it("waves: nhãn A–E, tên mô hình có Elliott, đỉnh tam giác ghi Hội tụ, có mức vô hiệu đếm sóng", () => {
    const r = insightDetailSceneItems(bars, shape(GOOD), { waves: true, timeframe: "D" });
    expect(poly(r.items)!.nodeLabels).toEqual(["", "A", "B", "C", "D", "E"]);
    expect(r.items.some((x) => x.kind === "text" && x.label?.text.includes("Elliott: Tam giác thu hẹp"))).toBe(true);
    expect(r.items.some((x) => x.kind === "ring" && x.label?.text === "Hội tụ")).toBe(true);
    expect(r.items.some((x) => x.kind === "text" && x.label?.text.startsWith("Vô hiệu đếm sóng"))).toBe(true);
  });
  it("không truyền waves -> y như main", () => {
    const r = insightDetailSceneItems(bars, shape(GOOD));
    expect(poly(r.items)!.nodeLabels).toEqual(NAMES);
    expect(r.items.some((x) => x.kind === "ring" && x.label?.text === "Đỉnh")).toBe(true);
    expect(r.items.some((x) => (x.kind === "text" || x.kind === "hline") && x.label?.text.includes("Elliott"))).toBe(false);
  });
  it("mẫu không khớp -> Đỉnh/Đáy", () => {
    expect(poly(insightDetailSceneItems(bars, shape(BAD), { waves: true, timeframe: "D" }).items)!.nodeLabels).toEqual(NAMES);
  });
});
