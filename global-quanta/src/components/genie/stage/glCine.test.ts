// DA3 — hình học đèn 3D (dầu = tiền mặt) + máy quay Director trên GenieScene.
import { afterEach, describe, expect, it, vi } from "vitest";
import { BULB, OIL_SCALE, chimneyProfile, oilLevel, oilRadius } from "./glCine";
import { GenieScene, type ParticleLayer, type SmokeFrame } from "./scene";
import { smokeParams } from "../core/smoke";

afterEach(() => { vi.restoreAllMocks(); });

describe("đèn 3D", () => {
  it("mực dầu tăng đơn điệu theo tiền mặt, nằm trong bầu, kẹp 0,04..1", () => {
    const lo = BULB.cy - BULB.ry * OIL_SCALE, hi = BULB.cy + BULB.ry * OIL_SCALE;
    expect(oilLevel(1)).toBeCloseTo(hi); expect(oilLevel(0)).toBeCloseTo(oilLevel(0.04));
    expect(oilLevel(0.5)).toBeCloseTo(BULB.cy);
    let prev = -1; for (let c = 0.04; c <= 1; c += 0.08) { const y = oilLevel(c); expect(y).toBeGreaterThan(prev); expect(y).toBeGreaterThanOrEqual(lo); prev = y; }
    expect(oilLevel(7)).toBeCloseTo(hi);
  });
  it("mặt thoáng rộng nhất ở giữa bầu, bằng 0 ở đỉnh / đáy", () => {
    expect(oilRadius(BULB.cy)).toBeCloseTo(BULB.rx * OIL_SCALE);
    expect(oilRadius(oilLevel(1))).toBe(0);
    expect(oilRadius(oilLevel(0.3))).toBeGreaterThan(0);
  });
  it("thông phong khớp bản 2D: cổ 0,5k bán kính 0,07, miệng 1,0k bán kính 0,055, phình ở giữa", () => {
    const p = chimneyProfile(24);
    expect(p[0]).toEqual([0.07, 0.5]);
    expect(p[24][0]).toBeCloseTo(0.055); expect(p[24][1]).toBeCloseTo(1);
    expect(Math.max(...p.map((q) => q[0]))).toBeGreaterThan(0.12);
  });
});

describe("máy quay Director", () => {
  function fake2d(): HTMLCanvasElement {
    const c = document.createElement("canvas"), noop = () => undefined, grad = { addColorStop: noop };
    const ctx = new Proxy({}, { get: (_t, k) => (k === "createRadialGradient" || k === "createLinearGradient" ? () => grad : noop), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
    c.getBoundingClientRect = () => ({ width: 800, height: 500, left: 0, top: 0, right: 800, bottom: 500, x: 0, y: 0, toJSON: noop }) as DOMRect;
    return c;
  }
  const params = smokeParams({ hue: 42, turbulence: 1, density: 1, motion: 1, state: "normal" } as never, "medium");

  it("triệu hồi: dolly quanh miệng thông phong; shot + dầu + lửa tới lớp WebGL", () => {
    const scene = new GenieScene(fake2d(), params), cam = document.createElement("div");
    scene.setCamera(cam); scene.resize(); scene.setRitual("atc"); scene.setOil(0.42); scene.setFlame(1.2);
    const frames: SmokeFrame[] = [];
    const layer: ParticleLayer = { resize: vi.fn(), setCount: vi.fn(), render: (f) => { frames.push(f); }, dispose: vi.fn(), lamp3d: true };
    scene.attachLayer(layer);
    scene.setState("summoning"); scene.renderOnce(0.05);
    expect(cam.style.transform).toMatch(/scale\(1\.1/);
    expect(cam.style.transformOrigin).toBe(`400px ${Math.round(frames[0].mouthY)}px`);
    expect(frames[0].shot.light.key).toBe(1.2); // ánh sáng ATC
    expect(frames[0].oil).toBe(0.42); expect(frames[0].flame).toBe(1.2);
    scene.dispose();
  });
  it("giảm hoạt ảnh: máy quay đứng yên", () => {
    const scene = new GenieScene(fake2d(), params), cam = document.createElement("div");
    scene.setCamera(cam); scene.setReduced(true); scene.resize(); scene.setState("summoning"); scene.renderOnce(0.05);
    expect(cam.style.transform).toBe("");
    scene.dispose();
  });
});
