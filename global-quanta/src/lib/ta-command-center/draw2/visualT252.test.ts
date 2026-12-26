// T-252 — rà soát phần nhìn: chữ đè nhau, nét cọ ở khung khác, bút dạ, vạch chu kỳ, thang giá lật ngược, Bút nắn nét nhận sai.
import { describe, expect, it, vi } from "vitest";
import type { DrawnPrimitive, ShapeMarking } from "../DrawingManager";
import { OverlayPrimitive, Renderer, toTime } from "../chart/OverlayPrimitive";
import type { SceneItem } from "../chart/scene";
import { DrawLayer } from "./DrawLayer";
import { DrawEngine } from "./engine";
import { inFrame, rebaseStroke } from "./frame";
import { handlesOf } from "./handles";
import { drawTag2, litPasses, parseColor, tagBox, wrapTag, type TagRect } from "./lit";
import { buildDrawScene } from "./scene";
import { straighten } from "./smart";
import type { Mapper, Px, SnapBar } from "./snap";

const days: string[] = [];
for (let t = Date.UTC(2026, 2, 2); days.length < 60; t += 86_400_000) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10));
const bars: SnapBar[] = days.map((date, i) => ({ date, open: 100, high: i === 10 || i === 25 ? 120 : 101, low: i === 40 ? 80 : 99, close: 100 }));
const weekly = bars.filter((_, i) => i % 5 === 0);
const scene = (p: Partial<DrawnPrimitive> & { toolType: string }, more: object = {}) => buildDrawScene({ bars, digits: 2, selectedId: null, primitives: [{ id: "v", createdAt: 0, ...p } as DrawnPrimitive], ...more });
const tags = (items: SceneItem[]) => items.filter((x): x is Extract<SceneItem, { kind: "tag" }> => x.kind === "tag");
const pen = () => { const texts: string[] = []; return { texts, ctx: new Proxy({ measureText: (t: string) => ({ width: t.length * 6 }), fillText: (t: string) => { texts.push(t); } } as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : () => {}), set: () => true }) as never }; };

describe("nét kéo tay ở khung khác", () => {
  const stroke = (step?: string): ShapeMarking => ({ id: "b", toolType: "shape", kind: "brush", createdAt: 0, points: Array.from({ length: 20 }, (_, i) => ({ date: days[10 + Math.floor(i / 2)], price: 100 + i, ...(i % 2 ? { f: 0.5 } : {}) })), ...(step ? { params: { step } } : {}) });
  const pos = (p: { date: string; f?: number }, list: SnapBar[]) => list.findIndex((b) => b.date === p.date) + (p.f ?? 0);
  it("nét khung Ngày mở ở khung Tuần: đi liền một chiều, trải đúng khoảng thời gian, không co cụm", () => {
    const W = (inFrame(stroke("D"), "W", weekly) as ShapeMarking).points.map((p) => pos(p, weekly));
    expect(W).toEqual([...W].sort((a, b) => a - b));
    expect(new Set(W.map((x) => x.toFixed(2))).size).toBeGreaterThan(15);
    expect([W[0], W[19]]).toEqual([2, expect.closeTo(3.64, 1)]);
  });
  it("về khung lúc vẽ thì y nguyên; nét cũ không ghi khung và hình khác không bị đụng", () => {
    expect(inFrame(stroke("D"), "D", bars)).toEqual(stroke("D"));
    expect(inFrame(stroke(), "W", weekly)).toEqual(stroke());
  });
  it("nét khung Ngày ở khung 1 giờ nằm trong phiên của đúng ngày đó", () => {
    const h = days.slice(8, 14).flatMap((d) => ["09", "10", "11", "13", "14"].map((x) => ({ date: `${d}T${x}:00:00+07:00` })));
    expect(rebaseStroke([{ date: days[10], price: 1, f: 0.5 }], "D", h)[0].date).toBe(`${days[10]}T11:00:00+07:00`);
  });
  it("sang khung 1 giờ rồi về lại khung Ngày: đúng chỗ cũ, không co cụm", () => {
    const h = days.slice(8, 16).flatMap((d) => ["09:00", "10:00", "11:00", "13:00", "14:00"].map((x) => ({ date: `${d}T${x}:00+07:00` })));
    const src = [0, 0.25, 0.5, 0.75].map((f) => ({ date: days[10], price: 1, ...(f ? { f } : {}) })), back = rebaseStroke(rebaseStroke(src, "D", h, "1H"), "1H", bars, "D");
    back.forEach((p, i) => { expect(p.date).toBe(days[10]); expect(Math.abs((p.f ?? 0) - (src[i].f ?? 0))).toBeLessThan(0.1); });
  });
  it("điểm kéo hai đầu nét nằm đúng đầu nét, kể cả giữa hai nến", () => {
    const k = scene(stroke("D"), { selectedId: "v", primitives: [{ ...stroke("D"), id: "v" }] }).items.filter((x) => x.kind === "knob");
    expect(k).toMatchObject([{ t: days[10] }, { t: days[19], f: 0.5 }]);
  });
});

describe("chữ không đè nhau", () => {
  it("số đo là một khối hai dòng nên không bao giờ tự đè; sát mép trên cả khối vẫn trong khung", () => {
    const [t, ...rest] = tags(scene({ toolType: "shape", kind: "measure", points: [{ date: days[1], price: 100 }, { date: days[11], price: 120 }] } as never).items);
    expect([rest.length, t.sub]).toEqual([0, "10 nến, 14 ngày"]);
    expect(tagBox(t, 100, 4, 90, 400, 300, 2)!.cy).toBe(18);
  });
  it("Fibonacci thấp: hai đầu và 0,618 luôn đọc được, chữ khác đè lên thì ẩn; cả nhóm nằm cùng một bên", () => {
    const list = tags(scene({ toolType: "fibonacci", p1: { date: days[1], price: 100 }, p2: { date: days[20], price: 110 }, levels: [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1].map((ratio) => ({ ratio, price: 100 + ratio * 10 })) } as never).items);
    const { ctx, texts } = pen(), taken: TagRect[] = [];
    for (const t of list) drawTag2(ctx, t, 60, 200 - (t.price - 100) * 6, 400, 300, taken); // cả dải chỉ cao 60px
    expect(texts.map((t) => t.split(" ")[0])).toEqual(["0", "1", "0,618", "0,236"]); // 0,5 cách 0,618 có 7px: ẩn chữ, vạch vẫn vẽ
    for (let i = 0; i < taken.length; i++) for (let j = 0; j < i; j++) expect(Math.abs(taken[i].y - taken[j].y)).toBeGreaterThanOrEqual(13);
    const wide = pen(); for (const t of list) drawTag2(wide.ctx, t, 60, 280 - (t.price - 100) * 13, 400, 300, []);
    expect(wide.texts).toHaveLength(7);
    expect(new Set(list.map((t) => t.widest)).size).toBe(1);
    expect([tagBox({ side: "out" }, 60, 50, 20, 400, 300, 1, 70)!.x, tagBox({ side: "out" }, 60, 50, 70, 400, 300, 1, 70)!.x]).toEqual([62, 62]);
  });
  it("ghi chú dài hơn khung điện thoại thì xuống dòng ở dấu chấm giữa", () => {
    expect(wrapTag("Bán được từ chiều 05/03 · thủng mức dừng · chạm mục tiêu", 260, (t) => t.length * 7)).toEqual(["Bán được từ chiều 05/03", "thủng mức dừng · chạm mục tiêu"]);
  });
  it("vị thế rất thấp: chữ giá vào không đè lên chữ mục tiêu và chữ dừng", () => {
    const ys: Record<string, number> = {}, own: Record<string, unknown> = { measureText: (t: string) => ({ width: t.length * 6 }), fillText: (t: string, _x: number, y: number) => { ys[t.replace(/[▲▼] /, "").split(" ")[0]] = y; } }, ctx = new Proxy(own, { get: (o, k: string) => (k in o ? o[k] : () => {}), set: () => true });
    const draw = (px: number) => {
      const o = new OverlayPrimitive(); Object.assign(o, { x: () => 50, y: (p: number) => 100 - (p - 100) * px });
      o.setScene({ items: tags(scene({ toolType: "shape", kind: "long", points: [{ date: days[1], price: 100 }, { date: days[20], price: 102 }, { date: days[20], price: 99 }] } as never).items) });
      new Renderer(o).draw({ useMediaCoordinateSpace: (f: (s: object) => void) => f({ context: ctx, mediaSize: { width: 600, height: 300 } }) } as never);
      return [ys["Mục"], ys["Mua"], ys["Dừng"]].sort((a, b) => a - b);
    };
    for (const px of [2, 5, 8, 12, 20, 40]) { const [a, b, c] = draw(px); expect(Math.min(b - a, c - b)).toBeGreaterThanOrEqual(18); }
  });
  it("nét vẽ trước, chữ sau, điểm kéo trên cùng", () => {
    const line = (id: string, i: number) => ({ id, createdAt: i, toolType: "shape", kind: "measure", points: [{ date: days[i], price: 100 }, { date: days[i + 9], price: 110 }] }) as DrawnPrimitive;
    const kinds = buildDrawScene({ bars, digits: 2, selectedId: "a", primitives: [line("a", 1), line("b", 4)] }).items.map((x) => (x.kind === "knob" ? 2 : x.kind === "tag" ? 1 : 0));
    expect(kinds).toEqual([...kinds].sort((a, b) => a - b));
  });
});

describe("nhãn trục và điểm kéo", () => {
  it("trục chỉ ghi điểm đã lưu, không ghi điểm giữa cạnh", () => {
    const s = scene({ toolType: "rectangle", p1: { date: days[1], price: 100 }, p2: { date: days[12], price: 110 } } as never, { selectedId: "v" });
    expect(s.axis.map((m) => m.price ?? m.date)).toEqual([100, 110, days[1], days[12]]);
  });
  it("ngày của điểm neo ngoài khung nhìn: ẩn nhãn, không ghim ở mép", () => {
    const layer = new DrawLayer(), chart = { paneSize: () => ({ width: 300, height: 200 }), timeScale: () => ({ timeToCoordinate: (t: unknown) => (JSON.stringify(t) === JSON.stringify(toTime(days[1])) ? -40 : 120) }) };
    layer.attached({ chart, series: { priceToCoordinate: () => 10 }, requestUpdate: () => {} } as never); layer.setDates(days);
    layer.setDrawing({ items: [], axis: [{ date: days[1], color: "#fff", text: "a" }, { date: days[9], color: "#fff", text: "b" }] });
    expect(layer.timeAxisViews().map((v) => v.visible!())).toEqual([false, true]);
  });
  it("Fibonacci đã kéo hẳn ra ngoài mép trái: chữ các mức mất theo, không ghim lại trên nến", () => {
    const { ctx, texts } = pen(), o = new OverlayPrimitive(), list = tags(scene({ toolType: "fibonacci", p1: { date: days[1], price: 100 }, p2: { date: days[20], price: 110 }, levels: [{ ratio: 0, price: 100 }, { ratio: 1, price: 110 }] } as never).items);
    const draw = (shift: number) => { Object.assign(o, { x: (t: string) => days.indexOf(t) * 10 - shift, y: () => 50 }); o.setScene({ items: list }); new Renderer(o).draw({ useMediaCoordinateSpace: (f: (s: object) => void) => f({ context: ctx, mediaSize: { width: 400, height: 200 } }) } as never); return texts.splice(0).length; };
    expect([draw(0), draw(150), draw(250)]).toEqual([2, 2, 0]);
  });
  it("nét kéo tay chạm nến cuối hoặc lấn sang tương lai: đi liền, không vọt về mép trái", () => {
    // như thư viện chart thật: chỉ số lẻ trả 0
    const o = new OverlayPrimitive(), scale = { timeToCoordinate: (t: unknown) => { const i = days.findIndex((x) => JSON.stringify(toTime(x)) === JSON.stringify(t)); return i < 0 ? null : i * 10; }, coordinateToLogical: (x: number) => x / 10, logicalToCoordinate: (l: number) => (Number.isInteger(l) ? l * 10 : 0) };
    o.attached({ chart: { timeScale: () => scale, paneSize: () => ({ width: 900, height: 200 }) }, series: { priceToCoordinate: () => 10 }, requestUpdate: () => {} } as never); o.setDates(days);
    expect([0, 0.25, 0.5, 1].map((f) => o.xAt(days[59], f))).toEqual([590, 592.5, 595, 600]);
    const next = o.futureDates()[0];
    expect([o.x(next), o.xAt(next, 0.5), o.xAt(next, 1)]).toEqual([600, 605, 610]);
  });
  it("điểm giữa của kênh nằm đúng trên đường xiên (giữa hai nến)", () => {
    const h = handlesOf({ id: "c", createdAt: 0, toolType: "shape", kind: "channel", points: [{ date: days[1], price: 100 }, { date: days[4], price: 130 }, { date: days[1], price: 90 }] }, bars)[4].at;
    expect(h).toEqual({ date: days[2], f: 0.5, price: 115 });
  });
  it("thang giá lật ngược: chữ và con trỏ ở góc theo hướng nhìn thấy", () => {
    const points = [{ date: days[1], price: 100 }, { date: days[11], price: 120 }];
    const dy = (inverted: boolean) => tags(scene({ toolType: "shape", kind: "measure", points } as never, { inverted }).items)[0].dy!;
    expect([Math.sign(dy(false)), Math.sign(dy(true))]).toEqual([-1, 1]);
    const box = { id: "r", createdAt: 0, toolType: "rectangle", p1: points[0], p2: points[1] } as DrawnPrimitive;
    const cursor = (inverted: boolean) => {
      const y = (p: number) => (inverted ? p : 200 - p) * 2, toPx = (p: { date: string; price: number }) => ({ x: days.indexOf(p.date) * 10, y: y(p.price) });
      const e = new DrawEngine({ toPx, toDomain: (x, v) => ({ date: days[Math.round(x / 10)], price: v / 2 }), bars: () => bars, dates: () => days, size: () => ({ width: 600, height: 400 }), primitives: () => [box], selectedId: () => "r", snapMode: () => "off", commit: () => {}, select: () => {}, beginEdit: () => {}, cancelEdit: () => {}, patch: () => {}, lock: () => {}, changed: () => {} });
      e.pointerMove({ id: 1, type: "mouse", ...toPx(points[0]) });
      return e.cursor;
    };
    expect([cursor(false), cursor(true)]).toEqual(["nesw-resize", "nwse-resize"]);
  });
});

describe("nét sáng", () => {
  it("bút dạ: dải trắng trong, không có viền tối", () => {
    const it0 = scene({ toolType: "shape", kind: "highlighter", points: [{ date: days[1], price: 100 }, { date: days[9], price: 105 }] } as never).items[0], p = litPasses(it0) as { color: string; width: number }[];
    expect(p.every((x) => parseColor(x.color)[0] === 255 && parseColor(x.color)[3] < 0.5)).toBe(true);
    expect(p[1].width).toBeLessThan(p[0].width);
  });
  it.each(["cyclicLines", "timeCycles", "sineLine"])("%s: vạch lặp vẫn có lõi sáng mảnh", (kind) => {
    const it0 = scene({ toolType: "shape", kind, points: [{ date: days[1], price: 100 }, { date: days[9], price: 105 }] } as never).items[0], p = litPasses(it0) as { color: string; width: number }[];
    expect(parseColor(p[p.length - 1].color)[3]).toBeGreaterThan(0.85);
    expect(p[p.length - 1].width).toBeLessThan(1);
  });
  it("vạch nền của chu kỳ thời gian theo màu hình, không thành màu đen", () => {
    const strokes: string[] = [], ctx = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : k === "measureText" ? () => ({ width: 10 }) : () => {}), set: (o, k: string, v) => { if (k === "strokeStyle") strokes.push(String(v)); o[k] = v; return true; } });
    const o = new OverlayPrimitive();
    Object.assign(o, { x: (d: string) => days.indexOf(d) * 5, y: () => 50 });
    o.setScene({ items: [{ kind: "cycle", a: { t: days[1], price: 1 }, b: { t: days[9], price: 1 }, mode: "arcs", color: "rgba(255,255,255,0.8)" }] });
    new Renderer(o).draw({ useMediaCoordinateSpace: (f: (s: object) => void) => f({ context: ctx, mediaSize: { width: 400, height: 200 } }) } as never);
    expect(strokes).toContain("rgba(255,255,255,0.4)");
  });
  it("một nét nhiều lượt vẽ chỉ chiếu toạ độ một lần trong mỗi khung hình", () => {
    const at = vi.fn(() => 10), layer = new DrawLayer();
    layer.attached({ chart: { paneSize: () => ({ width: 400, height: 200 }), timeScale: () => ({ timeToCoordinate: at }) }, series: { priceToCoordinate: () => 10 }, requestUpdate: () => {} } as never); layer.setDates(days);
    layer.setDrawing(scene({ toolType: "trendline", p1: { date: days[1], price: 100 }, p2: { date: days[20], price: 110 } } as never));
    const ctx = new Proxy({} as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : () => ({ width: 1 })), set: (o, k: string, v) => { o[k] = v; return true; } });
    layer.paneViews()[0].renderer().draw({ useMediaCoordinateSpace: (f: (s: object) => void) => f({ context: ctx, mediaSize: { width: 400, height: 200 } }) } as never);
    expect(at.mock.calls.length).toBeLessThanOrEqual(4);
  });
});

describe("Bút nắn nét nhận đúng ý", () => {
  const m: Mapper = { toPx: (p) => { const i = days.indexOf(p.date); return i < 0 ? null : { x: i * 10, y: (200 - p.price) * 2 }; }, toDomain: (x, y) => ({ date: days[Math.max(0, Math.min(59, Math.round(x / 10)))], price: 200 - y / 2 }) };
  const along = (...pts: [number, number][]): Px[] => pts.flatMap(([x, y], i) => (i === 0 ? [{ x, y }] : Array.from({ length: 20 }, (_, k) => { const [a, b] = pts[i - 1], u = (k + 1) / 20; return { x: a + (x - a) * u, y: b + (y - b) * u }; })));
  it("nét dài cong rõ (võng 30px) không bị ép thành đường thẳng", () => {
    const arc = Array.from({ length: 60 }, (_, i) => ({ x: 20 + i * 9, y: 300 - i * 2 + Math.sin((i / 59) * Math.PI) * 30 }));
    expect(straighten(arc, m, bars)?.kind).not.toBe("trendline");
  });
  it("gạch tới gạch lui khép về chỗ cũ không thành hình chữ nhật", () => {
    expect(straighten(along([100, 300], [300, 200], [104, 296]), m, bars)?.kind).not.toBe("rectangle");
  });
  it("bám đỉnh / đáy không được đảo chiều dốc của nét", () => {
    const s = straighten(along([110, 175], [240, 165]), m, bars)!; // kẻ hơi dốc lên, hai đầu đều gần đỉnh 120 (y = 160)
    const [p, q] = s.points.map((x) => m.toPx(x)!);
    expect(s.kind).toBe("trendline");
    expect(q.y).toBeLessThan(p.y);
  });
  it("đường gãy có đoạn dựng đứng vẫn giữ góc", () => {
    const s = straighten(along([200, 240], [300, 240], [300, 330], [500, 330]), m, days.map((date) => ({ date, open: 1, high: 1, low: 1, close: 1 })))!;
    expect([s.kind, s.points.length]).toEqual(["path", 4]);
  });
});
