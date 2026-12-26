// T-252 — rà soát số liệu của vị thế, bước giá, đường tự kiểm và bám giá: mỗi bài là một trường hợp trước đây cho số sai.
import { describe, expect, it } from "vitest";
import { lineCheck, lineCheckText } from "./insight";
import { positionInfo, roundToTick, type MarketRule } from "./position";
import { buildDrawScene } from "./scene";
import { pickPoint, type Mapper, type SnapBar } from "./snap";

const days: string[] = [];
for (let t = Date.UTC(2026, 2, 2); days.length < 60; t += 86_400_000) if (new Date(t).getUTCDay() % 6) days.push(new Date(t).toISOString().slice(0, 10));
const make = (f: (i: number) => Partial<SnapBar>): SnapBar[] => days.map((date, i) => ({ date, open: 100, high: 101, low: 99, close: 100, ...f(i) }));
const stock: MarketRule = { index: false, daily: true, adjusted: true }, index: MarketRule = { index: true, daily: true };
const P = (target: number, stop: number, i = 5, end = 30, entry = 100) => [{ date: days[i], price: entry }, { date: days[end], price: target }, { date: days[end], price: stop }];
const at = (day: string) => Date.parse(`${day}T03:00:00Z`);

describe("kết quả vị thế", () => {
  it("lệnh chờ: chỉ tính từ nến khớp giá vào, T+2 đếm từ nến khớp; chưa khớp thì không có kết quả", () => {
    const data = make((i) => (i === 7 ? { high: 125, close: 120 } : i >= 8 && i < 12 ? { open: 110, low: 108, high: 112, close: 110 } : i === 12 ? { open: 97, low: 95, high: 98, close: 96 } : i > 12 ? { open: 97, low: 96, high: 98, close: 97 } : {}));
    const r = positionInfo("long", P(110, 90, 5, 40, 95), data, stock)!;
    expect([r.filled, r.sellFrom, r.result]).toEqual([days[12], days[14], null]);
    expect(positionInfo("long", P(110, 80, 5, 40, 90), data, stock)).toMatchObject({ filled: null, sellFrom: null, result: null, why: "unfilled", rr: 2 });
  });
  it("ngày T+2: giá buổi sáng chưa bán được nên mục tiêu chỉ tính theo đóng cửa, dừng tính theo giá xấu hơn; nến chưa đóng thì chờ", () => {
    const on = (b: Partial<SnapBar>, m = stock, n = 60) => positionInfo("long", P(110, 95), make((i) => (i === 7 ? b : {})).slice(0, n), m)!.result;
    expect(on({ high: 115 })).toBeNull();
    expect(on({ high: 115, close: 112 })).toEqual({ hit: "target", date: days[7], r: 2 });
    expect(on({ open: 90, low: 88, close: 90 })).toMatchObject({ hit: "stop", r: -2 });
    expect(on({ low: 94, close: 99 })).toMatchObject({ hit: "stop", r: -1 });
    expect(on({ low: 94, close: 94 }, { ...stock, forming: true }, 8)).toBeNull();
  });
  it("luôn xét trên nến ngày của mã; khung khác chỉ có R:R và lời nhắc", () => {
    const daily = make((i) => (i === 12 ? { high: 112 } : {})), weekly = daily.filter((_, i) => i % 5 === 0);
    expect(positionInfo("long", P(110, 95), weekly, { ...stock, daily: false, dailyBars: daily })).toMatchObject({ rr: 2, why: "frame", result: null, sellFrom: null });
    expect(positionInfo("long", P(110, 95), weekly, { ...stock, dailyBars: daily })!.result!.date).toBe(days[12]);
  });
  it("giá điều chỉnh sau ngày vẽ, hoặc chuỗi chưa điều chỉnh: không kết luận", () => {
    const data = make((i) => (i === 12 ? { low: 94 } : {})), m = { ...stock, actions: [days[20]] };
    expect(positionInfo("long", P(110, 95), data, m, at(days[8]))).toMatchObject({ why: "adjusted", result: null });
    expect(positionInfo("long", P(110, 95), data, m, at(days[20]))!.result).toMatchObject({ hit: "stop" }); // vẽ đúng ngày quyền: giá đã điều chỉnh rồi
    expect(positionInfo("long", P(110, 95), data, { ...stock, adjusted: false }, at(days[8]))!.result).toBeNull();
    expect(positionInfo("long", P(110, 95), data, { ...index, actions: [days[20]] }, at(days[8]))!.result).toMatchObject({ hit: "stop" });
  });
  it("mở cửa đã qua mục tiêu rồi mới rơi xuống dừng: lệnh chốt lời khớp trước, ngay ở giá mở cửa", () => {
    expect(positionInfo("long", P(110, 95), make((i) => (i === 12 ? { open: 112, high: 113, low: 94, close: 96 } : {})), stock)!.result).toEqual({ hit: "target", date: days[12], r: 2.4 });
  });
  it("mục tiêu hoặc dừng nằm sai phía: không báo lời lỗ", () => {
    expect(positionInfo("long", P(90, 95), make(() => ({})), stock)!.result).toBeNull();
    expect(positionInfo("long", P(110, 105), make(() => ({})), index)!.result).toBeNull();
  });
  it("chữ trên chart ghi rõ là trước phí; chỉ số thì không", () => {
    const data = make((i) => (i === 12 ? { high: 112 } : {}));
    const note = (market: MarketRule, createdAt = at(days[5])) => buildDrawScene({ bars: data, digits: 2, selectedId: "v", market, primitives: [{ id: "v", createdAt, toolType: "shape", kind: "long", points: P(110, 95) }] }).items.flatMap((x) => (x.kind === "tag" && x.text.includes("Dừng") ? [x.sub] : []))[0];
    expect(note(stock)).toMatch(/\+2R trước phí$/);
    expect(note(index)).toMatch(/\+2R$/);
    expect(note({ ...stock, actions: [days[30]] })).toBe("Giá đã điều chỉnh sau khi vẽ, kiểm lại ba mức");
    // Đã chỉnh lại ba mức sau ngày quyền: hết nhắc, có kết quả lại
    const again = buildDrawScene({ bars: data, digits: 2, selectedId: "v", market: { ...stock, actions: [days[30]] }, primitives: [{ id: "v", createdAt: at(days[5]), params: { pricedAt: at(days[31]) }, toolType: "shape", kind: "long", points: P(110, 95) }] }).items;
    expect(again.some((x) => x.kind === "tag" && /\+2R trước phí$/.test(x.sub ?? ""))).toBe(true);
    expect(note({ ...stock, daily: false })).toBe("Xem kết quả ở khung ngày");
  });
});

describe("bước giá", () => {
  const tick = () => 100, pos = (e: number, t: number, s: number) => [{ date: days[0], price: e }, { date: days[1], price: t }, { date: days[1], price: s }];
  it("làm tròn không làm ba mức trùng nhau", () => {
    expect(roundToTick(pos(60_010, 60_030, 59_990), tick, "long").map((p) => p.price)).toEqual([60_000, 60_100, 59_900]);
    expect(roundToTick(pos(60_010, 59_990, 60_030), tick, "short").map((p) => p.price)).toEqual([60_000, 59_900, 60_100]);
  });
  it("mã đổi sàn: bước giá theo ngày đặt lệnh", () => {
    const byDay = (p: number, day: string) => (day < days[5] ? 100 : p < 50_000 ? 50 : 100), at0 = (i: number) => roundToTick([{ date: days[i], price: 20_040 }, { date: days[9], price: 22_060 }, { date: days[9], price: 19_020 }], byDay, "long").map((p) => p.price);
    expect([at0(4), at0(5)]).toEqual([[20_000, 22_100, 19_000], [20_050, 22_050, 19_000]]);
  });
  it("giá vừa bám vào nến (đã điều chỉnh, không theo bước) được giữ nguyên", () => {
    expect(roundToTick(pos(60_013.27, 70_013, 55_013), tick, "long", (p) => p.price === 60_013.27).map((p) => p.price)).toEqual([60_013.27, 70_000, 55_000]);
  });
});

describe("đường tự kiểm", () => {
  const line = (f: (i: number) => Partial<SnapBar>, reach: "segment" | "ray" | "extended" = "segment", a = 0, b = 29) => lineCheck({ date: days[a], price: 100 }, { date: days[b], price: 100 }, make(f), reach);
  const above = { open: 106, high: 108, low: 105, close: 106 }, below = { open: 94, high: 95, low: 92, close: 94 };
  it("vai trò theo phía của giá hiện tại, không theo số đông quá khứ; vượt đếm cả hai chiều", () => {
    expect(line((i) => (i < 25 ? above : below))).toMatchObject({ role: "resistance", breaks: 1 });
    expect(line((i) => (i < 8 || i > 15 ? above : below))).toMatchObject({ role: "support", breaks: 2 });
  });
  it("râu xuyên qua đường rồi đóng cửa lại phía cũ là chạm, không phải vượt", () => {
    expect(line((i) => (i === 12 ? { ...above, low: 90 } : above))).toMatchObject({ touches: 1, breaks: 0 });
  });
  it("tia kéo về bên trái chỉ xét phần nó đi qua, không so với giá hiện tại; đường mở rộng xét cả chuỗi", () => {
    const f = (i: number) => (i === 5 || i === 50 ? { ...above, low: 100 } : above);
    expect(line(f, "ray", 30, 20)).toMatchObject({ touches: 1, gapPct: null });
    expect(line(f, "extended", 20, 30)).toMatchObject({ touches: 2 });
    expect(line(f, "ray", 20, 30)).toMatchObject({ touches: 1 });
  });
  it("thang logarit: đường thẳng trên màn hình được tính theo logarit của giá", () => {
    const bars = make((i) => { const c = 100 * 2 ** (i / 59); return { open: c, high: c * 1.004, low: c, close: c * 1.002 }; }), a = { date: days[0], price: 100 }, b = { date: days[59], price: 200 };
    expect(lineCheck(a, b, bars, "segment", true)!.breaks).toBe(0);
    expect(Math.abs(lineCheck(a, { date: days[20], price: 100 * 2 ** (20 / 59) }, bars, "ray", true)!.gapPct!)).toBeLessThan(0.5);
    expect(Math.abs(lineCheck(a, { date: days[20], price: 100 * 2 ** (20 / 59) }, bars, "ray")!.gapPct!)).toBeGreaterThan(5);
  });
  it("điểm neo nằm trước nến đầu đã tải: không nói gì", () => {
    expect(lineCheck({ date: "2020-01-01", price: 50 }, { date: days[20], price: 100 }, make(() => ({})), "ray")).toBeNull();
    expect(lineCheckText(line(() => above)!)).toMatch(/^Đỡ: chạm 0 lần, đóng cửa vượt 0 lần/);
  });
});

it("chart đường: chỉ bám giá đóng cửa, không bám giá cao / thấp không nhìn thấy", () => {
  const m: Mapper = { toPx: (p) => ({ x: 0, y: 200 - p.price }), toDomain: (_x, y) => ({ date: days[0], price: 200 - y }) }, bar = make(() => ({}))[0];
  expect(pickPoint(m, { x: 0, y: 200 - 101.2 }, () => bar, "strong", 9)!.point.price).toBe(101);
  expect(pickPoint(m, { x: 0, y: 200 - 101.2 }, () => bar, "strong", 9, true)!.point.price).toBe(100);
});
