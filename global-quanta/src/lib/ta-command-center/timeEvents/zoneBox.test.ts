import { describe, expect, it } from "vitest";
import { paintZone } from "./lanes";

/** Canvas giả: chỉ ghi lại chữ, ô tô và ô viền. */
function draw(v2: boolean) {
  const texts: string[] = [], fills: number[][] = [], strokes: number[][] = [];
  const c = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : k === "fillText" ? (t: string) => texts.push(t) : k === "fillRect" ? (...a: number[]) => fills.push(a) : k === "strokeRect" ? (...a: number[]) => strokes.push(a) : k === "measureText" ? (t: string) => ({ width: t.length * 6 }) : () => {}) });
  paintZone(c as unknown as Parameters<typeof paintZone>[0], 800, { a: 1, b: 3, from: 0, lo: 54000, hi: 59000, pivot: 56100, stop: 53500 }, (p) => p * 100, (v) => (60000 - v) / 10, v2);
  return { texts, fills, strokes };
}

describe("T-324: ô vùng giá trên biểu đồ", () => {
  it("bản v2: ô tô mờ không viền, chỉ ghi 'Vùng giá'", () => {
    const r = draw(true);
    expect(r.texts[0]).toBe("Vùng giá");
    expect(r.texts.join(" ")).not.toMatch(/thăm dò|không đạt/);
    expect(r.strokes).toEqual([]);
    expect(r.fills).toContainEqual([100, 100, 200, 500]);
    expect(r.texts).toHaveLength(3); // tên vùng, điểm phá vỡ, đáy nền
  });
  it("bản cũ (cờ tắt) giữ nguyên viền đứt và nhãn cũ", () => {
    const r = draw(false);
    expect(r.texts[0]).toBe("Vùng xem xét · thăm dò");
    expect(r.strokes).toEqual([[100, 100, 200, 500]]);
  });
});
