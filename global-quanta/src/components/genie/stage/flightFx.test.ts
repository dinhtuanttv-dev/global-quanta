// T-222: bộ chạy đường bay trong DOM (không WebGL, không canvas -> đúng nhánh dự phòng). Quan trọng nhất: xong chuyến thì bảng sạch style, không còn lớp phủ.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cssRgb, flightGeom, shadesOf, sweepOrder } from "../core/flight";
import { FlightDirector, parseRgb, patchesOf, scatter } from "./flightFx";
import { STRIDE } from "./flightGl";
import { drawVortex } from "./flightScene";

let now = 0, queue: FrameRequestCallback[] = [];
const run = (ms: number) => { for (const end = now + ms; now < end;) { now += 16; const q = queue; queue = []; q.forEach((cb) => cb(now)); } };
const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;

function setup(tier: "full" | "lite" = "lite") {
  document.body.innerHTML = `<button class="genie-lamp"><svg></svg></button><div class="genie-overlay"><div class="genie-stage"><div class="genie-scene"></div><input value="FPT thế nào?"><p>Xin chào</p></div></div>`;
  const lamp = document.querySelector<HTMLElement>(".genie-lamp")!, overlay = document.querySelector<HTMLElement>(".genie-overlay")!, panel = document.querySelector<HTMLElement>(".genie-stage")!;
  lamp.querySelector("svg")!.getBoundingClientRect = () => box(335, 745, 34, 34); panel.getBoundingClientRect = () => box(0, 0, 390, 716);
  panel.querySelector(".genie-scene")!.getBoundingClientRect = () => box(12, 60, 366, 300);
  const cb = { onSettled: vi.fn(), onLanded: vi.fn() };
  return { d: new FlightDirector({ lamp: () => lamp, tint: () => ({ hue: 42, grey: false }), tier, ...cb }), lamp, overlay, panel, ...cb };
}
const layers = () => document.querySelectorAll('[data-testid="genie-flight"]').length;

beforeEach(() => {
  now = 0; queue = [];
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb)); vi.stubGlobal("cancelAnimationFrame", () => { queue = []; });
  vi.spyOn(performance, "now").mockImplementation(() => now); vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.innerHTML = ""; });

describe("FlightDirector", () => {
  it("bay ra: gọi onSettled một lần, gỡ lớp phủ và mọi style tạm; nội dung ô hỏi còn nguyên", () => {
    const s = setup(); s.d.setStage(s.overlay); s.d.play(1); run(600);
    expect(layers()).toBe(1); expect(s.overlay.dataset.flying).toBe("true"); expect(s.onSettled).not.toHaveBeenCalled();
    run(3000);
    expect(s.onSettled).toHaveBeenCalledTimes(1); expect(s.onLanded).not.toHaveBeenCalled(); expect(layers()).toBe(0);
    expect(s.overlay.dataset.flying).toBeUndefined(); expect(s.panel.style.transform).toBe(""); expect(s.panel.style.opacity).toBe(""); expect(s.overlay.style.getPropertyValue("--gf-dim")).toBe("");
    expect(s.panel.querySelector("input")!.value).toBe("FPT thế nào?");
  });
  it("bấm dồn khi đang bay: chỉ một lớp phủ, tiến độ không nhảy, kết ở đúng chiều cuối cùng", () => {
    const s = setup(); s.d.setStage(s.overlay); s.d.play(1); run(1000);
    const p = s.d.progress; expect(p).toBeGreaterThan(0.3);
    s.d.play(-1); s.d.play(1); s.d.play(-1); expect(s.d.progress).toBe(p); expect(layers()).toBe(1);
    run(2500); expect(s.onLanded).toHaveBeenCalledTimes(1); expect(s.onSettled).not.toHaveBeenCalled(); expect(layers()).toBe(0);
  });
  it("bảng chưa gắn: chờ, gắn xong mới kết và về đích", () => {
    const s = setup(); s.d.play(1); run(6000); expect(s.onSettled).not.toHaveBeenCalled(); expect(s.d.progress).toBeCloseTo(0.3, 6);
    s.d.setStage(s.overlay); run(2500); expect(s.onSettled).toHaveBeenCalledTimes(1);
  });
  it("tab bị ẩn giữa chừng: về đích ngay, không treo", () => {
    const s = setup(); s.d.setStage(s.overlay); s.d.play(1); run(400);
    const spy = vi.spyOn(document, "hidden", "get").mockReturnValue(true); document.dispatchEvent(new Event("visibilitychange")); spy.mockRestore();
    expect(s.onSettled).toHaveBeenCalledTimes(1); expect(layers()).toBe(0);
  });
  it("dispose: dọn sạch, không gọi callback", () => {
    const s = setup("full"); s.d.setStage(s.overlay); s.d.play(1); run(900); s.d.dispose(); run(3000);
    expect(layers()).toBe(0); expect(s.onSettled).not.toHaveBeenCalled(); expect(s.onLanded).not.toHaveBeenCalled(); expect(s.panel.getAttribute("style") ?? "").toBe("");
  });
});

describe("bản đồ hạt", () => {
  it("parseRgb: rgb / rgba / gần trong suốt / định dạng lạ", () => {
    expect(parseRgb("rgb(255, 0, 51)")).toEqual([1, 0, 0.2]); expect(parseRgb("rgba(255,255,255,0.11)")).toEqual([1, 1, 1]);
    expect(parseRgb("rgba(0, 0, 0, 0)")).toBeNull(); expect(parseRgb("color(srgb 1 0 0)")).toBeNull();
  });
  it("scatter: đúng số hạt, mọi đích nằm trong bảng, thứ tự quét khớp vị trí", () => {
    const s = setup(), g = flightGeom({ x: 350, y: 752 }, { left: 12, top: 60, width: 366, height: 300 }, { left: 0, top: 0, width: 390, height: 716 });
    const data = scatter(patchesOf(s.panel, 390, 800, shadesOf({ hue: 42, grey: false })), g, 300); expect(data.length).toBe(300 * STRIDE);
    for (let i = 0; i < 300; i++) {
      const [x, y, o] = data.slice(i * STRIDE, i * STRIDE + 3);
      expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(390); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(716);
      expect(Math.abs(o - sweepOrder(g, x, y))).toBeLessThan(1e-4);
    }
    expect(scatter([], g, 300).length).toBe(0);
  });
  it("hạt của cảnh khói theo màu Thần đèn, hạt chữ giữ màu chữ thật", () => {
    const s = setup(); (s.panel.querySelector("p") as HTMLElement).style.color = "rgb(255, 0, 51)";
    const red = shadesOf({ hue: 12, grey: false }), all = patchesOf(s.panel, 390, 800, red);
    const fills = all.filter((p) => p.kind === "fill").map((p) => p.rgb); expect(fills.length).toBeGreaterThan(1);
    for (const c of fills) expect([red.main, red.light]).toContainEqual(c);
    for (const p of all.filter((q) => q.kind === "text")) expect([red.main, red.light, red.deep]).not.toContainEqual(p.rgb);
  });
});

describe("vòng xoáy", () => {
  const strokes = (hue: number, p: number, grey = false) => {
    const o: Record<string, unknown> = {}, out: { color: unknown; a: number }[] = [];
    const c = new Proxy(o, { get: (t, k: string) => (k === "stroke" ? () => out.push({ color: t.strokeStyle, a: Number(t.globalAlpha) }) : k in t ? t[k] : () => {}) }) as unknown as CanvasRenderingContext2D;
    drawVortex(c, { x: 195, y: 206 }, { x: 195, y: 358 }, 1, p, 1, shadesOf({ hue, grey })); return out;
  };
  it("mọi nét chỉ dùng ba sắc của Thần đèn và có đủ cả ba", () => {
    for (const [hue, grey] of [[42, false], [12, false], [145, false], [42, true]] as const) {
      const s = shadesOf({ hue, grey }); expect(new Set(strokes(hue, 0.4, grey).map((q) => q.color))).toEqual(new Set([s.deep, s.main, s.light].map(cssRgb)));
    }
  });
  it("dịu lại khi chữ trong bảng hiện để không lấn chữ", () => {
    const sum = (p: number) => strokes(42, p).reduce((n, q) => n + q.a, 0); expect(sum(0.8)).toBeLessThan(sum(0.4) * 0.65);
  });
});
