// T-238: nhãn lớp phủ né nhãn Cao / Thấp và bảng kết quả nằm trên chart (kiểm production 26/12/2026: FPT khung Ngày).
import { describe, expect, it } from "vitest";
import { HighLowPrimitive } from "./HighLowPrimitive";
import { Renderer, type OverlayPrimitive } from "./OverlayPrimitive";
import { placeLabels, type LabelBlock, type LabelBox, type SceneItem } from "./scene";

const W = 400, H = 300;
const text = (o: Partial<LabelBox> = {}): LabelBox => ({ x: 20, y: 100, w: 60, h: 10, text: "N2", color: "#fff", priority: 70, ...o });
const left = (y: number, o: Partial<LabelBox> = {}): LabelBox => ({ x: 206, y: y + 8, w: 90, h: 16, text: "Đáy 52T", color: "#fff", priority: 93, tag: { fill: "#000", tip: "left" }, tipX: 200, tipY: y, ...o });
const up = (x: number, y: number, o: Partial<LabelBox> = {}): LabelBox => ({ x: x - 16, y: y + 22, w: 32, h: 16, text: "LCP", color: "#fff", priority: 92, tag: { fill: "#000", tip: "up" }, tipX: x, tipY: y, ...o });
const clear = (l: LabelBox, b: LabelBlock) => l.x >= b.x1 || l.x + l.w <= b.x0 || l.y <= b.y0 || l.y - l.h >= b.y1;
const table: LabelBlock = { x0: 8, y0: 80, x1: 150, y1: 106, solid: true };

describe("placeLabels — vùng phải né", () => {
  it("không có vùng né: kết quả y như cũ, kể cả nhãn chồng nhau", () => {
    const c = [text(), text({ x: 40, text: "HV", priority: 90 }), left(150), up(300, 40)];
    expect(placeLabels(c, W, H, 12, [])).toEqual(placeLabels(c, W, H, 12));
  });
  it("vùng né ở xa: nhãn đứng nguyên", () => expect(placeLabels([text(), left(150)], W, H, 12, [{ x0: 300, y0: 200, x1: 390, y1: 290, solid: true }]).map((l) => l.y)).toEqual([158, 100]));
  it("thẻ Đáy 52T né nhãn Thấp cùng giá, thân không rời mũi quá một phần tư chiều cao", () => {
    const low: LabelBlock = { x0: 170, y0: 143, x1: 250, y1: 157 }, [l] = placeLabels([left(150)], W, H, 12, [low]);
    expect(clear(l, low)).toBe(true);
    expect([l.tipX, l.tipY]).toEqual([200, 150]);
    expect(Math.abs(l.y - 158)).toBeLessThanOrEqual(20);
  });
  it("nhãn nền dưới bảng thu gọn: dời ra mép gần nhất, không mất", () => {
    const [l] = placeLabels([text()], W, H, 12, [table]);
    expect(l.text).toBe("N2");
    expect(clear(l, table)).toBe(true);
    expect(l.y).toBe(117);
  });
  it("bảng mở che sâu: không có chỗ gần thì bỏ, không vẽ xuống dưới bảng", () => expect(placeLabels([text({ y: 160 })], W, H, 12, [{ ...table, y1: 250 }])).toEqual([]));
  it("thẻ LCP có mũi nằm dưới bảng: bỏ hẳn, không để thẻ thò ra chỉ vào chỗ không thấy", () => expect(placeLabels([up(60, 95)], W, H, 12, [table])).toEqual([]));
  it("vùng chữ trong suốt mà không có chỗ né: giữ nhãn như cũ", () => {
    const wall: LabelBlock[] = [0, 1, 2, 3, 4, 5].map((i) => ({ x0: 0, y0: 40 + i * 20, x1: 300, y1: 59 + i * 20 }));
    expect(placeLabels([text()], W, H, 12, wall)[0].y).toBe(100);
  });
  it("nhãn phải dời lấn nhãn khác: nhãn kia cũng được dời, không mất; vốn đã chồng từ trước thì vẫn bỏ", () => {
    const cao: LabelBlock = { x0: 10, y0: 92, x1: 100, y1: 106 }, first = text({ priority: 98 });
    const got = placeLabels([first, text({ y: 88, text: "Pivot", priority: 95 })], W, H, 12, [cao]);
    expect(got.map((l) => l.text)).toEqual(["N2", "Pivot"]);
    expect(got.every((l) => clear(l, cao))).toBe(true);
    expect(placeLabels([first, text({ y: 97, text: "Pivot", priority: 95 })], W, H, 12, [cao]).map((l) => l.text)).toEqual(["N2"]);
  });
});

function render(keepClear: boolean, blocks: LabelBlock[]) {
  const items: SceneItem[] = [{ kind: "text", t: "2026-12-05", price: 200, label: { text: "N2", color: "#fff", priority: 70 } }];
  const drawn: { text: string; y: number }[] = [], hidden: number[] = [];
  const owner = { scene: { items, labelBudget: 50, ...(keepClear ? { keepClear } : {}) }, x: () => 50, y: (p: number) => 300 - p, xAt: () => null, probe: () => null, blocks: () => blocks, onRendered: (_a: number, _b: number, _c: unknown, h: number) => hidden.push(h) } as unknown as OverlayPrimitive;
  const ctx = new Proxy({ fillText: (t: string, _x: number, y: number) => drawn.push({ text: t, y }), measureText: () => ({ width: 10 }) } as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => undefined), set: () => true });
  new Renderer(owner).draw({ useMediaCoordinateSpace: (f: (s: unknown) => void) => f({ context: ctx, mediaSize: { width: W, height: H } }) } as never);
  return { drawn, hidden };
}
describe("Renderer — keepClear", () => {
  const cover: LabelBlock = { x0: 8, y0: 20, x1: 150, y1: 280, solid: true };
  it("scene không bật keepClear: không hỏi vùng né, lớp khác vẽ như cũ", () => expect(render(false, [cover]).drawn).toEqual(render(false, []).drawn));
  it("nhãn bỏ vì bảng che không làm đổi số 'nhãn ẩn' ở chú giải (chú giải dài ra đẩy bảng -> nháy)", () => {
    const r = render(true, [cover]);
    expect(r.drawn).toEqual([]);
    expect(r.hidden).toEqual([0]);
  });
});

describe("HighLowPrimitive — vị trí dùng chung", () => {
  const ctx = (log: string[]) => new Proxy({ fillText: (t: string, x: number, y: number) => log.push(`${t}@${x},${y}`), fillRect: () => log.push("nền"), measureText: () => ({ width: 60 }) } as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : () => undefined), set: () => true }) as unknown as CanvasRenderingContext2D;
  const make = () => {
    const h = new HighLowPrimitive(), xs = [50, 200, 380];
    h.attached({ chart: { timeScale: () => ({ getVisibleLogicalRange: () => ({ from: 0, to: 2 }), timeToCoordinate: (t: number) => xs[t] }) }, series: { priceToCoordinate: (p: number) => 300 - p }, requestUpdate: () => undefined } as never);
    h.setBars([{ time: 0 as never, high: 90, low: 50 }, { time: 1 as never, high: 100, low: 80 }, { time: 2 as never, high: 95, low: 40 }], String);
    return h;
  };
  const paint = (h: HighLowPrimitive) => { const log: string[] = []; (h.paneViews()[0].renderer() as { draw(t: unknown): void }).draw({ useMediaCoordinateSpace: (f: (s: unknown) => void) => f({ context: ctx(log), mediaSize: { width: W, height: H } }) }); return log; };
  it("chữ vẽ đúng chỗ cũ: phải nến 23px, sát mép phải thì lật sang trái", () => expect(paint(make())).toEqual(["Cao 100@223,200", "Thấp 40@297,260"]));
  it("vùng báo cho lớp khác bao trọn chữ và nét dẫn", () => expect(make().blocks(ctx([]), W)).toEqual([{ x0: 204, x1: 283, y0: 193, y1: 207 }, { x0: 297, x1: 376, y0: 253, y1: 267 }]));
  it("nền mờ sau chữ chỉ khi được bật", () => { const h = make(); h.plate = true; expect(paint(h).filter((x) => x === "nền")).toHaveLength(2); });
});
