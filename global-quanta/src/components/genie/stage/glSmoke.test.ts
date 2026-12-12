// DA2 — lớp khói WebGL: hàm thuần + gắn/gỡ lớp hạt trên GenieScene (fallback 2D khi không có WebGL / mất ngữ cảnh).
import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyAlpha, bodySize, freeAlpha, glCount, hslToRgb, GlSmoke } from "./glSmoke";
import { GenieScene, type ParticleLayer, type SmokeFrame } from "./scene";
import { smokeParams } from "../core/smoke";

afterEach(() => { vi.restoreAllMocks(); });

function fake2d(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  const noop = () => undefined;
  const grad = { addColorStop: noop };
  const ctx = new Proxy({}, { get: (_t, k) => (k === "createRadialGradient" || k === "createLinearGradient" ? () => grad : noop), set: () => true });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never); // cả canvas sprite nội bộ
  c.getBoundingClientRect = () => ({ width: 800, height: 500, left: 0, top: 0, right: 800, bottom: 500, x: 0, y: 0, toJSON: noop }) as DOMRect;
  return c;
}

describe("glSmoke thuần", () => {
  it("glCount gấp 3 số hạt 2D, trần 8.000, sàn 300", () => {
    expect(glCount(1400)).toBe(4200);
    expect(glCount(5000)).toBe(8000);
    expect(glCount(10)).toBe(300);
  });
  it("độ sáng thân theo mật độ: giữ 0,6 ở 1920 bậc cao, tối hơn khi thân nhỏ, sáng hơn khi ít hạt, trong biên", () => {
    expect(bodyAlpha(4836, 155)).toBeCloseTo(0.6, 2);
    expect(bodyAlpha(4836, 90)).toBeLessThan(0.25);
    expect(bodyAlpha(930, 155)).toBe(1);
    expect(bodyAlpha(100000, 30)).toBe(0.12);
  });
  it("khói tự do + cỡ hạt thân theo kích thước cảnh / mật độ; 1920 bậc cao giữ nguyên", () => {
    expect(freeAlpha(155)).toBe(1); expect(freeAlpha(90)).toBeLessThan(0.4); expect(freeAlpha(10)).toBe(0.3);
    expect(bodySize(4836, 155)).toBeCloseTo(5); expect(bodySize(930, 155)).toBeGreaterThan(10); expect(bodySize(4836, 60)).toBe(4);
  });
  it("hslToRgb khớp màu chuẩn", () => {
    const r = hslToRgb(0, 100, 50), g = hslToRgb(120, 100, 50), grey = hslToRgb(42, 0, 70);
    expect(r.map((x) => +x.toFixed(3))).toEqual([1, 0, 0]);
    expect(g.map((x) => +x.toFixed(3))).toEqual([0, 1, 0]);
    expect(grey.map((x) => +x.toFixed(2))).toEqual([0.7, 0.7, 0.7]);
  });
  it("không có WebGL (jsdom) -> ném lỗi để sân khấu giữ hạt 2D", () => {
    expect(() => new GlSmoke(document.createElement("canvas"))).toThrow();
  });
});

describe("GenieScene + lớp hạt", () => {
  const params = smokeParams({ hue: 120, turbulence: 1, density: 1, motion: 1, state: "normal" } as never, "medium");

  it("gắn lớp: hình học truyền đúng, cảnh 2D bỏ vẽ hạt; gỡ khi mất ngữ cảnh", () => {
    const scene = new GenieScene(fake2d(), params);
    scene.resize();
    const frames: SmokeFrame[] = [];
    const layer: ParticleLayer = { resize: vi.fn(), setCount: vi.fn(), render: (f) => { frames.push(f); }, dispose: vi.fn(), lost: false };
    scene.attachLayer(layer);
    expect(scene.renderer).toBe("webgl");
    expect(layer.resize).toHaveBeenCalledWith(800, 500, expect.any(Number));
    expect(layer.setCount).toHaveBeenCalledWith(params.count);
    scene.setState("idle");
    scene.renderOnce(0.5);
    expect(frames).toHaveLength(1);
    expect(frames[0].cx).toBe(400);
    expect(frames[0].mouthY).toBeLessThan(500);
    expect(frames[0].hue).toBe(120);
    // Đổi số hạt -> lớp nhận số mới.
    scene.setParams({ ...params, count: params.count + 100 });
    expect(layer.setCount).toHaveBeenLastCalledWith(params.count + 100);
    // Mất ngữ cảnh GPU -> tự gỡ, quay về 2D.
    layer.lost = true;
    scene.renderOnce(0.1);
    expect(scene.renderer).toBe("2d");
    expect(layer.dispose).toHaveBeenCalled();
    scene.dispose();
  });

  it("dispose cảnh giải phóng lớp", () => {
    const scene = new GenieScene(fake2d(), params);
    const layer: ParticleLayer = { resize: vi.fn(), setCount: vi.fn(), render: vi.fn(), dispose: vi.fn() };
    scene.attachLayer(layer); scene.dispose();
    expect(layer.dispose).toHaveBeenCalledTimes(1);
  });
});
