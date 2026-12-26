// T-252 — rà soát bộ thao tác vẽ mới: các đường từng làm hỏng hình, mất lịch sử hoặc kẹt công cụ. Toạ độ giả: 10px mỗi nến, 2px mỗi đơn vị giá.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DrawingManager, type DrawnPrimitive } from "../DrawingManager";
import { TVChartManager } from "../TVChartManager";
import { DrawEngine, type PointerIn, type V2Tool } from "./engine";
import type { SnapBar, SnapMode } from "./snap";

const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const bars: SnapBar[] = Array.from({ length: 80 }, (_, i) => ({ date: day(i), open: 100, high: 110, low: 90, close: 104 }));
const idx = (d: string) => bars.findIndex((b) => b.date === d);
let dm: DrawingManager, sel: string | null, snap: SnapMode, eng: DrawEngine, clock: number, refuse: boolean;
beforeEach(() => {
  dm = new DrawingManager(); sel = null; snap = "off"; clock = 0; refuse = false;
  eng = new DrawEngine({
    toPx: (p) => { const i = idx(p.date); return i < 0 ? null : { x: i * 10, y: (200 - p.price) * 2 }; },
    toDomain: (x, y) => ({ date: bars[Math.max(0, Math.min(79, Math.round(x / 10)))].date, price: 200 - y / 2 }),
    bars: () => bars, dates: () => bars.map((b) => b.date), size: () => ({ width: 800, height: 400 }), primitives: () => dm.getPrimitives(), selectedId: () => sel, snapMode: () => snap,
    commit: (tool, pts) => {
      if (refuse) return false;
      if (tool === "trendline" || tool === "rectangle" || tool === "fibonacci") { dm.startDraw(tool, pts[0]); sel = dm.finishDraw(pts[1])?.id ?? null; } else sel = dm.createShape(tool, pts).id;
      return true;
    },
    select: (id) => { sel = id; }, beginEdit: () => dm.beginEdit(), cancelEdit: () => dm.cancelEdit(), patch: (id, p) => { dm.updatePrimitive(id, p, { record: false }); },
    step: (p) => (p.toolType === "shape" && p.kind === "long" ? 5 : 0), now: () => clock, lock: () => {}, changed: () => {},
  });
});
const M = (x: number, y: number, o: Partial<PointerIn> = {}): PointerIn => ({ id: 1, type: "mouse", x, y, ...o });
const T = (x: number, y: number, id = 1): PointerIn => ({ id, type: "touch", x, y, primary: true });
const click = (x: number, y: number) => { eng.pointerDown(M(x, y)); eng.pointerUp(M(x, y)); };
const make = (tool: V2Tool, ...pts: [number, number][]) => { eng.pick(tool); pts.forEach(([x, y]) => click(x, y)); return dm.getPrimitives()[dm.getPrimitives().length - 1]; };
const pts = (p: DrawnPrimitive) => (p.toolType === "shape" || p.toolType === "elliott" ? p.points : p.toolType === "fibTimeZone" ? [p.anchor] : [p.p1, p.p2]).map((q) => [idx(q.date), q.price]);
const at = (k = 0) => pts(dm.getPrimitives()[k]);

describe("cử chỉ dở dang", () => {
  it("Esc sau điểm đầu khi vẫn giữ chuột: nhả chuột không đặt thêm điểm", () => {
    eng.pick("trendline"); eng.pointerDown(M(100, 200)); eng.pointerMove(M(200, 150)); eng.escape(); eng.pointerUp(M(200, 150));
    expect([eng.points.length, dm.getPrimitives().length]).toEqual([0, 0]);
  });
  it("bỏ / đổi công cụ khi đang kéo hình: hình về chỗ cũ, không kẹt trạng thái kéo", () => {
    make("trendline", [100, 200], [300, 200]);
    eng.pointerDown(M(200, 200)); eng.pointerMove(M(260, 150)); eng.pick("ray");
    expect([at(), eng.dragging, eng.busy]).toEqual([[[10, 100], [30, 100]], false, false]);
    eng.pointerUp(M(260, 150));
    expect(eng.points).toHaveLength(0);
  });
  it("đổi mã / khung giữa chừng: bỏ điểm dở và cú kéo dở, công cụ vẫn bật", () => {
    make("trendline", [100, 200], [300, 200]);
    eng.pointerDown(M(200, 200)); eng.pointerMove(M(260, 150)); eng.abort();
    expect(at()).toEqual([[10, 100], [30, 100]]);
    eng.pick("ray"); click(100, 100); eng.abort();
    expect([eng.points.length, eng.tool]).toEqual([0, "ray"]);
  });
  it("mất sự kiện nhấc tay: lần chạm sau vẫn vẽ được, không tưởng là đang chụm", () => {
    eng.pick("hline"); eng.pointerDown(T(100, 200)); // không có pointerup
    eng.pointerDown(T(300, 200, 5)); eng.pointerUp(T(300, 200, 5)); // trình duyệt cấp số mới cho mỗi lần chạm
    expect(dm.getPrimitives()).toHaveLength(1);
  });
  it("lòng bàn tay chạm màn hình khi đang kéo bằng bút: không cướp thao tác, thả bút là xong", () => {
    make("trendline", [100, 200], [300, 200]);
    const pen = (x: number, y: number): PointerIn => ({ id: 9, type: "pen", x, y });
    eng.pointerDown(pen(200, 200)); eng.pointerMove(pen(230, 200)); eng.pointerDown(T(500, 380, 12)); eng.pointerUp(T(500, 380, 12)); eng.pointerMove(pen(250, 200)); eng.pointerUp(pen(250, 200));
    expect([eng.dragging, eng.busy, at()]).toEqual([false, false, [[15, 100], [35, 100]]]);
    dm.undo(); expect(at()).toEqual([[10, 100], [30, 100]]);
  });
  it("không tạo được hình (hai điểm trùng nến): công cụ còn bật, giữ điểm đầu để bấm lại", () => {
    eng.pick("rectangle"); click(100, 200); refuse = true; click(200, 200);
    expect([eng.tool, eng.points.length]).toEqual(["rectangle", 1]);
    refuse = false; click(200, 260);
    expect(dm.getPrimitives()).toHaveLength(1);
  });
});

describe("lịch sử hoàn tác", () => {
  it("huỷ cú kéo không xoá mất các bước làm lại", () => {
    make("trendline", [100, 200], [300, 200]); make("hline", [100, 300]);
    dm.undo(); sel = dm.getPrimitives()[0].id;
    eng.pointerDown(M(200, 200)); eng.pointerMove(M(260, 150)); eng.escape();
    expect(dm.redo()).toBe(true);
    expect(dm.getPrimitives()).toHaveLength(2);
  });
  it("danh sách vừa đổi từ nơi khác trong lúc kéo: huỷ kéo trả riêng hình đó về, không mất hình mới", () => {
    const p = make("trendline", [100, 200], [300, 200]);
    eng.pointerDown(M(200, 200)); eng.pointerMove(M(260, 150));
    dm.replaceAll([...dm.getPrimitives(), { ...p, id: "khac" }]);
    eng.escape();
    expect(dm.getPrimitives().map((x) => x.id)).toEqual([p.id, "khac"]);
    expect(at()).toEqual([[10, 100], [30, 100]]);
  });
  it("giữ phím mũi tên là một bước hoàn tác; ngừng hơn một giây là bước mới; chạm mép thì không ghi bước rỗng", () => {
    make("trendline", [20, 200], [300, 200]);
    for (let i = 0; i < 30; i++) { eng.nudge("ArrowRight"); clock += 40; }
    clock += 2000; eng.nudge("ArrowRight");
    expect(at()[0][0]).toBe(33);
    dm.undo(); expect(at()[0][0]).toBe(32);
    dm.undo(); expect(at()[0][0]).toBe(2);
    clock += 2000; eng.nudge("ArrowLeft", true); expect(at()[0][0]).toBe(0);
    clock += 2000; for (let i = 0; i < 5; i++) { eng.nudge("ArrowLeft"); clock += 2000; }
    dm.undo(); expect(at()[0][0]).toBe(2);
  });
  it("phím không chen vào lúc đang kéo; hình ẩn không nhích", () => {
    const p = make("trendline", [100, 200], [300, 200]);
    eng.pointerDown(M(200, 200)); eng.pointerMove(M(210, 200));
    expect(eng.nudge("ArrowUp")).toBe(true);
    eng.pointerUp(M(210, 200));
    expect(at()).toEqual([[11, 100], [31, 100]]);
    dm.updatePrimitive(p.id, { hidden: true });
    expect(eng.nudge("ArrowUp")).toBe(false);
  });
});

describe("kéo và nhích", () => {
  it("nắm lệch tâm điểm kéo vài px: điểm không nhảy theo con trỏ", () => {
    make("trendline", [100, 200], [300, 200]);
    eng.pointerDown(M(304, 206)); eng.pointerMove(M(304, 226)); eng.pointerUp(M(304, 226));
    expect(at()[1]).toEqual([30, 90]);
  });
  it("kéo thân đường ngang: bám được giá nến như kéo điểm", () => {
    make("hline", [100, 200]); snap = "strong";
    eng.pointerDown(M(500, 200)); eng.pointerMove(M(500, 184)); eng.pointerUp(M(500, 184));
    expect(at()[0][1]).toBe(110);
    expect(dm.getPrimitives()[0]).toMatchObject({ kind: "hline" });
  });
  it("vị thế nhích bằng phím đi đúng từng bước giá", () => {
    make("long", [100, 200], [300, 140], [300, 240]);
    const y0 = at()[0][1];
    eng.nudge("ArrowUp");
    expect(at()[0][1]).toBe(y0 + 5);
  });
  it("ngón tay: hình nhỏ vẫn dời được cả hình, không chỉ kéo được điểm", () => {
    make("rectangle", [200, 200], [240, 240]);
    eng.pointerDown(T(220, 220)); eng.pointerMove(T(260, 220)); eng.pointerUp(T(260, 220));
    expect(at().map((q) => q[0])).toEqual([24, 28]);
  });
  it("giữ Shift khi kéo đầu đường của kênh: góc chẵn so với đầu kia của chính đường đó", () => {
    make("channel", [100, 200], [300, 160], [100, 260]);
    eng.pointerDown(M(300, 160)); eng.pointerMove(M(310, 190, { shift: true })); eng.pointerMove(M(300, 204, { shift: true })); eng.pointerUp(M(300, 204, { shift: true }));
    expect(at()[1]).toEqual([30, 100]);
  });
});

it("cầm công cụ vẽ mới: con lăn và chụm hai ngón vẫn phóng to, chỉ tắt kéo; khoá kiểu cũ giữ nguyên", () => {
  const applyOptions = vi.fn(), lock = (...a: [boolean, boolean?]) => { TVChartManager.prototype.setInteractionLocked.call({ chart: { applyOptions } } as never, ...a); return applyOptions.mock.lastCall![0]; };
  expect(lock(true, true)).toMatchObject({ handleScroll: { mouseWheel: true, pressedMouseMove: false, horzTouchDrag: false }, handleScale: { mouseWheel: true, pinch: true } });
  expect(lock(true)).toEqual({ handleScroll: false, handleScale: false });
  expect(lock(false, true)).toEqual({ handleScroll: true, handleScale: true });
});
