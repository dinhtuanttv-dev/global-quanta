// SN5-A (16/12/2026): nhãn điểm của "poly" (halo) phải đi theo đúng điểm khi có điểm không chiếu được lên chart
// (VD điểm trước nến đầu). Trước đây nhãn tra theo chỉ số SAU khi lọc -> lệch một vị trí (GPT T-029).
import { describe, expect, it } from "vitest";
import { Renderer, type OverlayPrimitive } from "./OverlayPrimitive";
import type { SceneItem } from "./scene";

function drawn(items: SceneItem[], missing: string) {
  const x = (d: string) => (d === missing ? null : Number(d.slice(-2)) * 10), y = (p: number) => 200 - p;
  const owner = {
    scene: { items, labelBudget: 50 }, x, y, xAt: () => null, probe: () => null,
    pt: (p: { t: string; price: number }) => { const px = x(p.t); return px === null ? null : ([px, y(p.price)] as [number, number]); },
  } as unknown as OverlayPrimitive;
  const texts: { text: string; x: number }[] = [];
  const ctx = new Proxy({ fillText: (text: string, x: number) => texts.push({ text, x }), measureText: () => ({ width: 10 }) } as Record<string, unknown>,
    { get: (t, k) => (k in t ? t[k as string] : () => undefined), set: () => true });
  new Renderer(owner).draw({ useMediaCoordinateSpace: (f: (s: { context: unknown; mediaSize: { width: number; height: number } }) => void) => f({ context: ctx, mediaSize: { width: 1000, height: 400 } }) } as never);
  return texts;
}

describe("OverlayPrimitive — nhãn điểm theo cặp", () => {
  it("điểm B không chiếu được: C vẫn mang nhãn C, đúng vị trí của C", () => {
    const items: SceneItem[] = [{ kind: "poly", points: [{ t: "2026-12-01", price: 100 }, { t: "2026-12-02", price: 90 }, { t: "2026-12-03", price: 95 }],
      color: "#fff", width: 0, nodeLabels: ["A", "B", "C"], nodeStyle: "halo" }];
    const t = drawn(items, "2026-12-02");
    expect(t.map((x) => x.text)).toEqual(["A", "C"]);
    expect(t.find((x) => x.text === "C")!.x).toBe(30);
  });

  // T-333: kiểu "plain" và vòng tròn trước đây còn tra nhãn theo chỉ số sau khi lọc.
  it.each(["plain", "circle"] as const)("kiểu %s: điểm B không chiếu được thì C vẫn mang nhãn C", (nodeStyle) => {
    const items: SceneItem[] = [{ kind: "poly", points: [{ t: "2026-12-01", price: 100 }, { t: "2026-12-02", price: 90 }, { t: "2026-12-03", price: 95 }],
      color: "#fff", width: 0, nodeLabels: ["A", "B", "C"], nodeStyle }];
    const t = drawn(items, "2026-12-02");
    expect(t.map((x) => x.text)).toEqual(["A", "C"]);
    expect(t.find((x) => x.text === "C")!.x).toBe(30);
  });
});
describe("vòng có số (thang 4 bước, T-258)", () => {
  it("số nằm giữa vòng; vòng thường không vẽ thêm chữ nào", () => {
    const ring = { kind: "ring", t: "2026-12-04", price: 100, color: "#fff", r: 8 } as const;
    expect(drawn([{ ...ring, num: "2" }], "")).toEqual([{ text: "2", x: 40 }]);
    expect(drawn([ring], "")).toEqual([]);
  });
});
