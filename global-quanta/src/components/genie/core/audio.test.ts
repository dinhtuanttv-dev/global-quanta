// DA5 — âm thanh nền WebAudio: tham số theo dữ liệu, mặc định không chạy, không lỗi khi trình duyệt không hỗ trợ.
import { describe, expect, it, vi } from "vitest";
import { AmbientAudio, humParams } from "./audio";

function fakeCtx() {
  const param = () => ({ value: 0, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn(), setTargetAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn(), start: vi.fn(), stop: vi.fn(), type: "", Q: param(), frequency: param(), gain: param(), detune: param(), buffer: null, loop: false });
  const made: string[] = [];
  class Ctx {
    currentTime = 0; sampleRate = 8000; state = "running"; destination = {};
    createGain() { made.push("gain"); return node(); } createBiquadFilter() { made.push("filter"); return node(); }
    createOscillator() { made.push("osc"); return node(); } createBufferSource() { made.push("src"); return node(); }
    createBuffer(_c: number, n: number) { return { getChannelData: () => new Float32Array(n) }; }
    resume = vi.fn(); close = vi.fn(async () => undefined);
  }
  return { Ctx: Ctx as never, made };
}

describe("âm thanh nền", () => {
  it("biến động cao -> lọc mở hơn; lửa phiên to -> to hơn; trong biên an toàn", () => {
    const calm = humParams(0.5, 0.35), wild = humParams(2, 1.3);
    expect(wild.cutoff).toBeGreaterThan(calm.cutoff); expect(wild.gain).toBeGreaterThan(calm.gain);
    expect(wild.gain).toBeLessThanOrEqual(0.03); expect(humParams(NaN, NaN).gain).toBeGreaterThan(0);
  });
  it("chưa start -> không tạo ngữ cảnh; gió / vút là no-op", () => {
    const { Ctx, made } = fakeCtx(), a = new AmbientAudio(Ctx);
    a.wind(2); a.whoosh(); a.setMood(1, 1);
    expect(a.running).toBe(false); expect(made).toEqual([]);
  });
  it("start dựng tiếng ù; gió dùng nguồn nhiễu; stop giải phóng", () => {
    const { Ctx, made } = fakeCtx(), a = new AmbientAudio(Ctx);
    a.start(); expect(a.running).toBe(true); expect(made.filter((m) => m === "osc")).toHaveLength(2);
    a.wind(2.5, true); expect(made).toContain("src");
    a.stop(); expect(a.running).toBe(false);
  });
  it("trình duyệt không có AudioContext -> không hỗ trợ, không ném lỗi", () => {
    const a = new AmbientAudio(undefined);
    expect(a.supported).toBe(false); expect(() => { a.start(); a.wind(1); a.stop(); }).not.toThrow();
  });
});
