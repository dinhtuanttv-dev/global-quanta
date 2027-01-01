// Thẻ nhãn có mũi (LabelTag), nhãn giữa đường, ring.dy: trường tuỳ chọn của bộ vẽ chung. Không dùng thì cách vẽ và cách lược nhãn y như cũ.
import { describe, expect, it } from "vitest";
import { OverlayPrimitive } from "./OverlayPrimitive";
import { placeLabels, type LabelBox, type SceneItem } from "./scene";

const box = (o: Partial<LabelBox>): LabelBox => ({ x: 100, y: 100, w: 60, h: 16, text: "a", color: "#fff", priority: 1, ...o });
describe("placeLabels với thẻ có mũi", () => {
  it("thẻ mũi trái chạm nhãn ưu tiên cao hơn: dời thân, mũi giữ nguyên chỗ", () => {
    const got = placeLabels([box({ priority: 9, text: "trên" }), box({ y: 104, text: "thẻ", tag: { fill: "#000", tip: "left" }, tipX: 94, tipY: 96 })], 400, 300, 12), t = got.find((l) => l.text === "thẻ")!;
    expect(got).toHaveLength(2);
    expect(Math.abs(t.y - 104)).toBeLessThanOrEqual(16);
    expect([t.tipX, t.tipY]).toEqual([94, 96]);
  });
  it("thẻ mũi lên chỉ dời xuống; hết chỗ thì bỏ như nhãn thường", () => {
    const up = box({ y: 110, text: "thẻ", tag: { fill: "#000", tip: "up" }, tipX: 130, tipY: 88 });
    expect(placeLabels([box({ priority: 9 }), up], 400, 300, 12).find((l) => l.text === "thẻ")!.y).toBeGreaterThan(110);
    expect(placeLabels([box({ priority: 9, y: 100 }), box({ priority: 8, y: 116 }), box({ priority: 7, y: 132 }), box({ priority: 6, y: 148 }), up], 400, 150, 12).some((l) => l.text === "thẻ")).toBe(false);
  });
  it("nhãn thường chạm nhau: vẫn bỏ nhãn ưu tiên thấp, không dời", () => expect(placeLabels([box({ priority: 9, text: "x" }), box({ y: 104 })], 400, 300, 12).map((l) => l.text)).toEqual(["x"]));
});

function draw(items: SceneItem[]) {
  const calls: [string, ...number[]][] = [], ctx = new Proxy({}, { get: (_t, k) => (k === "measureText" ? (s: string) => ({ width: s.length * 5 }) : k === "roundRect" ? undefined : (...a: unknown[]) => { calls.push([`${String(k)}${k === "fillText" ? `:${String(a[0])}` : ""}`, ...a.filter((x): x is number => typeof x === "number")]); }), set: () => true });
  const o = new OverlayPrimitive() as unknown as { attached: (p: unknown) => void; setDates: (d: string[]) => void; setScene: (s: unknown) => void; paneViews: () => { renderer: () => { draw: (t: unknown) => void } }[] };
  const at: Record<string, number> = {}; let k = 0;
  o.attached({ chart: { timeScale: () => ({ timeToCoordinate: (t: unknown) => (at[String(t)] ??= [40, 240][k++ % 2]), coordinateToLogical: (x: number) => x, logicalToCoordinate: (x: number) => x }) }, series: { priceToCoordinate: (p: number) => p }, requestUpdate: () => {} });
  o.setDates(["2026-01-05", "2026-01-06"]); o.setScene({ items });
  o.paneViews()[0].renderer().draw({ useMediaCoordinateSpace: (cb: (s: unknown) => void) => cb({ context: ctx, mediaSize: { width: 300, height: 200 } }) });
  return calls;
}
it("nhãn giữa đường: tâm chữ trùng tâm phần đường đang thấy", () => {
  const c = draw([{ kind: "hline", t1: "2026-01-05", t2: "2026-01-06", price: 100, color: "#fff", labelAlign: "center", label: { text: "Nền 1", color: "#fff", priority: 1 } }]).find((x) => x[0] === "fillText:Nền 1")!;
  expect(Math.abs(c[1] + 25 / 2 - 140)).toBeLessThan(4);
});
it("ring.dy dời vòng theo px; không có dy thì đúng giá", () => {
  const y = (dy?: number) => draw([{ kind: "ring", t: "2026-01-05", price: 50, color: "#fff", ...(dy == null ? {} : { dy }) }]).find((x) => x[0] === "arc")![2];
  expect([y(), y(12)]).toEqual([50, 62]);
});
it("EW-56: cột nhãn sóng vẽ giữa nến, ngoặc theo bậc", () => {
  const c = draw([{ kind: "pivots", t: "2026-01-05", side: "H", price: 100, rows: [{ text: "3", frame: "paren", color: "#fff", rank: 3, size: 12 }] }]).find((x) => x[0] === "fillText:(3)");
  expect(c).toBeDefined();
  expect(Math.abs(Number(c![1]) - 40)).toBeLessThanOrEqual(1);
});
