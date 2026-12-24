// T-229 F4 — GenieScene với nhân vật: ba giọng diễn (lớp phủ theo setMoodClass), bậc máy bỏ tia sáng / viền sáng,
// ngủ gật ngoài giờ sau 20 s đứng yên và tỉnh khi có tương tác. Canvas giả ghi các dấu hiệu riêng của từng lớp phủ.
import { afterEach, describe, expect, it, vi } from "vitest";
import { GenieScene } from "./scene";
import { smokeParams } from "../core/smoke";

afterEach(() => { vi.restoreAllMocks(); });

const MARK = {
  rays: "rays", // gradient tuyến tính bắt đầu ở (0, −0,45): tia sáng sau lưng (C)
  rim: "rim", // shadowBlur = 14: viền sáng quanh thân (C)
  vignette: "vignette", // gradient tròn phủ cả cảnh (góc tối, C)
  sparkle: "sparkle", // sao quanh đầu (B)
  dots: "dots", // đốm khói quanh thân (A)
  z: "z", // chữ "z" khi ngủ gật
};
function canvas(log: string[]): HTMLCanvasElement {
  const c = document.createElement("canvas"), noop = () => undefined, grad = { addColorStop: noop };
  const ctx = new Proxy({}, {
    get: (_t, k: string) => (k === "createRadialGradient" ? (...a: number[]) => { if (a[5] > 300) log.push(MARK.vignette); return grad; }
      : k === "createLinearGradient" ? (...a: number[]) => { if (a[0] === 0 && a[1] === -0.45) log.push(MARK.rays); return grad; }
      : () => undefined),
    set: (_t, k: string, v: unknown) => {
      if (k === "shadowBlur" && v === 14) log.push(MARK.rim);
      if (k === "fillStyle" && v === "rgb(255,246,214)") log.push(MARK.sparkle);
      if (k === "fillStyle" && v === "hsl(46,95%,72%)") log.push(MARK.dots);
      if (k === "strokeStyle" && v === "rgb(236,240,255)") log.push(MARK.z);
      return true;
    },
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ctx as never);
  c.getBoundingClientRect = () => ({ width: 800, height: 500, left: 0, top: 0, right: 800, bottom: 500, x: 0, y: 0, toJSON: noop }) as DOMRect;
  return c;
}
const params = smokeParams({ hue: 42, turbulence: 1, density: 1, motion: 1, state: "live" } as never, "high");

/** Cảnh có nhân vật, đứng idle `s` giây (bước 0,1 s), trả về lệnh của khung cuối. */
function run(setup: (s: GenieScene) => void, seconds = 4) {
  const log: string[] = [], scene = new GenieScene(canvas(log), params);
  scene.resize(); scene.setFigure(true); setup(scene); scene.setState("idle");
  for (let i = 0; i < seconds * 10; i++) scene.renderOnce(0.1);
  log.length = 0; scene.renderOnce(0.05);
  return { scene, log };
}
const has = (log: string[], m: string) => log.includes(m);

describe("T-229 F4 giọng diễn", () => {
  it("Đi ngang (mặc định): đốm khói quanh thân, không tia sáng / góc tối / sao", () => {
    const { scene, log } = run(() => {});
    expect(has(log, MARK.dots)).toBe(true);
    for (const m of [MARK.rays, MARK.vignette, MARK.sparkle, MARK.rim]) expect(has(log, m)).toBe(false);
    scene.dispose();
  });
  it("Tăng: sao lấp lánh, không đốm khói, không tia sáng", () => {
    const { scene, log } = run((s) => s.setMoodClass("up"));
    expect(has(log, MARK.sparkle)).toBe(true);
    expect(has(log, MARK.dots)).toBe(false); expect(has(log, MARK.rays)).toBe(false); expect(has(log, MARK.vignette)).toBe(false);
    scene.dispose();
  });
  it("Giảm: tia sáng, viền sáng, góc tối", () => {
    const { scene, log } = run((s) => s.setMoodClass("down"));
    expect(has(log, MARK.rays)).toBe(true); expect(has(log, MARK.rim)).toBe(true); expect(has(log, MARK.vignette)).toBe(true);
    expect(has(log, MARK.sparkle)).toBe(false);
    scene.dispose();
  });
  it("đổi giọng giữa phiên: chuyển dần, sau ~2 s là giọng mới (Q4)", () => {
    const { scene, log } = run(() => {});
    scene.setMoodClass("up"); for (let i = 0; i < 20; i++) scene.renderOnce(0.1);
    log.length = 0; scene.renderOnce(0.05);
    expect(has(log, MARK.sparkle)).toBe(true); expect(has(log, MARK.dots)).toBe(false);
    scene.dispose();
  });
  it("bậc máy: trung bình bỏ tia sáng (giữ viền), thấp bỏ cả viền sáng", () => {
    const mid = run((s) => { s.setQuality("medium"); s.setMoodClass("down"); });
    expect(has(mid.log, MARK.rays)).toBe(false); expect(has(mid.log, MARK.rim)).toBe(true); mid.scene.dispose();
    const low = run((s) => { s.setQuality("low"); s.setMoodClass("down"); });
    expect(has(low.log, MARK.rays)).toBe(false); expect(has(low.log, MARK.rim)).toBe(false); low.scene.dispose();
  });
});

describe("T-229 F4 ngủ gật ngoài giờ (Q3)", () => {
  it("ngoài giờ, đứng yên 23 s: ngủ gật (có \"z\")", () => {
    const { scene, log } = run((s) => s.setClosed(true), 23);
    expect(has(log, MARK.z)).toBe(true);
    scene.dispose();
  });
  it("ngoài giờ mới đứng yên 15 s: chưa ngủ", () => {
    const { scene, log } = run((s) => s.setClosed(true), 15);
    expect(has(log, MARK.z)).toBe(false);
    scene.dispose();
  });
  it("trong phiên đứng yên 23 s: không ngủ", () => {
    const { scene, log } = run(() => {}, 23);
    expect(has(log, MARK.z)).toBe(false);
    scene.dispose();
  });
  it("đang ngủ, rê chuột hay chạm: tỉnh trong ~0,6 s, đếm lại 20 s", () => {
    for (const poke of [(s: GenieScene) => s.setPointer(0.2, 0.1), (s: GenieScene) => s.wake()]) {
      const { scene, log } = run((s) => s.setClosed(true), 23);
      poke(scene); for (let i = 0; i < 10; i++) scene.renderOnce(0.1);
      log.length = 0; scene.renderOnce(0.05);
      expect(has(log, MARK.z)).toBe(false);
      for (let i = 0; i < 150; i++) scene.renderOnce(0.1); // 15 s nữa: vẫn chưa đủ 20 s
      log.length = 0; scene.renderOnce(0.05);
      expect(has(log, MARK.z)).toBe(false);
      scene.dispose();
    }
  });
  it("đứng ở granting (bảng có điều ước, sau lời chào) ngoài giờ 23 s: cũng ngủ gật", () => {
    const log: string[] = [], scene = new GenieScene(canvas(log), params);
    scene.resize(); scene.setFigure(true); scene.setClosed(true); scene.setState("granting");
    for (let i = 0; i < 230; i++) scene.renderOnce(0.1);
    log.length = 0; scene.renderOnce(0.05);
    expect(has(log, MARK.z)).toBe(true);
    scene.dispose();
  });
  it("máy chậm 10 khung/giây (dt bị kẹp 0,05 s): vẫn ngủ sau ~20 s đồng hồ thật", () => {
    const log: string[] = [], scene = new GenieScene(canvas(log), params);
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 1);
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => undefined);
    scene.resize(); scene.setFigure(true); scene.setClosed(true); scene.setState("idle");
    const loop = (scene as unknown as { loop: (now: number) => void; last: number }).loop;
    (scene as unknown as { last: number }).last = 0;
    let now = 0; for (let i = 0; i < 230; i++) { now += 100; log.length = 0; loop(now); } // 23 s thật, cảnh chỉ trôi 11,5 s
    expect(has(log, MARK.z)).toBe(true);
    scene.dispose();
  });
  it("đang trả lời (speaking) ngoài giờ: không ngủ", () => {
    const log: string[] = [], scene = new GenieScene(canvas(log), params);
    scene.resize(); scene.setFigure(true); scene.setClosed(true); scene.setState("speaking");
    for (let i = 0; i < 250; i++) scene.renderOnce(0.1);
    log.length = 0; scene.renderOnce(0.05);
    expect(has(log, MARK.z)).toBe(false);
    scene.dispose();
  });
});
