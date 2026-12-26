// T-250 — Bút nắn nét và Vị thế kiểu Việt Nam (hàm thuần + engine). Toạ độ giả: 10px mỗi nến, 2px mỗi đơn vị giá.
import { describe, expect, it } from "vitest";
import { DrawingManager } from "../DrawingManager";
import { positionInfo, roundToTick, type MarketRule } from "./position";
import { buildDrawScene } from "./scene";
import { simplify, straighten } from "./smart";
import type { Mapper, Px, SnapBar } from "./snap";

const days: string[] = [];
for (let t = Date.UTC(2026, 2, 2); days.length < 60; t += 86_400_000) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10));
const make = (f: (i: number) => Partial<SnapBar>): SnapBar[] => days.map((date, i) => ({ date, open: 100, high: 101, low: 99, close: 100, ...f(i) }));
const bars = make((i) => (i === 10 ? { low: 80 } : i === 40 ? { low: 90 } : i === 25 ? { high: 120 } : {}));
const m: Mapper = { toPx: (p) => { const i = days.indexOf(p.date); return i < 0 ? null : { x: i * 10, y: (200 - p.price) * 2 }; }, toDomain: (x, y) => ({ date: days[Math.max(0, Math.min(59, Math.round(x / 10)))], price: 200 - y / 2 }) };
const stroke = (...pts: [number, number][]): Px[] => pts.flatMap(([x, y], i) => (i === 0 ? [{ x, y }] : Array.from({ length: 20 }, (_, k) => { const [a, b] = pts[i - 1], u = (k + 1) / 20; return { x: a + (x - a) * u, y: b + (y - b) * u + Math.sin(k * 2.1) * 1.2 }; })));

describe("Bút nắn nét", () => {
  it("nét xiên run tay gần hai đáy -> đường xu hướng đi đúng qua hai đáy, dù vẽ từ phải sang trái", () => {
    const want = { kind: "trendline", points: [{ date: days[10], price: 80 }, { date: days[40], price: 90 }] };
    expect(straighten(stroke([105, 232], [396, 226]).map((p, i, all) => ({ x: p.x, y: 236 - (16 * i) / all.length + 2 })), m, bars)).toMatchObject({ kind: "hline" }); // gần như nằm ngang
    expect(straighten(stroke([90, 246], [390, 212]), m, bars)).toEqual(want);
    expect(straighten(stroke([390, 212], [90, 246]), m, bars)).toEqual(want);
  });
  it("nét nằm ngang sát một đỉnh -> đường ngang đúng giá cao; nét dựng đứng -> đường dọc", () => {
    expect(straighten(stroke([200, 166], [320, 166]), m, bars)).toEqual({ kind: "hline", points: [{ date: days[25], price: 120 }] });
    expect(straighten(stroke([150, 100], [152, 260]), m, bars)).toMatchObject({ kind: "vline", points: [{ date: days[15] }] });
  });
  it("vòng kín -> hình chữ nhật bao đúng vùng; đường gãy -> gấp khúc qua đỉnh và đáy", () => {
    expect(straighten(stroke([100, 100], [200, 100], [200, 200], [100, 200], [102, 104]), m, bars)).toMatchObject({ kind: "rectangle", points: [{ date: days[10] }, { date: days[20] }] });
    expect(straighten(stroke([105, 236], [248, 164], [395, 216]), m, bars)).toEqual({ kind: "path", points: [{ date: days[10], price: 80 }, { date: days[25], price: 120 }, { date: days[40], price: 90 }] });
  });
  it("chấm nhỏ hoặc nét rối: không nắn", () => {
    expect(straighten(stroke([100, 100], [110, 104]), m, bars)).toBeNull();
    expect(straighten(Array.from({ length: 200 }, (_, i) => ({ x: 100 + i * 2, y: 200 + (i % 10 < 5 ? 40 : -40) })), m, bars)).toBeNull();
  });
  it("hoàn tác một lần trả lại đúng nét tay", () => {
    const d = new DrawingManager(), b = d.createShape("brush", [{ date: days[1], price: 1 }, { date: days[2], price: 2, f: 0.5 }]);
    d.replacePrimitive(b.id, { id: "x", createdAt: 0, toolType: "trendline", p1: { date: days[1], price: 1 }, p2: { date: days[9], price: 2 } });
    expect(d.getPrimitives()).toMatchObject([{ id: b.id, toolType: "trendline" }]);
    d.undo();
    expect(d.getPrimitives()).toEqual([b]);
  });
  it("rút gọn nét giữ hai đầu và chỗ gãy", () => { expect(simplify([{ x: 0, y: 0 }, { x: 5, y: 0.1 }, { x: 10, y: 0 }, { x: 10, y: 10 }], 1)).toEqual([0, 2, 3]); });
});

describe("Vị thế kiểu Việt Nam", () => {
  const stock: MarketRule = { index: false, daily: true }, idx: MarketRule = { index: true, daily: true };
  const P = (target: number, stop: number, i = 5, end = 30) => [{ date: days[i], price: 100 }, { date: days[end], price: target }, { date: days[end], price: stop }];
  it("bán được từ chiều T+2 theo phiên giao dịch (bỏ cuối tuần); chỉ số không có T+2 và không trừ phí", () => {
    const a = positionInfo("long", P(110, 95), make(() => ({})), stock)!;
    expect(a.sellFrom).toBe(days[7]);
    expect(a.rr).toBe(2);
    expect(a.netRr!).toBeCloseTo((10 - 0.15 - 0.275) / (5 + 0.15 + 0.2375), 6);
    expect(positionInfo("long", P(110, 95), make(() => ({})), idx)).toMatchObject({ sellFrom: null, netRr: null });
    expect(positionInfo("short", P(90, 105), make(() => ({})), stock)!.sellFrom).toBeNull();
  });
  it("chạm mục tiêu khi hàng chưa về không tính; thủng dừng khi hàng chưa về được báo riêng", () => {
    const early = positionInfo("long", P(110, 95), make((i) => (i === 6 ? { high: 115 } : i === 12 ? { low: 94 } : {})), stock)!;
    expect(early.result).toEqual({ hit: "stop", date: days[12], r: -1 });
    expect(positionInfo("long", P(110, 95), make((i) => (i === 6 ? { high: 115 } : {})), idx)!.result).toMatchObject({ hit: "target", date: days[6] });
    expect(positionInfo("long", P(110, 95), make((i) => (i === 6 ? { low: 90 } : {})), stock)).toMatchObject({ trapped: true, result: null });
  });
  it("cùng một nến chạm cả hai: tính dừng; mở cửa dưới mức dừng: lỗ theo giá mở cửa; ngoài khung thời gian đã kẻ: không kết luận", () => {
    expect(positionInfo("long", P(110, 95), make((i) => (i === 9 ? { high: 111, low: 94 } : {})), stock)!.result).toMatchObject({ hit: "stop", r: -1 });
    expect(positionInfo("long", P(110, 95), make((i) => (i === 9 ? { open: 90, low: 88, close: 92 } : {})), stock)!.result).toMatchObject({ hit: "stop", r: -2 });
    expect(positionInfo("long", P(110, 95, 5, 8), make((i) => (i === 9 ? { high: 111 } : {})), stock)!.result).toBeNull();
    expect(positionInfo("short", P(90, 105), make((i) => (i === 6 ? { low: 89 } : {})), idx)!.result).toMatchObject({ hit: "target", r: 2 });
  });
  it("làm tròn bước giá; chưa biết sàn thì giữ nguyên", () => {
    const tick = (p: number) => (p < 10_000 ? 10 : p < 50_000 ? 50 : 100);
    expect(roundToTick([{ date: days[0], price: 49_983 }, { date: days[0], price: 61_247 }], tick).map((p) => p.price)).toEqual([50_000, 61_200]);
    expect(roundToTick([{ date: days[0], price: 49_983 }], null)[0].price).toBe(49_983);
  });
  it("chữ trên chart: R:R sau phí, ngày bán được, kết quả", () => {
    const data = make((i) => (i === 12 ? { high: 112 } : {}));
    const texts = (market?: MarketRule) => buildDrawScene({ bars: data, digits: 2, selectedId: "v", market, primitives: [{ id: "v", createdAt: 0, toolType: "shape", kind: "long", points: P(110, 95) }] }).items.flatMap((x) => (x.kind === "tag" ? [x.text, ...(x.sub ? [x.sub] : [])] : []));
    expect(texts(stock)).toEqual(expect.arrayContaining(["Mua 100,00 · R:R 2, sau phí 1,8", `Bán được từ chiều ${days[7].slice(8)}/${days[7].slice(5, 7)} · chạm mục tiêu ${days[12].slice(8)}/${days[12].slice(5, 7)}: +2R trước phí`]));
    expect(texts()).toContain("Mua 100,00 · R:R 2");
  });
});
