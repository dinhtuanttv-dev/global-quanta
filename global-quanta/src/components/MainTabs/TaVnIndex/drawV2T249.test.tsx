// T-249 — bộ vẽ mới nối vào TVChartPanel thật (chỉ thay TVChartManager và phần gọi máy chủ): cờ bật = bộ thao tác mới + lớp vẽ riêng; cờ tắt = y như main.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DrawnPrimitive } from "../../../lib/ta-command-center/DrawingManager";
import { SHAPE_SPEC } from "../../../lib/ta-command-center/drawing/shapes";
import type { DrawScene } from "../../../lib/ta-command-center/draw2/scene";
import type { Scene } from "../../../lib/ta-command-center/chart/scene";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const dates: string[] = [];
for (let t = Date.UTC(2026, 0, 5); dates.length < 160; t += 86_400_000) if (new Date(t).getUTCDay() % 6) dates.push(new Date(t).toISOString().slice(0, 10));
const bars = dates.map((date, i) => ({ date, open: 100, high: 102 + (i % 3), low: 98, close: 100 + (i % 2), volume: 1000 + i }));

const spy = vi.hoisted(() => ({ on: false, scene: vi.fn(), draw: vi.fn(), lock: vi.fn() }));
vi.mock("../../../hooks/useMarketFeatures", async (orig) => {
  const real = await orig<{ FEATURES_DEFAULT: object }>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, taDrawV2: spy.on }) };
});
vi.mock("../../../lib/ta-command-center/TVChartManager", async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const base: Record<string, unknown> = {
    clientToDomain: (x: number, y: number) => ({ date: dates[Math.max(0, Math.min(159, Math.round(x)))], price: 200 - y }),
    pixelToFraction: (x: number) => ({ date: dates[Math.max(0, Math.min(159, Math.floor(x)))], ...(x % 1 ? { f: x % 1 } : {}) }),
    pixelToDate: (x: number) => dates[Math.max(0, Math.min(159, Math.round(x)))], pixelToPrice: (y: number) => 200 - y,
    domainToPixel: (d: string, p: number) => ({ x: dates.indexOf(d), y: 200 - p }), setScene: spy.scene, setDrawScene: spy.draw, setInteractionLocked: spy.lock,
    priceToPixel: (p: number) => 200 - p, pricePaneSize: () => ({ width: 400, height: 300 }), futureDates: () => [], paneInfo: () => [], panes: () => [], getPanes: () => [], paneLayout: () => [], getScaleMode: () => ({ mode: "normal", inverted: false }),
  };
  class Fake { constructor() { return new Proxy(this, { get: (_o, k: string) => (k === "then" ? undefined : base[k] ?? (() => () => undefined)) }); } }
  return { ...real, TVChartManager: Fake };
});
const cloud = vi.hoisted(() => ({ sync: vi.fn() }));
vi.mock("../../../lib/ta-command-center/chartDrawingsStore", async (orig) => ({ ...(await orig<object>()), loadCloud: async () => null, loadLocal: () => ({ primitives: [], updatedAt: null, dirty: false }), syncDrawings: cloud.sync }));

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
let root: ReturnType<typeof createRoot>, host: HTMLElement;
const mount = async (on: boolean) => {
  spy.on = on; for (const f of [spy.scene, spy.draw, spy.lock, cloud.sync]) f.mockReset();
  window.localStorage.setItem("gq.ta.drawSnap.v1", "off");
  cloud.sync.mockImplementation(async (_s: string, primitives: DrawnPrimitive[]) => ({ state: "cloud", primitives, merged: false }));
  globalThis.fetch = vi.fn(async () => { throw new TypeError("không có mạng trong kiểm thử"); }) as never;
  const { default: TVChartPanel } = await import("./TVChartPanel");
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<TVChartPanel bars={bars as never} ticker="FPT" />); });
};
afterEach(async () => { await act(async () => { root.unmount(); }); document.body.innerHTML = ""; });

const chart = () => host.querySelector<HTMLElement>('[role="application"]')!;
const send = (type: string, x: number, y: number, pointerType = "mouse", id = 1) => act(async () => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: id }, pointerType: { value: pointerType }, isPrimary: { value: id === 1 } });
  chart().dispatchEvent(e);
});
const tap = async (x: number, y: number, type = "mouse") => { await send("pointerdown", x, y, type); await send("pointerup", x, y, type); };
const pick = (sel: string) => act(async () => { document.querySelector<HTMLElement>(sel)!.click(); });
const open = (group: string) => act(async () => { document.querySelector(`[data-testid="shape-group-panel-${group}"]`)!.dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" })); });
const key = (k: string) => act(async () => { chart().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); });
const saved = async (): Promise<DrawnPrimitive[]> => { await act(async () => { await new Promise((r) => setTimeout(r, 1100)); }); const c = cloud.sync.mock.calls; return c.length ? c[c.length - 1][1] : []; };
const last = (f: ReturnType<typeof vi.fn>): unknown => f.mock.calls[f.mock.calls.length - 1][0];
const drawn = () => (last(spy.draw) as DrawScene).items;
const shared = () => (last(spy.scene) as Scene).items;

describe("cờ taDrawV2 bật", () => {
  it("Trendline: bấm hai lần ra đường (trước đây phải giữ và kéo); hình nằm ở lớp riêng, nét sáng; kéo thân rồi hoàn tác", async () => {
    await mount(true);
    await pick('[data-tool="trendline"]');
    expect(document.querySelector('[data-testid="drawing-hint"]')!.textContent).toContain("điểm 1/2");
    await tap(40, 100); await tap(120, 80);
    expect(await saved()).toMatchObject([{ toolType: "trendline", p1: { date: dates[40], price: 100 }, p2: { date: dates[120], price: 120 } }]);
    expect(drawn().some((x) => x.kind === "segment" && x.lit)).toBe(true);
    expect(drawn().filter((x) => x.kind === "knob")).toHaveLength(2);
    expect(shared().some((x) => x.kind === "segment")).toBe(false);
    expect(document.querySelector('[data-tool="trendline"]')!.getAttribute("aria-pressed")).toBe("false");
    await send("pointerdown", 80, 90); await send("pointermove", 90, 100); await send("pointerup", 90, 100);
    expect(await saved()).toMatchObject([{ p1: { date: dates[50], price: 90 }, p2: { date: dates[130], price: 110 } }]);
    await pick('[data-testid="toolbar-undo"]');
    expect(await saved()).toMatchObject([{ p1: { date: dates[40], price: 100 } }]);
  });
  it("có công cụ Đường dọc; phím mũi tên nhích hình đang chọn, Esc bỏ chọn", async () => {
    await mount(true);
    await open("lines"); await pick('[data-shape="vline"]');
    await tap(40, 80);
    expect(await saved()).toMatchObject([{ kind: "vline", points: [{ date: dates[40] }] }]);
    await key("ArrowRight");
    expect(await saved()).toMatchObject([{ kind: "vline", points: [{ date: dates[41] }] }]);
    await key("Escape");
    expect(drawn().filter((x) => x.kind === "knob")).toHaveLength(0);
  });
  it("công cụ còn vẽ bằng đường cũ (Dấu mũi tên) vẫn vẽ được, và cũng ra nét trắng ở lớp riêng", async () => {
    await mount(true);
    await pick('[data-tool="trendline"]');
    await open(SHAPE_SPEC.arrowMarker.group); await pick('[data-shape="arrowMarker"]');
    expect(document.querySelector('[data-tool="trendline"]')!.getAttribute("aria-pressed")).toBe("false");
    await send("pointerdown", 40, 80); await send("pointerup", 40, 80); await send("pointerdown", 90, 60); await send("pointerup", 90, 60);
    expect(await saved()).toMatchObject([{ kind: "arrowMarker" }]);
    expect(drawn().filter((x) => x.kind !== "knob").every((x) => x.lit || x.kind === "tag")).toBe(true);
  });
  it("ngón tay: kéo chỉ đưa tâm ngắm, chạm mới đặt điểm; chart khoá kéo khi cầm công cụ và mở lại khi xong", async () => {
    await mount(true);
    await open("lines"); await pick('[data-shape="hline"]');
    expect(spy.lock).toHaveBeenLastCalledWith(true, true);
    await send("pointerdown", 100, 100, "touch"); await send("pointermove", 100, 60, "touch"); await send("pointerup", 100, 60, "touch");
    expect(await saved()).toEqual([]);
    expect(drawn().some((x) => x.kind === "aim" && x.cross)).toBe(true);
    await tap(200, 200, "touch");
    expect(await saved()).toMatchObject([{ kind: "hline", points: [{ date: dates[100], price: 140 }] }]);
    expect(spy.lock.mock.lastCall![0]).toBe(false);
  });
});

describe("T-252 — các lỗi tìm được khi rà soát", () => {
  const down = (k: string, o: KeyboardEventInit = {}) => act(async () => { chart().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...o })); });
  const line = async () => { await pick('[data-tool="trendline"]'); await tap(40, 100); await tap(120, 80); };
  it("bấm vào chart sau khi bấm nút trên thanh công cụ: tiêu điểm về chart nên phím nhích và Delete có tác dụng", async () => {
    await mount(true);
    document.querySelector<HTMLElement>('[data-tool="trendline"]')!.focus();
    await line();
    expect(document.activeElement).toBe(chart());
  });
  it("Ctrl+Z, Delete khi đang giữ chuột kéo: bỏ qua; thả chuột rồi hoàn tác thì về đúng chỗ", async () => {
    // jsdom không có bố cục: phím tắt của workspace chỉ chạy khi khung đang hiện
    Object.defineProperty(HTMLElement.prototype, "offsetParent", { configurable: true, get: () => document.body });
    await mount(true); await line();
    await send("pointerdown", 80, 90); await send("pointermove", 90, 100);
    await down("z", { ctrlKey: true }); await down("Delete");
    await send("pointerup", 90, 100);
    expect(await saved()).toMatchObject([{ p1: { date: dates[50], price: 90 } }]);
    await down("z", { ctrlKey: true });
    expect(await saved()).toMatchObject([{ p1: { date: dates[40], price: 100 } }]);
    delete (HTMLElement.prototype as { offsetParent?: unknown }).offsetParent;
  });
  it("chuột phải khi đang giữ chuột trái để kẻ đường: không bỏ công cụ, thả ra vẫn có hình", async () => {
    await mount(true); await pick('[data-tool="trendline"]');
    await send("pointerdown", 40, 100); await send("pointermove", 80, 90);
    await act(async () => { chart().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 80, clientY: 90 })); });
    await send("pointermove", 120, 80); await send("pointerup", 120, 80);
    expect(await saved()).toMatchObject([{ toolType: "trendline", p2: { date: dates[120], price: 120 } }]);
  });
  it("đổi mã khi đang kéo dở: mã cũ giữ hình ở chỗ cũ, mã mới không dính gì", async () => {
    await mount(true); await line(); await saved();
    await send("pointerdown", 80, 90); await send("pointermove", 100, 130);
    const { default: TVChartPanel } = await import("./TVChartPanel");
    await act(async () => { root.render(<TVChartPanel bars={bars as never} ticker="VNM" />); });
    await send("pointermove", 110, 140); await send("pointerup", 110, 140); await saved();
    const calls = cloud.sync.mock.calls as [string, DrawnPrimitive[]][], fpt = calls.filter((c) => c[0] === "FPT");
    expect(fpt[fpt.length - 1][1]).toMatchObject([{ p1: { date: dates[40], price: 100 } }]);
    expect(calls.filter((c) => c[0] === "VNM" && c[1].length)).toEqual([]);
  });
  it("nét cọ ghi kèm khung lúc vẽ", async () => {
    await mount(true); await open("brushes"); await pick('[data-shape="brush"]');
    await send("pointerdown", 20, 40); await send("pointermove", 40, 70); await send("pointerup", 60, 30);
    expect(await saved()).toMatchObject([{ kind: "brush", params: { step: "D" } }]);
  });
});

describe("T-250 — Bút nắn nét trong khung chart thật", () => {
  it("vẽ tay một nét xiên: ra đường xu hướng, báo đã nắn; hoàn tác trả lại nét tay", async () => {
    await mount(true);
    await pick('[data-tool="smart"]');
    await send("pointerdown", 20, 40);
    for (let i = 1; i <= 20; i++) await send("pointermove", 20 + i * 5, 40 + i);
    await send("pointerup", 120, 60);
    expect(await saved()).toMatchObject([{ toolType: "trendline", p1: { date: dates[20], price: 160 }, p2: { date: dates[120], price: 140 } }]);
    expect(document.body.textContent).toContain("Đã nắn thành đường xu hướng");
    await pick('[data-testid="toolbar-undo"]');
    expect(await saved()).toMatchObject([{ kind: "brush" }]);
  });
  it("Cọ vẽ giữ phần lẻ giữa hai nến nên nét không giật theo từng nến", async () => {
    await mount(true);
    await open("brushes"); await pick('[data-shape="brush"]');
    await send("pointerdown", 20, 40); await send("pointermove", 24.5, 70); await send("pointermove", 30.25, 30); await send("pointerup", 30.25, 30);
    expect(await saved()).toMatchObject([{ kind: "brush", points: [{ date: dates[20] }, { date: dates[24], f: 0.5 }, { date: dates[30], f: 0.25 }] }]);
  });
});

describe("cờ tắt: y như main", () => {
  it("không có lớp riêng, không có công cụ mới, Trendline vẫn vẽ bằng giữ và kéo và nằm ở lớp chung", async () => {
    await mount(false);
    await open("lines");
    expect(document.querySelector('[data-shape="vline"], [data-tool="smart"]')).toBeNull();
    await pick('[data-tool="trendline"]');
    await tap(40, 100);
    expect(await saved()).toEqual([]);
    await pick('[data-tool="trendline"]');
    await send("pointerdown", 40, 100); await send("pointermove", 80, 90); await send("pointerup", 120, 80);
    expect(await saved()).toMatchObject([{ toolType: "trendline", p2: { date: dates[120] } }]);
    expect(shared().some((x) => x.kind === "segment" && !x.lit)).toBe(true);
    expect(spy.draw).not.toHaveBeenCalled();
  });
});
