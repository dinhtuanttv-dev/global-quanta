// T-222: Thần đèn khói. Canvas giả: ghi lại số đốm vẽ và vị trí; dáng tô giả là "đục toàn khung" nên lấy mẫu luôn đủ đốm.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { poseOf } from "../core/flight";
import { sceneGeom } from "./scene";
import { drawFlyingGenie, panelBody, smokeKit, type GenieLook } from "./flightSmoke";

let colors: string[] = [];
const fakeCtx = () => new Proxy({ getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(200) }), createRadialGradient: () => ({ addColorStop: (_: number, c: string) => colors.push(c) }), createLinearGradient: () => ({ addColorStop: (_: number, c: string) => colors.push(c) }) } as Record<string, unknown>,
  { get: (o, k: string) => (k in o ? o[k] : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
const recorder = () => {
  const at: { x: number; y: number }[] = [];
  const c = new Proxy({ drawImage: (_: unknown, x: number, y: number, w: number) => at.push({ x: x + w / 2, y: y + w / 2 }), createRadialGradient: () => ({ addColorStop() {} }) } as Record<string, unknown>, { get: (o, k: string) => (k in o ? o[k] : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
  return { c, at };
};
const lamp = { x: 350, y: 752 }, hover = { x: 195, y: 290 }, scene = { left: 12, top: 56, width: 366, height: 300 };
const look = (o: Partial<GenieLook> = {}): GenieLook => ({ t: 1, tint: { hue: 42, grey: false }, scale: 168, lookX: 0, home: panelBody(scene), detail: 1, ...o });
const draw = (p: number, o: Partial<GenieLook> = {}) => { const r = recorder(); drawFlyingGenie(r.c, lamp, hover, poseOf(p), look(o)); return r.at; };

beforeEach(() => { colors = []; vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => fakeCtx()) as never); });
afterEach(() => { vi.restoreAllMocks(); });

describe("Thần đèn khói", () => {
  it("chỗ nhập vào bảng trùng hình học của cảnh khói", () => {
    const g = sceneGeom(366, 300), b = panelBody(scene);
    expect(b.scale).toBe(g.bodyScale); expect(b.center).toEqual({ x: 12 + g.cx, y: 56 + g.bodyCy });
  });
  it("chưa cất cánh hoặc đã nhập xong: không vẽ gì", () => { expect(draw(0)).toHaveLength(0); expect(draw(1)).toHaveLength(0); });
  it("vừa ra: khói còn quanh miệng đèn; cuối chuyến: đốm khói nằm gọn trong vùng cảnh của bảng", () => {
    const near = draw(0.1); expect(near.length).toBeGreaterThan(100);
    for (const d of near) expect(Math.hypot(d.x - lamp.x, d.y - lamp.y)).toBeLessThan(260);
    const end = draw(0.93); expect(end.length).toBeGreaterThan(1500);
    const inside = end.filter((d) => d.x > 12 && d.x < 378 && d.y > 40 && d.y < 260).length; expect(inside / end.length).toBeGreaterThan(0.97);
  });
  it("máy yếu / tụt khung hình: số đốm giảm còn khoảng một nửa rồi một phần ba", () => {
    const full = draw(0.5).length, half = draw(0.5, { detail: 0.6 }).length, third = draw(0.5, { detail: 0.4 }).length;
    expect(half / full).toBeGreaterThan(0.4); expect(half / full).toBeLessThan(0.6); expect(third / full).toBeGreaterThan(0.25); expect(third / full).toBeLessThan(0.42);
  });
  it("màu theo khói trong bảng: đổi màu mới dựng lại; mất dữ liệu thì mọi màu bão hoà 0", () => {
    const red = smokeKit({ hue: 12, grey: false }); expect(smokeKit({ hue: 12.2, grey: false })).toBe(red); expect(smokeKit({ hue: 145, grey: false })).not.toBe(red);
    colors = []; smokeKit({ hue: 0, grey: true });
    const sat = colors.map((c) => /hsla?\([^,]+,([\d.]+)%/.exec(c)?.[1]).filter((x) => x != null); expect(sat.length).toBeGreaterThan(10); expect(sat.every((x) => x === "0")).toBe(true);
  });
  it("không có canvas: bỏ qua, không ném lỗi", () => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    expect(smokeKit({ hue: 99, grey: false })).toBeNull(); expect(draw(0.5, { tint: { hue: 99, grey: false } })).toHaveLength(0);
  });
});
