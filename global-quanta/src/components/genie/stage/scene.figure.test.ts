// T-229 F3 — GenieScene.setFigure: bật thì vẽ nhân vật (figureDraw) thay đám mây hạt thân, lớp WebGL nhận formed = 0
// (hạt thân thành khói tự do); tắt (mặc định) thì y như main.
import { afterEach, describe, expect, it, vi } from "vitest";
import { GenieScene, type ParticleLayer, type SmokeFrame } from "./scene";
import { smokeParams } from "../core/smoke";

afterEach(() => { vi.restoreAllMocks(); });

/** Canvas 2D giả ghi lệnh: chỉ cần biết nhân vật có được vẽ không (gradient da 0,−1 → 0,0,12 là của figureDraw). */
function canvas(log: string[]): HTMLCanvasElement {
  const c = document.createElement("canvas"), noop = () => undefined, grad = { addColorStop: noop };
  const ctx = new Proxy({}, {
    get: (_t, k: string) => (k === "createRadialGradient" ? () => grad : k === "createLinearGradient" ? (...a: number[]) => { log.push(`lg(${a.join(",")})`); return grad; } : (...a: unknown[]) => { if (k === "drawImage") log.push(`img(${a[3]})`); if (k === "scale") log.push(`scale(${Math.round(Number(a[0]))})`); }),
    set: (_t, k: string, v: unknown) => { if (k === "fillStyle" && v === "rgb(255,253,242)") log.push("eye-white"); return true; },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
  c.getBoundingClientRect = () => ({ width: 800, height: 500, left: 0, top: 0, right: 800, bottom: 500, x: 0, y: 0, toJSON: noop }) as DOMRect;
  return c;
}
const params = smokeParams({ hue: 42, turbulence: 1, density: 1, motion: 1, state: "closed" } as never, "medium");
const SKIN = "lg(0,-1,0,0.12)";
function formedScene(figure: boolean | null, log: string[]) {
  const scene = new GenieScene(canvas(log), params); scene.resize();
  if (figure != null) scene.setFigure(figure);
  scene.setState("idle"); for (let i = 0; i < 40; i++) scene.renderOnce(0.1); // đủ lâu để thành hình
  return scene;
}

describe("T-229 F3 GenieScene × nhân vật", () => {
  it("mặc định (cờ tắt): không vẽ nhân vật, hạt thân tụ thành đám mây như main", () => {
    const log: string[] = [], scene = formedScene(null, log);
    log.length = 0; scene.renderOnce(0.05);
    expect(log).not.toContain(SKIN);
    expect(log.filter((l) => l === "img(7)").length).toBeGreaterThan(100); // hạt thân cỡ 7 px
    scene.dispose();
  });
  it("bật: vẽ nhân vật (da + lòng trắng mắt), không còn hạt thân cỡ 7 px", () => {
    const log: string[] = [], scene = formedScene(true, log);
    log.length = 0; scene.renderOnce(0.05);
    expect(log).toContain(SKIN); expect(log).toContain("eye-white");
    expect(log.filter((l) => l === "img(7)").length).toBe(0);
    expect(log.filter((l) => l.startsWith("img(")).length).toBeLessThan(800); // hạt thân không vẽ thành khói tự do (chỉ còn khói tự do + đuôi)
    // Nhân vật vẽ trong hệ toạ độ đơn vị: phải phóng theo cỡ thân (hàng chục px), không ở tỷ lệ 1 (vô hình trên màn).
    const big = log.filter((l) => /^scale\(\d+\)$/.test(l) && Number(l.slice(6, -1)) >= 40);
    expect(big.length).toBeGreaterThan(0);
    scene.dispose();
  });
  it("tắt lại giữa chừng: về đám mây hạt", () => {
    const log: string[] = [], scene = formedScene(true, log);
    scene.setFigure(false); for (let i = 0; i < 30; i++) scene.renderOnce(0.1);
    log.length = 0; scene.renderOnce(0.05);
    expect(log).not.toContain(SKIN); expect(log.filter((l) => l === "img(7)").length).toBeGreaterThan(100);
    scene.dispose();
  });
  it("lớp WebGL: bật thì formed = 0 (hạt thân thành khói tự do), tắt thì formed > 0 như main; nhân vật vẫn vẽ ở lớp 2D", () => {
    for (const on of [false, true]) {
      const log: string[] = [], scene = new GenieScene(canvas(log), params), frames: SmokeFrame[] = [];
      scene.resize(); scene.setFigure(on);
      const layer: ParticleLayer = { resize: vi.fn(), setCount: vi.fn(), render: (f) => { frames.push(f); }, dispose: vi.fn(), lost: false };
      scene.attachLayer(layer); scene.setState("idle");
      // Có nhân vật: lớp chỉ giữ phần khói tự do (38%), không thêm cột khói trùm lên đầu; tắt: đủ số hạt như main.
      expect(layer.setCount).toHaveBeenLastCalledWith(on ? Math.round(params.count * 0.38) : params.count);
      for (let i = 0; i < 40; i++) scene.renderOnce(0.1);
      const last = frames[frames.length - 1];
      if (on) { expect(last.formed).toBe(0); expect(log).toContain(SKIN); } else { expect(last.formed).toBeGreaterThan(0.9); expect(log).not.toContain(SKIN); }
      if (on) { scene.setFigure(false); expect(layer.setCount).toHaveBeenLastCalledWith(params.count); }
      scene.dispose();
    }
  });
  it("đang ngủ (dormant) hay chưa thành hình: không vẽ nhân vật", () => {
    const log: string[] = [], scene = new GenieScene(canvas(log), params);
    scene.resize(); scene.setFigure(true); scene.renderOnce(0.05);
    expect(log).not.toContain(SKIN);
    scene.dispose();
  });
});
