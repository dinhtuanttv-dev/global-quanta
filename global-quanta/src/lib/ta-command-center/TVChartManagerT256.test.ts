// T-256: dữ liệu đổi trên chart đang nhận crosshair từ chart khác không được phát lại thành "người dùng đưa con trỏ". Thư viện THẬT.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const ctx = () => new Proxy({} as Record<string | symbol, unknown>, {
  get: (t, k) => k in t ? t[k] : k === "measureText" ? () => ({ width: 10, actualBoundingBoxAscent: 5, actualBoundingBoxDescent: 2 })
    : /Gradient|Pattern/.test(String(k)) ? () => ({ addColorStop() {} }) : k === "getImageData" ? () => ({ data: [0, 0, 0, 0] }) : () => {},
  set: (t, k, v) => { t[k] = v; return true; },
});
const restore: (() => void)[] = [];
beforeAll(() => {
  const c = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement & { _c?: object }) { return (this._c ??= ctx()) as never; });
  restore.push(() => c.mockRestore());
  for (const [k, v] of [["clientWidth", 800], ["clientHeight", 300]] as const) Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get: () => v });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }));
  window.matchMedia = globalThis.matchMedia;
  vi.stubGlobal("Path2D", class { constructor() { return new Proxy(this, { get: () => () => {} }); } });
  const css = (e: HTMLElement) => { const v = e.style.color, h = v?.match(/^#([0-9a-f]{6})$/i); if (h) { const n = parseInt(h[1], 16); return { color: `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})` }; } return { color: /^rgb/.test(v) ? v : "rgb(0, 0, 0)" }; };
  vi.stubGlobal("getComputedStyle", css);
  window.getComputedStyle = css as never;
});
afterAll(() => { restore.forEach((f) => f()); vi.unstubAllGlobals(); });

const frame = () => new Promise((r) => setTimeout(r, 200));
const bars = Array.from({ length: 60 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 5) + i * 864e5).toISOString().slice(0, 10), open: 100 + i, high: 102 + i, low: 98 + i, close: 100 + i, volume: 1 }));

describe("TVChartManager — T-256", () => {
  it("sau syncCrosshair, cập nhật dữ liệu không phát con trỏ (chú giải vẫn cập nhật)", async () => {
    const { TVChartManager } = await import("./TVChartManager");
    const el = document.createElement("div"); document.body.appendChild(el);
    const tv = new TVChartManager(el, bars);
    await frame();
    const pointer: unknown[] = [], legend: (number | undefined)[] = [];
    tv.onPointer((at) => pointer.push(at));
    tv.onCrosshair((b) => legend.push(b?.close));
    tv.syncCrosshair(bars[bars.length - 1].date, null);
    await frame();
    legend.length = 0;
    tv.setData([...bars.slice(0, -1), { ...bars[bars.length - 1], close: 500, high: 500 }], undefined, { keepView: true });
    await frame();
    expect(legend).toContain(500); // thư viện có phát lại crosshairMove, nên phép kiểm dưới không rỗng
    expect(pointer).toEqual([]);
    tv.destroy();
  });
});
