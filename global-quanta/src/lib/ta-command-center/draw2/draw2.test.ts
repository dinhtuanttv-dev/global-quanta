// T-249 — bộ thao tác vẽ mới (engine), điểm kéo, bám giá, nét trắng sáng ở tâm. Toạ độ giả: 10px mỗi nến, 2px mỗi đơn vị giá.
import { beforeEach, describe, expect, it } from "vitest";
import { DrawingManager, buildFibLevels, type DrawnPrimitive } from "../DrawingManager";
import { SHAPE_KINDS, SHAPE_SPEC } from "../drawing/shapes";
import { DrawEngine, V2_TOOLS, clicksOf, type PointerIn, type V2Tool } from "./engine";
import { handlesOf } from "./handles";
import { lineCheck, lineCheckText } from "./insight";
import { litPasses, parseColor, penPasses, tagBox } from "./lit";
import { buildDrawScene, primitiveItems } from "./scene";
import type { SnapBar, SnapMode } from "./snap";

const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const bars: SnapBar[] = Array.from({ length: 80 }, (_, i) => { const c = 100 + Math.sin(i / 5) * 12; return { date: day(i), open: c - 1, high: c + 3, low: c - 4, close: c }; });
const X = (i: number) => i * 10, Y = (p: number) => (200 - p) * 2;
const idx = (d: string) => bars.findIndex((b) => b.date === d);

let dm: DrawingManager, sel: string | null, snap: SnapMode, locks: boolean[], eng: DrawEngine;
beforeEach(() => {
  dm = new DrawingManager(); sel = null; snap = "off"; locks = [];
  eng = new DrawEngine({
    toPx: (p) => { const i = idx(p.date); return i < 0 ? null : { x: X(i), y: Y(p.price) }; },
    toDomain: (x, y) => ({ date: bars[Math.max(0, Math.min(79, Math.round(x / 10)))].date, price: 200 - y / 2 }),
    bars: () => bars, dates: () => bars.map((b) => b.date), size: () => ({ width: 800, height: 400 }), primitives: () => dm.getPrimitives(), selectedId: () => sel, snapMode: () => snap,
    commit: (tool, pts) => {
      if (tool === "trendline" || tool === "rectangle" || tool === "fibonacci") { dm.startDraw(tool, pts[0]); sel = dm.finishDraw(pts[1])?.id ?? null; } else sel = dm.createShape(tool, pts).id;
    },
    select: (id) => { sel = id; }, beginEdit: () => dm.beginEdit(), cancelEdit: () => dm.cancelEdit(), patch: (id, p) => { dm.updatePrimitive(id, p, { record: false }); },
    lock: (v) => locks.push(v), changed: () => {},
  });
});
const M = (x: number, y: number, o: Partial<PointerIn> = {}): PointerIn => ({ id: 1, type: "mouse", x, y, ...o });
const T = (x: number, y: number, id = 1): PointerIn => ({ id, type: "touch", x, y });
const click = (x: number, y: number, o: Partial<PointerIn> = {}) => { eng.pointerDown(M(x, y, o)); eng.pointerUp(M(x, y, o)); };
const drag = (a: [number, number], b: [number, number], o: Partial<PointerIn> = {}) => { eng.pointerDown(M(...a, o)); eng.pointerMove(M((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, o)); eng.pointerMove(M(...b, o)); eng.pointerUp(M(...b, o)); };
const only = () => { const p = dm.getPrimitives(); expect(p).toHaveLength(1); return p[0]; };
const anchors = (p: DrawnPrimitive) => (p.toolType === "shape" || p.toolType === "elliott" ? p.points : p.toolType === "fibTimeZone" ? [p.anchor] : [p.p1, p.p2]).map((q) => [idx(q.date), q.price]);

describe("vẽ bằng chuột", () => {
  it.each([...V2_TOOLS])("%s: bấm từng điểm tạo đúng một hình, xong trả về con trỏ và chọn hình đó", (tool: V2Tool) => {
    eng.pick(tool);
    const at: [number, number][] = [[100, 200], [300, 120], [200, 300]];
    for (const [x, y] of at.slice(0, clicksOf(tool))) click(x, y);
    expect(anchors(only())[0]).toEqual([10, 100]);
    expect(eng.tool).toBeNull();
    expect(sel).toBe(dm.getPrimitives()[0].id);
  });
  it.each(["trendline", "ray", "extended", "rectangle", "fibonacci", "measure"] as V2Tool[])("%s: giữ và kéo rồi nhả cũng ra đúng hình như bấm hai lần", (tool) => {
    eng.pick(tool); drag([100, 200], [300, 120]);
    const a = anchors(only());
    dm.clearAll(); eng.pick(tool); click(100, 200); click(300, 120);
    expect(anchors(only())).toEqual(a);
    expect(a.slice(0, 2)).toEqual([[10, 100], [30, 140]]);
  });
  it("bấm đúp tại chỗ không tạo hình rỗng; Esc bỏ điểm trước rồi mới bỏ công cụ", () => {
    eng.pick("trendline"); click(100, 200); click(100, 200);
    expect(dm.getPrimitives()).toHaveLength(0);
    expect(eng.points).toHaveLength(1);
    expect(eng.escape()).toBe(true);
    expect([eng.points.length, eng.tool]).toEqual([0, "trendline"]);
    eng.escape();
    expect(eng.tool).toBeNull();
  });
  it("chuột phải không đặt điểm", () => { eng.pick("hline"); eng.pointerDown(M(100, 200, { button: 2 })); expect(dm.getPrimitives()).toHaveLength(0); });
});

describe("bám giá và góc chẵn", () => {
  it("mạnh: neo trùng khít giá cao / thấp của nến; nhẹ: chỉ bám khi đã gần; Ctrl đảo tạm", () => {
    const hi = bars[20].high;
    snap = "strong"; eng.pick("hline"); click(200, Y(hi) - 60);
    expect(anchors(only())).toEqual([[20, hi]]);
    dm.clearAll(); snap = "weak"; eng.pick("hline"); click(200, Y(hi) - 60);
    expect(anchors(only())[0][1]).not.toBe(hi);
    dm.clearAll(); eng.pick("hline"); click(200, Y(hi) - 5);
    expect(anchors(only())).toEqual([[20, hi]]);
    dm.clearAll(); eng.pick("hline"); click(200, Y(hi) - 5, { ctrl: true });
    expect(anchors(only())[0][1]).toBeCloseTo(hi + 2.5, 6);
  });
  it("giữ Shift: đường nằm ngang, dọc hoặc đúng 45°; hộp thành hình vuông", () => {
    const end = (x: number, y: number) => { dm.clearAll(); eng.pick("ray"); click(100, 200); click(x, y, { shift: true }); return anchors(only())[1]; };
    expect(end(300, 215)).toEqual([30, 100]);
    expect(end(112, 20)).toEqual([10, 190]);
    expect(end(300, 30)).toEqual([30, 200]); // 200px ngang -> 200px dọc = 100 đơn vị giá
    dm.clearAll(); eng.pick("rectangle"); click(100, 200); click(200, 260, { shift: true });
    expect(anchors(only())[1]).toEqual([20, 50]);
  });
});

describe("chọn, kéo điểm, dời hình", () => {
  const make = (tool: V2Tool, ...pts: [number, number][]) => { eng.pick(tool); pts.forEach(([x, y]) => click(x, y)); return only(); };
  it("hình chữ nhật có 8 điểm kéo; góc và cạnh đổi đúng phần của mình, góc đối diện đứng yên", () => {
    make("rectangle", [100, 200], [300, 120]);
    const box = () => { const q = anchors(only()); return { l: Math.min(q[0][0], q[1][0]), r: Math.max(q[0][0], q[1][0]), t: Math.max(q[0][1], q[1][1]), b: Math.min(q[0][1], q[1][1]) }; };
    expect(handlesOf(only(), bars)).toHaveLength(8);
    drag([200, 120], [260, 100]); expect(box()).toEqual({ l: 10, r: 30, t: 150, b: 100 }); // cạnh trên: ngày không đổi
    drag([300, 150], [350, 90]); expect(box()).toEqual({ l: 10, r: 35, t: 150, b: 100 });  // cạnh phải: giá không đổi
    drag([100, 100], [50, 80]); expect(box()).toEqual({ l: 5, r: 35, t: 160, b: 100 });    // góc trên trái
  });
  it("kênh song song có 6 điểm kéo: kéo một đầu giữ bề rộng, kéo điểm giữa chỉ đổi bề rộng", () => {
    make("channel", [100, 200], [300, 160], [100, 260]);
    const off = () => { const p = handlesOf(only(), bars); return p[2].at.price - p[0].at.price; };
    expect(handlesOf(only(), bars)).toHaveLength(6);
    expect(off()).toBeCloseTo(-30, 6);
    drag([300, 160], [300, 100]);
    expect(off()).toBeCloseTo(-30, 6);
    expect(anchors(only())[1]).toEqual([30, 150]);
    const base = anchors(only()).slice(0, 2);
    drag([200, 210], [200, 230]);
    expect(anchors(only()).slice(0, 2)).toEqual(base);
    expect(off()).toBeCloseTo(-40, 6);
  });
  it("kéo thân dời cả hình bằng một bước hoàn tác; Shift chỉ cho dời một chiều; hình khoá đứng yên", () => {
    const p = make("trendline", [100, 200], [300, 200]);
    drag([200, 200], [250, 180]);
    expect(anchors(only())).toEqual([[15, 110], [35, 110]]);
    dm.undo(); expect(anchors(only())).toEqual([[10, 100], [30, 100]]);
    drag([200, 200], [250, 190], { shift: true });
    expect(anchors(only())).toEqual([[15, 100], [35, 100]]);
    dm.undo(); dm.updatePrimitive(p.id, { locked: true });
    drag([200, 200], [250, 180]);
    expect(anchors(only())).toEqual([[10, 100], [30, 100]]);
    expect(locks[locks.length - 1]).toBe(false);
  });
  it("Esc khi đang kéo: hình về chỗ cũ, không để lại bước hoàn tác thừa", () => {
    make("trendline", [100, 200], [300, 200]);
    eng.pointerDown(M(200, 200)); eng.pointerMove(M(260, 150));
    expect(anchors(only())[0]).not.toEqual([10, 100]);
    eng.escape();
    expect(anchors(only())).toEqual([[10, 100], [30, 100]]);
    dm.undo();
    expect(dm.getPrimitives()).toHaveLength(0); // hoàn tác kế tiếp là bước TẠO hình
  });
  it("phím mũi tên nhích hình đang chọn một nến / một px giá", () => {
    make("hline", [100, 200]);
    expect(eng.nudge("ArrowUp")).toBe(true);
    expect(anchors(only())).toEqual([[10, 100.5]]);
    expect(eng.nudge("ArrowRight", true)).toBe(false); // T-252: dời ngang một đường ngang không thấy gì -> để phím cho chart
    dm.clearAll(); make("ray", [100, 200], [300, 200]);
    eng.nudge("ArrowRight", true);
    expect(anchors(only())[0]).toEqual([20, 100]);
    sel = null; expect(eng.nudge("ArrowUp")).toBe(false);
  });
  it("vùng giữa các mức Fibonacci không bắt chuột, đúng vào mức thì có", () => {
    make("fibonacci", [100, 300], [300, 100]);
    const y = Y(buildFibLevels({ date: "", price: 50 }, { date: "", price: 150 }, false)[3].price);
    expect(eng.hit({ x: 260, y }, 7)).toBe(sel);
    expect(eng.hit({ x: 120, y: y - 12 }, 7)).toBeNull();
  });
});

describe("cảm ứng", () => {
  it("kéo đưa tâm ngắm đi, ngón tay không che điểm; chạm một cái mới chốt", () => {
    eng.pick("trendline");
    eng.pointerDown(T(400, 300)); eng.pointerMove(T(300, 250)); eng.pointerUp(T(300, 250));
    expect(eng.points).toHaveLength(0); // kéo = ngắm, chưa đặt
    eng.pointerDown(T(500, 350)); eng.pointerMove(T(400, 300)); eng.pointerUp(T(400, 300)); // ngón ở (400,300), tâm ngắm ở (200,200)
    expect(eng.aim).toEqual({ x: 200, y: 200 });
    eng.pointerDown(T(600, 380)); eng.pointerUp(T(600, 380)); // chạm ở chỗ khác vẫn chốt tại tâm ngắm
    expect(eng.points.map((p) => [idx(p.date), p.price])).toEqual([[20, 100]]);
    eng.pointerDown(T(300, 100)); eng.pointerUp(T(300, 100)); // chưa ngắm lại: chạm đâu đặt đó
    expect(anchors(only())).toEqual([[20, 100], [30, 150]]);
  });
  it("chụm hai ngón không tạo điểm, nhả khoá để chart phóng to", () => {
    eng.pick("trendline");
    eng.pointerDown(T(200, 200, 1)); eng.pointerDown(T(300, 200, 2)); eng.pointerMove(T(350, 200, 2)); eng.pointerUp(T(200, 200, 1)); eng.pointerUp(T(350, 200, 2));
    expect([eng.points.length, dm.getPrimitives().length, eng.tool]).toEqual([0, 0, "trendline"]);
    expect(locks).toContain(false);
    eng.pointerDown(T(200, 200, 3)); eng.pointerUp(T(200, 200, 3));
    expect(eng.points).toHaveLength(1);
  });
  it("chụm khi đang kéo hình: hình về chỗ cũ", () => {
    eng.pick("trendline"); click(100, 200); click(300, 200);
    eng.pointerDown(T(200, 200, 1)); eng.pointerMove(T(260, 120, 1)); eng.pointerDown(T(400, 300, 2)); eng.pointerUp(T(260, 120, 1)); eng.pointerUp(T(400, 300, 2));
    expect(anchors(only())).toEqual([[10, 100], [30, 100]]);
  });
  it("chạm chọn hình; vuốt qua hình chưa chọn thì vẫn kéo chart", () => {
    eng.pick("trendline"); click(100, 200); click(300, 200); const id = sel; sel = null;
    expect(eng.pointerDown(T(200, 205))).toBe(false); eng.pointerMove(T(260, 300)); eng.pointerUp(T(260, 300));
    expect([sel, anchors(only())]).toEqual([null, [[10, 100], [30, 100]]]);
    eng.pointerDown(T(200, 205)); eng.pointerUp(T(200, 205));
    expect(sel).toBe(id);
  });
});

describe("nét trắng sáng ở tâm", () => {
  const ctx = { bars, digits: 2 as const, first: bars[0].date, last: bars[79].date };
  it("mỗi nét: viền tối ngoài cùng, lõi trắng tinh trong cùng, độ rộng giảm dần vào tâm", () => {
    const p = penPasses("#ffffff", 2);
    expect(parseColor(p[0].color).slice(0, 3)).toEqual([6, 9, 16]);
    expect(p[p.length - 1]).toMatchObject({ color: "#ffffff", core: true });
    expect(p.slice(1).map((x) => x.width)).toEqual([...p.slice(1).map((x) => x.width)].sort((a, b) => b - a));
    expect(litPasses({ kind: "segment", a: { t: "a", price: 1 }, b: { t: "b", price: 2 }, color: "#ffffff", width: 2, lit: true }).every((x) => !x.lit)).toBe(true);
  });
  it.each([...SHAPE_KINDS])("%s: mọi nét đều qua bút sáng, không còn màu xanh / tím / vàng cũ", (kind) => {
    const spec = SHAPE_SPEC[kind], n = Math.max(spec.clicks, spec.mode === "drag" ? 6 : spec.clicks);
    const points = Array.from({ length: n }, (_, i) => ({ date: bars[10 + i * 5].date, price: 100 + (i % 2 ? 14 : 0) + i }));
    const items = primitiveItems({ id: "x", toolType: "shape", kind, points, createdAt: 0 }, ctx, false);
    expect(items.length).toBeGreaterThan(0);
    const colors = items.flatMap((it) => ["color", "fill", "stroke"].map((k) => (it as unknown as Record<string, unknown>)[k]).filter((c): c is string => typeof c === "string"));
    expect(colors.map((c) => parseColor(c).slice(0, 3).join())).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(41,98,255|199,210,254|147,197,253|255,235,59|245,158,11|244,114,182|0,229,255)$/)]));
    expect(items.filter((it) => "color" in it && !["tag", "note"].includes(it.kind)).every((it) => it.lit)).toBe(true);
  });
  it("màu và độ dày đã lưu của hình được dùng thay màu trắng", () => {
    const [it0] = primitiveItems({ id: "x", toolType: "trendline", p1: { date: day(5), price: 90 }, p2: { date: day(25), price: 120 }, createdAt: 0, style: { color: "#ff8800", width: 3 } }, ctx, false);
    expect(it0).toMatchObject({ color: "#ff8800", width: 3, lit: true });
  });
  it("chữ số đo luôn nằm trong khung khi điểm neo còn thấy, mất khi điểm neo ra ngoài", () => {
    expect(tagBox({ dx: 10, dy: -18 }, 395, 5, 100, 400, 300)).toEqual({ x: 288, cy: 10, w: 110 });
    expect(tagBox({}, 420, 50, 100, 400, 300)).toBeNull();
    expect(tagBox({ side: "out" }, 30, 50, 60, 400, 300)).toEqual({ x: 32, cy: 41, w: 70 });
  });
  it("lớp vẽ: hình ẩn không vẽ; hình chọn có điểm kéo và giá trên trục; hình đang vẽ hiện đúng kiểu thật", () => {
    eng.pick("rectangle"); click(100, 200); click(300, 120);
    const base = { bars, digits: 2 as const, engine: eng };
    const s = buildDrawScene({ ...base, primitives: dm.getPrimitives(), selectedId: sel });
    expect(s.items.filter((x) => x.kind === "knob")).toHaveLength(8);
    expect(s.axis.filter((x) => x.price !== undefined).map((x) => x.price)).toEqual(expect.arrayContaining([100, 140]));
    dm.updatePrimitive(sel!, { hidden: true });
    expect(buildDrawScene({ ...base, primitives: dm.getPrimitives(), selectedId: null }).items).toEqual([]);
    eng.pick("measure"); click(100, 200); eng.pointerMove(M(200, 100));
    const live = buildDrawScene({ ...base, primitives: [], selectedId: null }).items;
    expect(live.some((x) => x.kind === "zone" && x.lit)).toBe(true);
    expect(live.filter((x) => x.kind === "tag").map((x) => { const t = x as { text: string; sub?: string }; return [t.text, t.sub]; })).toEqual([["▲ +50,00 (+50,00%)", "10 nến, 10 ngày"]]);
  });
});

describe("đường xu hướng tự kiểm", () => {
  const flat = (lows: number[], closes: number[]): SnapBar[] => lows.map((low, i) => ({ date: day(i), low, close: closes[i], open: closes[i], high: closes[i] + 2 }));
  it("đếm đúng số lần chạm và số lần đóng cửa thủng", () => {
    const lows: number[] = Array.from({ length: 30 }, (_, i) => ([5, 12, 20].includes(i) ? 100 : 106)), closes = lows.map((l, i) => (i === 26 ? 90 : l + 4));
    lows[26] = 88;
    const c = lineCheck({ date: day(0), price: 100 }, { date: day(29), price: 100 }, flat(lows, closes), "segment")!;
    expect([c.role, c.touches, c.breaks]).toEqual(["support", 3, 2]); // T-252: đếm cả lần đóng cửa vượt trở lại
    expect(lineCheckText(c)).toBe("Đỡ: chạm 3 lần, đóng cửa vượt 2 lần · giá cách +10,0%");
  });
  it("đường quá ngắn thì không nói gì", () => { expect(lineCheck({ date: day(3), price: 1 }, { date: day(5), price: 2 }, bars, "segment")).toBeNull(); });
});
