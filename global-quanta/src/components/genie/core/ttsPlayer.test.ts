import { describe, expect, it, vi } from "vitest";
import { createTtsPlayer, TtsError } from "./ttsPlayer";

function fakeAudio(log: string[], { failPlay = false } = {}) {
  const a = {
    src: "", onended: null as (() => void) | null, onerror: null as (() => void) | null,
    play: vi.fn(async () => { if (failPlay) throw new Error("NotAllowedError"); log.push(`play ${a.src}`); setTimeout(() => a.onended?.(), 0); }),
    pause: vi.fn(() => log.push("pause")),
  };
  return a;
}
const deps = (log: string[], over: Record<string, unknown> = {}) => {
  const fetchAudio = vi.fn(async (t: string) => { log.push(`fetch ${t}`); return new Blob([t]); });
  return {
    fetchAudio,
    makeUrl: (b: Blob) => `url:${(b as Blob & { size: number }).size}:${Math.random().toString(36).slice(2, 6)}`,
    revokeUrl: () => {},
    meter: () => null,
    raf: () => 0, caf: () => {},
    ...over,
  };
};

describe("createTtsPlayer (T-198)", () => {
  it("phát lần lượt; tải trước 2 đoạn đầu trước khi phát đoạn 1", async () => {
    const log: string[] = []; const a = fakeAudio(log);
    const d = deps(log, { makeAudio: () => a });
    const p = createTtsPlayer(d);
    await p.speak(["một", "hai", "ba"]);
    expect(d.fetchAudio).toHaveBeenCalledTimes(3);
    expect(log.slice(0, 2)).toEqual(["fetch một", "fetch hai"]);
    expect(log.filter((x) => x.startsWith("play")).length).toBe(3);
  });

  it("đọc lại cùng câu lấy từ đệm, không tải lại", async () => {
    const log: string[] = []; const d = deps(log, { makeAudio: () => fakeAudio(log) });
    const p = createTtsPlayer(d);
    await p.speak(["Chào bạn."]); await p.speak(["Chào bạn."]);
    expect(d.fetchAudio).toHaveBeenCalledTimes(1);
  });

  it("tải đoạn đầu lỗi → TtsError played=0 (sân khấu quay về giọng trình duyệt)", async () => {
    const log: string[] = [];
    const d = deps(log, { makeAudio: () => fakeAudio(log), fetchAudio: vi.fn(async () => { throw new Error("503"); }) });
    const err = await createTtsPlayer(d).speak(["một", "hai"]).catch((e) => e);
    expect(err).toBeInstanceOf(TtsError);
    expect((err as TtsError).played).toBe(0);
  });

  it("lỗi ở đoạn sau → TtsError played>0 (không đọc lại từ đầu bằng giọng khác)", async () => {
    const log: string[] = [];
    const fetchAudio = vi.fn(async (t: string) => { if (t === "hai") throw new Error("502"); return new Blob([t]); });
    const err = await createTtsPlayer(deps(log, { makeAudio: () => fakeAudio(log), fetchAudio })).speak(["một", "hai"]).catch((e) => e);
    expect((err as TtsError).played).toBe(1);
  });

  it("trình duyệt chặn tự phát (play bị từ chối) → TtsError played=0", async () => {
    const log: string[] = [];
    const err = await createTtsPlayer(deps(log, { makeAudio: () => fakeAudio(log, { failPlay: true }) })).speak(["một"]).catch((e) => e);
    expect(err).toBeInstanceOf(TtsError); expect((err as TtsError).played).toBe(0);
  });

  it("stop() giữa chừng: dừng tiếng, kết thúc êm (không lỗi), không phát đoạn sau", async () => {
    const log: string[] = [];
    const a = { src: "", onended: null as (() => void) | null, onerror: null as (() => void) | null, play: vi.fn(async () => { log.push("play"); }), pause: vi.fn(() => log.push("pause")) };
    const p = createTtsPlayer(deps(log, { makeAudio: () => a }));
    const run = p.speak(["một", "hai"]);
    await vi.waitFor(() => expect(a.play).toHaveBeenCalledTimes(1));
    p.stop();
    await expect(run).resolves.toBeUndefined();
    expect(a.play).toHaveBeenCalledTimes(1);
    expect(log).toContain("pause");
  });

  it("câu mới thay câu cũ: lượt cũ kết thúc êm, lượt mới phát", async () => {
    const log: string[] = [];
    let hold = true;
    const a = { src: "", onended: null as (() => void) | null, onerror: null as (() => void) | null, play: vi.fn(async () => { log.push(`play ${a.src}`); if (!hold) setTimeout(() => a.onended?.(), 0); }), pause: vi.fn() };
    const p = createTtsPlayer(deps(log, { makeAudio: () => a }));
    const first = p.speak(["cũ"]);
    await vi.waitFor(() => expect(a.play).toHaveBeenCalledTimes(1));
    hold = false;
    const second = p.speak(["mới"]);
    await expect(first).resolves.toBeUndefined();
    await expect(second).resolves.toBeUndefined();
    expect(a.play).toHaveBeenCalledTimes(2);
  });

  it("khẩu hình: gọi onLevel bằng âm lượng đo được khi đang phát; dừng xong về 0 và nhịp cũ không chạy nữa", async () => {
    const log: string[] = []; const levels: number[] = [];
    const frames: (() => void)[] = [];
    const a = { src: "", onended: null as (() => void) | null, onerror: null as (() => void) | null, play: vi.fn(async () => {}), pause: vi.fn() };
    const p = createTtsPlayer(deps(log, { makeAudio: () => a, meter: () => () => 0.7, raf: (cb: () => void) => { frames.push(cb); return frames.length; } }));
    const run = p.speak(["một"], { onLevel: (v) => levels.push(v) });
    await vi.waitFor(() => expect(frames.length).toBe(1));
    frames[0]();
    expect(levels).toEqual([0.7]);
    a.onended?.();
    await run;
    expect(levels[levels.length - 1]).toBe(0);
    const n = levels.length;
    frames[frames.length - 1]();
    expect(levels.length).toBe(n);
  });

  it("danh sách rỗng → không tải, không phát", async () => {
    const log: string[] = []; const d = deps(log, { makeAudio: () => fakeAudio(log) });
    await createTtsPlayer(d).speak(["  ", ""]);
    expect(d.fetchAudio).not.toHaveBeenCalled();
  });
});
