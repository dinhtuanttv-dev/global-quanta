// @vitest-environment node
// T-247 — 10 lỗi đúng sai của công cụ vẽ. Mỗi mục dưới đây LỖI trên mã trước khi sửa (đã chạy đối chiếu với main 615ed791).
import { afterEach, describe, expect, it, vi } from "vitest";
import { DrawingManager, sanitizePrimitives, shiftPrimitive, type DomainPoint, type DrawnPrimitive, type ShapeMarking, type Trendline } from "../DrawingManager";
import { shapeScene } from "./shapes";
import * as shapes from "./shapes";
import { futureDates } from "../chart/futureDates";
import { buildScene, type SceneInput } from "../chart/buildScene";
import { DEFAULT_LAYER_STATE } from "../LayerManager";
import { EMPTY_SMC } from "../AnalysisController";
import { Renderer, type OverlayPrimitive } from "../chart/OverlayPrimitive";
import type { SceneItem } from "../chart/scene";
import { drawingAlert } from "../alerts/alertCenter";
import { cloudLimitReason, CLOUD_MAX_BYTES, CLOUD_MAX_PRIMITIVES, syncDrawings } from "../chartDrawingsStore";
import { TouchGate } from "./touchGate";
import { MarketApiError } from "../../../services/marketDataClient";
// @ts-expect-error -- module JS của Gateway (không có khai báo kiểu)
import { sanitizeChartPrimitives } from "../../../../backend/src/market/watchlists/userChartState.js";

const fetchJson = vi.hoisted(() => vi.fn());
vi.mock("../../../services/marketDataClient", async (orig) => ({ ...(await orig<object>()), fetchMarketJson: fetchJson, isMarketGatewayEnabled: () => true }));
vi.mock("../../../services/api", async (orig) => ({ ...(await orig<object>()), getAccessToken: async () => "phien-thu" }));
const kho = new Map<string, string>();
vi.mock("../userScope", () => ({ userScope: () => "guest", readScoped: (k: string) => kho.get(k) ?? null, writeScoped: (k: string, v: string) => { kho.set(k, v); } }));
afterEach(() => { fetchJson.mockReset(); kho.clear(); });

/** 60 nến ngày (bỏ cuối tuần), giá đóng cửa đi ngang quanh 100. */
const dates: string[] = [];
for (let t = Date.UTC(2026, 7, 3); dates.length < 60; t += 86_400_000) if (new Date(t).getUTCDay() % 6) dates.push(new Date(t).toISOString().slice(0, 10));
const bars = dates.map((date) => ({ date, open: 100, high: 101, low: 99, close: 100, volume: 1000 }));
const ahead = futureDates(dates), all = [...dates, ...ahead], LAST = dates.length - 1;
const pt = (i: number, price: number): DomainPoint => ({ date: all[i], price });
const textOf = (items: SceneItem[]) => items.flatMap((x) => (x.kind === "text" ? [x.label.text] : []));
const line = (a: DomainPoint, b: DomainPoint): Trendline => ({ id: "t", toolType: "trendline", p1: a, p2: b, createdAt: 1 });

describe("1 · chiều cảnh báo cắt đường xu hướng", () => {
  // Đường 100 (nến 0) -> 110 (nến 40): tại nến cuối (59) = 114,75. Giá 120 đang TRÊN -> báo khi thủng xuống.
  const up = line(pt(0, 100), pt(40, 110));
  it("danh sách ngày kèm 300 phiên tương lai: vẫn tính đường tại nến cuối thật", () => {
    expect(drawingAlert(up, 120, "D", all, LAST)?.condition).toMatchObject({ type: "line", side: "below" });
    expect(drawingAlert(up, 112, "D", all, LAST)?.condition).toMatchObject({ side: "above" });
    const down = line(pt(0, 110), pt(40, 100)); // tại nến cuối = 95,25
    expect(drawingAlert(down, 90, "D", all, LAST)?.condition).toMatchObject({ side: "above" });
    expect(drawingAlert(down, 97, "D", all, LAST)?.condition).toMatchObject({ side: "below" });
  });
  it("điểm neo thứ hai nằm ở tương lai: nội suy tới hôm nay, không lấy giá ở tương lai", () => {
    expect(drawingAlert(line(pt(20, 100), pt(98, 178)), 145, "D", all, LAST)?.condition).toMatchObject({ side: "below" }); // hôm nay = 139
  });
  it("hình vẽ khung Ngày, đặt cảnh báo khi xem khung Tuần (ngày neo không trùng nến tuần)", () => {
    const weeks = dates.filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 1);
    const d = line({ date: dates[2], price: 100 }, { date: dates[32], price: 130 }); // tuần cuối (nến 55) ≈ 155
    expect(drawingAlert(d, 140, "W", weeks)?.condition).toMatchObject({ side: "above" });
  });
});

describe("2 · hình không lên được tài khoản", () => {
  const stroke = (id: string, n = 400): ShapeMarking => {
    const points = Array.from({ length: n }, (_, k) => ({ date: dates[Math.floor((k / n) * 40)], price: 113_500.123456789 + 900 * Math.sin(k / 9) }));
    return { id, toolType: "shape", kind: "brush", points, createdAt: 1 };
  };
  it("nét cọ được gọn mà không đổi hình: mỗi hoành độ giữ điểm đầu, cao nhất, thấp nhất, cuối", () => {
    const raw = stroke("a"), [slim] = sanitizePrimitives([raw]) as ShapeMarking[];
    expect(slim.points.length).toBeLessThan(raw.points.length / 2.4);
    for (const d of new Set(raw.points.map((p) => p.date))) {
      const r = raw.points.filter((p) => p.date === d).map((p) => p.price), s = slim.points.filter((p) => p.date === d).map((p) => p.price);
      expect(Math.abs(Math.max(...s) - Math.max(...r))).toBeLessThan(1);
      expect(Math.abs(Math.min(...s) - Math.min(...r))).toBeLessThan(1);
      expect(Math.abs(s[0] - r[0])).toBeLessThan(1);
      expect(Math.abs(s[s.length - 1] - r[r.length - 1])).toBeLessThan(1);
    }
    expect(sanitizePrimitives([slim])).toEqual([slim]); // gọn lần nữa không đổi
  });
  it("10 nét cọ dài vẫn trong mức 64 KB của máy chủ (trước đây nét thứ 4 đã quá)", () => {
    const list = sanitizePrimitives(Array.from({ length: 10 }, (_, i) => stroke(`s${i}`)));
    expect(cloudLimitReason(list)).toBeNull();
    expect(sanitizeChartPrimitives(list)).toHaveLength(10);
    expect(cloudLimitReason(Array.from({ length: 10 }, (_, i) => stroke(`s${i}`)))).toMatch(/64 KB/); // chưa gọn: quá mức
  });
  it("máy chủ từ chối (400) -> trạng thái rejected + lý do, hình còn nguyên trên máy và vẫn chờ đồng bộ; mất mạng -> local", async () => {
    fetchJson.mockRejectedValueOnce(new MarketApiError("Dữ liệu hình vẽ quá lớn (tối đa 64KB/mã).", 400, {}));
    const list = [line(pt(1, 1), pt(5, 2))];
    expect(await syncDrawings("FPT", list)).toMatchObject({ state: "rejected", reason: expect.stringContaining("quá lớn"), primitives: list });
    expect(JSON.parse(kho.get("gq.ta.drawings.v1:FPT")!)).toMatchObject({ dirty: true, primitives: list });
    fetchJson.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await syncDrawings("FPT", list)).toMatchObject({ state: "local" });
  });
});

describe("3 · hình thứ 101 trở đi", () => {
  const many = Array.from({ length: 103 }, (_, i) => ({ ...line(pt(1, i), pt(5, i + 1)), id: `h${i}` }));
  it("nạp lại đủ 103 hình", () => {
    const m = new DrawingManager();
    m.replaceAll(many);
    expect(m.getPrimitives().map((p) => p.id)).toEqual(many.map((p) => p.id));
  });
  it("vượt mức của tài khoản: không gửi (máy chủ sẽ cắt mất 3 hình mới nhất), báo lý do, giữ trên máy", async () => {
    expect(CLOUD_MAX_PRIMITIVES).toBe(100); // mức của máy chủ trước T-248
    expect(CLOUD_MAX_BYTES).toBe(64 * 1024);
    expect(await syncDrawings("HPG", many)).toMatchObject({ state: "rejected", reason: expect.stringContaining("103") });
    expect(fetchJson).not.toHaveBeenCalled();
    expect(JSON.parse(kho.get("gq.ta.drawings.v1:HPG")!).primitives).toHaveLength(103);
  });
});

describe("4 · dời hình của khung khác", () => {
  const weeks = dates.filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 1), wall = [...weeks, ...futureDates(weeks)];
  it("hình khung Ngày dời 2 nến ở khung Tuần: cả hai đầu đi đúng 14 ngày", () => {
    const q = shiftPrimitive(line({ date: "2026-08-12", price: 10 }, { date: "2026-09-04", price: 12 }), 2, 1, wall);
    expect(q).toEqual({ p1: { date: "2026-08-26", price: 11 }, p2: { date: "2026-09-18", price: 13 } });
  });
  it("chỉ kéo dọc: ngày giữ nguyên; chạm mép dữ liệu: cả hình dừng, không méo", () => {
    expect(shiftPrimitive(line({ date: "2026-08-12", price: 10 }, { date: "2026-09-04", price: 12 }), 0, 3, wall)).toEqual({ p1: { date: "2026-08-12", price: 13 }, p2: { date: "2026-09-04", price: 15 } });
    expect(shiftPrimitive(line(pt(2, 1), pt(10, 2)), -9, 0, all)).toEqual({ p1: pt(0, 1), p2: pt(8, 2) });
  });
  it("hình khung phút dời ở khung Ngày giữ giờ phút", () => {
    const a = { date: `${dates[10]}T10:15:00+07:00`, price: 1 }, b = { date: `${dates[12]}T14:00:00+07:00`, price: 2 };
    expect(shiftPrimitive(line(a, b), 3, 0, all)).toEqual({ p1: { ...a, date: `${dates[13]}T10:15:00+07:00` }, p2: { ...b, date: `${dates[15]}T14:00:00+07:00` } });
  });
});

describe("5, 6 · điểm neo ở tương lai", () => {
  it("đo ra tương lai đếm đủ nến", () => {
    expect(textOf(shapeScene("measure", [pt(LAST - 4, 100), pt(LAST + 20, 110)], undefined, { bars }))[0]).toContain("24 nến");
    expect(textOf(shapeScene("dateRange", [pt(LAST - 4, 100), pt(LAST + 20, 110)], undefined, { bars }))).toEqual(["24 nến"]);
  });
  it("kênh song song: bề rộng đúng khi điểm 2 nằm ở tương lai", () => {
    // đường gốc 100 -> 120 trong 40 nến (0,5 / nến); điểm 3 ở giữa (nến 59, đường gốc = 110) giá 100 -> kênh lệch −10
    const s = shapeScene("channel", [pt(LAST - 20, 100), pt(LAST + 20, 120), pt(LAST, 100)], undefined, { bars }).filter((x) => x.kind === "segment");
    expect(s[1]).toMatchObject({ a: { price: 90 }, b: { price: 110 } });
  });
});

describe("7 · vị thế Mua / Bán đúng phía", () => {
  it("bấm mục tiêu sai phía -> lật sang đúng phía, R:R vẫn 2", () => {
    const m = new DrawingManager();
    m.addShapePoint("long", pt(1, 100));
    expect(m.addShapePoint("long", pt(5, 90))!.points.map((p) => p.price)).toEqual([100, 110, 95]);
    m.addShapePoint("short", pt(1, 100));
    expect(m.addShapePoint("short", pt(5, 110))!.points.map((p) => p.price)).toEqual([100, 90, 105]);
  });
  it("kéo mục tiêu / dừng / giá vào không vượt qua nhau; hình khác không bị kẹp", () => {
    const P = [pt(1, 100), pt(5, 110), pt(5, 95)], mv = (k: shapes.ShapeKind, i: number, v: number, p = P) => shapes.movePoint(k, p, i, pt(6, v))[i].price;
    expect(mv("long", 1, 80)).toBeCloseTo(100.1, 6);
    expect(mv("long", 2, 130)).toBeCloseTo(99.9, 6);
    expect(mv("long", 0, 130)).toBeCloseTo(109.9, 6);
    expect(mv("long", 0, 60)).toBeCloseTo(95.1, 6);
    expect(mv("long", 1, 125)).toBe(125);
    expect(mv("short", 1, 130, [pt(1, 100), pt(5, 90), pt(5, 105)])).toBeCloseTo(99.9, 6);
    expect(mv("channel", 1, 5)).toBe(5);
  });
});

describe("8 · chụm hai ngón khi đang cầm công cụ", () => {
  const e = (pointerId: number, clientX = 0, pointerType = "touch") => ({ pointerId, pointerType, clientX, clientY: 0 });
  it("một ngón chạm rồi nhấc = một điểm; chuột đặt ngay", () => {
    const g = new TouchGate();
    expect(g.press(e(1, 0, "mouse"))).toBe("now");
    expect(g.press(e(2))).toBe("wait");
    expect(g.release(e(2, 4))).toBe(true);
  });
  it("hai ngón: không ngón nào thành điểm, kể cả ngón nhấc sau cùng; nhấc hết mới nhận chạm mới", () => {
    const g = new TouchGate();
    g.press(e(1)); expect(g.press(e(2, 80))).toBe("multi");
    expect(g.release(e(1))).toBe(false);
    expect(g.press(e(3))).toBe("multi");
    expect(g.release(e(3))).toBe(false);
    expect(g.release(e(2, 80))).toBe(false);
    expect(g.press(e(4))).toBe("wait");
    expect(g.release(e(4))).toBe(true);
  });
  it("vuốt quá 10 px hoặc trình duyệt giành cử chỉ: không đặt điểm", () => {
    const g = new TouchGate();
    g.press(e(1)); g.move(e(1, 40)); expect(g.release(e(1))).toBe(false);
    g.press(e(2)); g.cancel(2); expect(g.release(e(2))).toBe(false);
    expect(g.multiTouch).toBe(false);
  });
});

/** Bộ vẽ thật với canvas giả: trả về chữ đã vẽ + vị trí. */
function render(items: SceneItem[], W = 300, H = 200, x = (d: string) => 10 + all.indexOf(d) * 5) {
  const out: { text: string; x: number; y: number }[] = [];
  const ctx = new Proxy({ measureText: (t: string) => ({ width: t.length * 5 }), fillText: (text: string, tx: number, ty: number) => out.push({ text, x: tx, y: ty }) } as Record<string, unknown>,
    { get: (o, k: string) => o[k] ?? (() => undefined), set: (o, k: string, v) => { o[k] = v; return true; } });
  const owner = { scene: { items }, x, y: (p: number) => 200 - p, xAt: () => null, pt: () => null, probe: () => null } as unknown as OverlayPrimitive;
  new Renderer(owner).draw({ useMediaCoordinateSpace: (f: (a: unknown) => void) => f({ context: ctx, mediaSize: { width: W, height: H } }) } as never);
  return out;
}
describe("9 · nhãn số đo sát mép", () => {
  it("chữ tràn mép phải thì dời vào trong khung", () => {
    const items = shapeScene("measure", [pt(40, 80), pt(57, 120)], undefined, { bars }); // điểm cuối x = 295 / 300
    const [l] = render(items).filter((t) => t.text.includes("nến"));
    expect(l).toBeDefined();
    expect(l.x + l.text.length * 5).toBeLessThanOrEqual(300);
  });
  it("sát mép trên cũng còn; điểm neo đã ra khỏi khung thì ẩn như cũ", () => {
    expect(render(shapeScene("measure", [pt(10, 150), pt(20, 199)], undefined, { bars })).some((t) => t.text.includes("nến"))).toBe(true);
    expect(render(shapeScene("measure", [pt(40, 80), pt(70, 120)], undefined, { bars })).some((t) => t.text.includes("nến"))).toBe(false);
  });
});

describe("10 · Fibonacci thời gian", () => {
  const scene = (anchor: string) => buildScene({
    bars, timeframe: "D", smc: EMPTY_SMC, wyckoff: null, layers: DEFAULT_LAYER_STATE, primitives: [{ id: "z", toolType: "fibTimeZone", anchor: { date: anchor, price: 100 }, createdAt: 1 } as DrawnPrimitive],
    draft: null, elliottDraft: [], fibExtension: false,
  } as unknown as SceneInput).items.flatMap((x) => (x.kind === "vline" && x.label ? [[x.label.text, x.t]] : []));
  it("vạch đếm tiếp ra tương lai", () => {
    expect(scene(dates[LAST - 5])).toEqual([1, 2, 3, 5, 8, 13, 21, 34, 55, 89].map((n) => [String(n), all[LAST - 5 + n]]));
  });
  it("neo đặt ở khung khác (ngày nghỉ / giữa hai nến) vẫn hiện", () => {
    const sat = dates.findIndex((d, i) => i > 0 && Date.parse(d) - Date.parse(dates[i - 1]) > 86_400_000 * 2);
    const day = new Date(Date.parse(dates[sat - 1]) + 86_400_000).toISOString().slice(0, 10);
    expect(scene(day)[0]).toEqual(["1", dates[sat]]);
  });
});
