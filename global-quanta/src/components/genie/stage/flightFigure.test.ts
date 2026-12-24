// T-229 F5 — đường bay hạ vào nhân vật trong bảng (cờ genieFigure): khung Thần đèn bay trôi về đúng eo + cỡ của nhân vật,
// thân khói mờ dần theo mức hạ cánh; bộ chạy báo mức hạ cánh cho bảng; cảnh hiện nhân vật đã thành hình theo mức đó.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { poseOf } from "../core/flight";
import { GenieScene, sceneGeom } from "./scene";
import { smokeParams } from "../core/smoke";
import { drawFlyingGenie, figureHome, landOf, panelBody, type GenieLook } from "./flightSmoke";
import { FlightDirector } from "./flightFx";

/** Canvas giả ghi tâm + độ đậm mỗi lần drawImage (đốm khói), dáng tô giả "đục toàn khung" để lấy đủ đốm. */
const fakeCtx = () => new Proxy({ getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(200) }), createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) } as Record<string, unknown>,
  { get: (o, k: string) => (k in o ? o[k] : () => {}), set: () => true }) as unknown as CanvasRenderingContext2D;
function recorder() {
  const at: { x: number; y: number; a: number }[] = []; let alpha = 1;
  const c = new Proxy({ drawImage: (_: unknown, x: number, y: number, w: number) => at.push({ x: x + w / 2, y: y + w / 2, a: alpha }), createRadialGradient: () => ({ addColorStop() {} }) } as Record<string, unknown>,
    { get: (o, k: string) => (k in o ? o[k] : () => {}), set: (_o, k: string, v: number) => { if (k === "globalAlpha") alpha = v; return true; } }) as unknown as CanvasRenderingContext2D;
  return { c, at };
}
const lamp = { x: 350, y: 752 }, hover = { x: 195, y: 290 }, scene = { left: 12, top: 56, width: 366, height: 300 };
const look = (o: Partial<GenieLook> = {}): GenieLook => ({ t: 1, tint: { hue: 42, grey: false }, scale: 168, lookX: 0, home: panelBody(scene), detail: 1, ...o });
const draw = (p: number, o: Partial<GenieLook> = {}) => { const r = recorder(); drawFlyingGenie(r.c, lamp, hover, poseOf(p), look(o)); return r.at; };
const weight = (d: { a: number }[]) => d.reduce((s, x) => s + x.a, 0);
const mean = (d: { x: number; y: number; a: number }[]) => { const w = weight(d); return { x: d.reduce((s, q) => s + q.x * q.a, 0) / w, y: d.reduce((s, q) => s + q.y * q.a, 0) / w }; };

beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation((() => fakeCtx()) as never); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); document.body.innerHTML = ""; });

describe("T-229 F5 đích hạ cánh", () => {
  it("figureHome trùng công thức nhân vật trong bảng khi đã thành hình (eo = bodyCy + 0,52 × bodyScale)", () => {
    const g = sceneGeom(366, 300), h = figureHome(scene);
    expect(h.waist.x).toBeCloseTo(12 + g.cx, 6); expect(h.waist.y).toBeCloseTo(56 + g.bodyCy + 0.52 * g.bodyScale, 6); expect(h.scale).toBeCloseTo(g.bodyScale, 6);
  });
  it("landOf: 0 khi đang bay giữa chừng, gần 1 cuối chuyến, không giảm", () => {
    expect(landOf(poseOf(0.5))).toBe(0); expect(landOf(poseOf(0.95))).toBeGreaterThan(0.99);
    let prev = 0; for (let p = 0; p <= 1; p += 0.02) { const k = landOf(poseOf(p)); expect(k).toBeGreaterThanOrEqual(prev - 1e-9); prev = k; }
  });
  it("trước lúc hạ cánh: có hay không nhân vật đều vẽ y nhau", () => {
    const fig = figureHome(scene);
    for (const p of [0.2, 0.5]) expect(draw(p, { figure: fig })).toEqual(draw(p));
  });
  it("đang hạ cánh: đốm khói quanh đúng nhân vật (tâm gần eo, trên eo nửa thân) và mờ dần, thay vì tụ về đám mây", () => {
    const fig = figureHome(scene), on = draw(0.86, { figure: fig }), off = draw(0.86);
    const m = mean(on.filter((d) => d.a > 0));
    expect(Math.abs(m.x - fig.waist.x)).toBeLessThan(fig.scale * 0.25);
    expect(m.y).toBeLessThan(fig.waist.y); expect(m.y).toBeGreaterThan(fig.waist.y - fig.scale * 1.1);
    expect(weight(on)).toBeLessThan(weight(off) * 0.5); // thân khói nhường chỗ cho nhân vật trong bảng
  });
});

describe("T-229 F5 bộ chạy báo mức hạ cánh", () => {
  let now = 0, queue: FrameRequestCallback[] = [];
  const run = (ms: number) => { for (const end = now + ms; now < end;) { now += 16; const q = queue; queue = []; q.forEach((cb) => cb(now)); } };
  const box = (left: number, top: number, width: number, height: number) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} }) as DOMRect;
  function setup(figure: boolean) {
    now = 0; queue = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb)); vi.stubGlobal("cancelAnimationFrame", () => { queue = []; });
    vi.spyOn(performance, "now").mockImplementation(() => now); vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    document.body.innerHTML = `<button class="genie-lamp"><svg></svg></button><div class="genie-overlay"><div class="genie-stage"><div class="genie-scene"></div></div></div>`;
    const lampEl = document.querySelector<HTMLElement>(".genie-lamp")!, overlay = document.querySelector<HTMLElement>(".genie-overlay")!, panel = document.querySelector<HTMLElement>(".genie-stage")!;
    lampEl.querySelector("svg")!.getBoundingClientRect = () => box(335, 745, 34, 34); panel.getBoundingClientRect = () => box(0, 0, 390, 716);
    panel.querySelector(".genie-scene")!.getBoundingClientRect = () => box(12, 60, 366, 300);
    const land = vi.fn();
    const d = new FlightDirector({ lamp: () => lampEl, tint: () => ({ hue: 42, grey: false }), tier: "lite", onSettled: vi.fn(), onLanded: vi.fn(), figure: () => figure, land });
    d.setStage(overlay); return { d, land };
  }
  it("có nhân vật: bay ra báo 0 → gần 1 (không có canvas vẫn báo); thu về báo giảm dần", () => {
    const { d, land } = setup(true); d.play(1); run(3500);
    const ks = land.mock.calls.map((c) => c[0] as number);
    expect(ks.length).toBeGreaterThan(20); expect(ks[0]).toBe(0); expect(Math.max(...ks)).toBeGreaterThan(0.9);
    land.mockClear(); d.play(-1); run(400);
    const back = land.mock.calls.map((c) => c[0] as number);
    expect(back.length).toBeGreaterThan(3); expect(back[back.length - 1]).toBeLessThan(back[0]);
  });
  it("không có nhân vật (cờ tắt): không báo gì", () => {
    const { d, land } = setup(false); d.play(1); run(3500);
    expect(land).not.toHaveBeenCalled();
  });
});

describe("T-229 F5 cảnh theo mức hạ cánh", () => {
  function canvas(log: string[]) {
    const c = document.createElement("canvas"), noop = () => undefined, grad = { addColorStop: noop };
    const ctx = new Proxy({}, {
      get: (_t, k: string) => (k === "createRadialGradient" ? () => grad : k === "createLinearGradient" ? (...a: number[]) => { if (a[0] === 0 && a[1] === -1 && a[3] === 0.12) log.push("skin"); return grad; }
        : (...a: unknown[]) => { if (k === "scale") log.push(`scale(${Math.round(Number(a[0]))})`); }),
      set: () => true,
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
    c.getBoundingClientRect = () => ({ width: 800, height: 500, left: 0, top: 0, right: 800, bottom: 500, x: 0, y: 0, toJSON: noop }) as DOMRect;
    return c;
  }
  const params = smokeParams({ hue: 42, turbulence: 1, density: 1, motion: 1, state: "live" } as never, "high");
  const scales = (log: string[]) => log.filter((l) => l.startsWith("scale(")).map((l) => Number(l.slice(6, -1)));
  function summoning(reveal: number | null) {
    const log: string[] = [], scene = new GenieScene(canvas(log), params);
    scene.resize(); scene.setFigure(true); scene.setFlightReveal(reveal); scene.setState("summoning");
    scene.renderOnce(0.1); scene.renderOnce(0.1); log.length = 0; scene.renderOnce(0.05); // formed ≈ 0,1: tự mọc thì còn nhỏ, sát miệng đèn
    return { scene, log, g: sceneGeom(800, 500) };
  }
  it("mức 0: chưa vẽ nhân vật (Thần đèn còn ở đường bay)", () => {
    const { scene, log } = summoning(0); expect(log).not.toContain("skin"); scene.dispose();
  });
  it("mức 0,5 giữa lúc triệu hồi: nhân vật đủ cỡ (đã thành hình), không mọc nhỏ từ đèn", () => {
    const { scene, log, g } = summoning(0.5);
    expect(log).toContain("skin");
    expect(Math.max(...scales(log))).toBeGreaterThanOrEqual(Math.floor(g.bodyScale * 0.95));
    scene.dispose();
  });
  it("không có đường bay (null): như F4 — triệu hồi mới 0,25 s thì nhân vật còn nhỏ", () => {
    const { scene, log, g } = summoning(null);
    expect(log).toContain("skin");
    expect(Math.max(...scales(log))).toBeLessThan(g.bodyScale * 0.8);
    scene.dispose();
  });
});
