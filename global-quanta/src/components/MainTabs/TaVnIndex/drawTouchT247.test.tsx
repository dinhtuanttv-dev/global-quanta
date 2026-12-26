// T-247 — nối dây trong TVChartPanel thật (chỉ thay TVChartManager và phần gọi máy chủ bằng bản giả): cử chỉ chạm khi đang cầm công cụ vẽ, chiều cảnh báo,
// báo khi tài khoản không nhận hình.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DrawnPrimitive } from "../../../lib/ta-command-center/DrawingManager";
import { SHAPE_SPEC, type ShapeKind } from "../../../lib/ta-command-center/drawing/shapes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const dates: string[] = [];
for (let t = Date.UTC(2026, 0, 5); dates.length < 160; t += 86_400_000) if (new Date(t).getUTCDay() % 6) dates.push(new Date(t).toISOString().slice(0, 10));
const bars = dates.map((date, i) => ({ date, open: 100, high: 102 + (i % 3), low: 98, close: 100 + (i % 2), volume: 1000 + i }));

vi.mock("../../../lib/ta-command-center/TVChartManager", async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const base: Record<string, unknown> = {
    clientToDomain: (x: number, y: number) => ({ date: dates[Math.max(0, Math.min(159, Math.round(x)))], price: 200 - y }),
    domainToPixel: (d: string, p: number) => ({ x: dates.indexOf(d), y: 200 - p }),
    priceToPixel: (p: number) => 200 - p, pricePaneSize: () => ({ width: 400, height: 300 }), futureDates: () => [], paneInfo: () => [], panes: () => [], getPanes: () => [], paneLayout: () => [], getScaleMode: () => ({ mode: "normal", inverted: false }),
  };
  class Fake { constructor() { return new Proxy(this, { get: (_o, k: string) => (k === "then" ? undefined : base[k] ?? (() => () => undefined)) }); } }
  return { ...real, TVChartManager: Fake };
});
const cloud = vi.hoisted(() => ({ sync: vi.fn() }));
vi.mock("../../../lib/ta-command-center/chartDrawingsStore", async (orig) => ({ ...(await orig<object>()), loadCloud: async () => null, loadLocal: () => ({ primitives: [], updatedAt: null, dirty: false }), syncDrawings: cloud.sync }));
const addAlert = vi.hoisted(() => vi.fn(async () => "added"));
vi.mock("./workspace/AlertsCenter", async (orig) => {
  const real = await orig<Record<string, unknown> & { useAlertCenter: (...a: unknown[]) => object }>();
  return { ...real, useAlertCenter: (...a: unknown[]) => ({ ...real.useAlertCenter(...a), add: addAlert }) };
});

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
let root: ReturnType<typeof createRoot>, host: HTMLElement;
beforeEach(async () => {
  cloud.sync.mockReset();
  cloud.sync.mockImplementation(async (_s: string, primitives: DrawnPrimitive[]) => ({ state: "cloud", primitives, merged: false }));
  globalThis.fetch = vi.fn(async () => { throw new TypeError("không có mạng trong kiểm thử"); }) as never;
  const { default: TVChartPanel } = await import("./TVChartPanel");
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root.render(<TVChartPanel bars={bars as never} ticker="FPT" />); });
});
afterEach(async () => { await act(async () => { root.unmount(); }); document.body.innerHTML = ""; vi.useRealTimers(); });

const chart = () => host.querySelector<HTMLElement>('[role="application"]')!;
const send = (type: string, id: number, x: number, y: number, pointerType = "touch") => act(async () => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: id }, pointerType: { value: pointerType }, isPrimary: { value: id === 1 } });
  chart().dispatchEvent(e);
});
const pick = (sel: string) => act(async () => { document.querySelector<HTMLElement>(sel)!.click(); });
/** Mở nhóm có hình này trên thanh vẽ rồi chọn. */
const pickShape = async (k: ShapeKind) => {
  await pick(`[data-testid="shape-group-${SHAPE_SPEC[k].group}"]`);
  // happy-dom có thuộc tính popover nhưng không phát sự kiện mở -> tự phát
  await act(async () => { document.querySelector(`[data-testid="shape-group-panel-${SHAPE_SPEC[k].group}"]`)!.dispatchEvent(Object.assign(new Event("toggle"), { newState: "open" })); });
  await pick(`[data-shape="${k}"]`);
};
/** Danh sách hình trong lần lưu gần nhất (lưu gom 1 giây). */
const saved = async (): Promise<DrawnPrimitive[]> => { await act(async () => { await new Promise((r) => setTimeout(r, 1100)); }); const c = cloud.sync.mock.calls; return c.length ? c[c.length - 1][1] : []; };

describe("T-247 — vẽ bằng ngón tay", () => {
  it("chụm hai ngón khi cầm công cụ Tia: không tạo hình; chạm hai lần vẫn tạo được", async () => {
    await pickShape("ray");
    await send("pointerdown", 1, 40, 80); await send("pointerdown", 2, 90, 60);
    await send("pointermove", 1, 30, 90); await send("pointermove", 2, 110, 40);
    await send("pointerup", 1, 30, 90); await send("pointerup", 2, 110, 40);
    expect(await saved()).toEqual([]);
    for (const [x, y] of [[40, 80], [90, 60]]) { await send("pointerdown", 1, x, y); await send("pointerup", 1, x, y); }
    expect(await saved()).toMatchObject([{ kind: "ray", points: [{ date: dates[40], price: 120 }, { date: dates[90], price: 140 }] }]);
  });
  it("đặt điểm 1 rồi chụm để xem xa hơn: điểm 1 còn nguyên, chạm tiếp là xong", async () => {
    await pickShape("ray");
    await send("pointerdown", 1, 40, 80); await send("pointerup", 1, 40, 80);
    await send("pointerdown", 1, 50, 80); await send("pointerdown", 2, 90, 60); await send("pointerup", 2, 90, 60); await send("pointerup", 1, 50, 80);
    await send("pointerdown", 1, 70, 50); await send("pointerup", 1, 70, 50);
    expect(await saved()).toMatchObject([{ kind: "ray", points: [{ date: dates[40] }, { date: dates[70] }] }]);
  });
  it("công cụ giữ và kéo (Trendline): ngón thứ hai chạm xuống thì bỏ nét; một ngón kéo vẫn vẽ được", async () => {
    await pick('[data-tool="trendline"]');
    await send("pointerdown", 1, 40, 80); await send("pointermove", 1, 60, 70); await send("pointerdown", 2, 90, 60);
    await send("pointerup", 2, 90, 60); await send("pointerup", 1, 60, 70);
    expect(await saved()).toEqual([]);
    await send("pointerdown", 1, 40, 80); await send("pointermove", 1, 60, 70); await send("pointerup", 1, 80, 50);
    expect(await saved()).toMatchObject([{ toolType: "trendline", p1: { date: dates[40] }, p2: { date: dates[80] } }]);
  });
  it("chuột: đặt điểm ngay khi bấm như cũ", async () => {
    await pickShape("hline");
    await send("pointerdown", 1, 40, 80, "mouse");
    expect(await saved()).toMatchObject([{ kind: "hline", points: [{ price: 120 }] }]);
  });
});

describe("T-247 — cảnh báo cắt hình", () => {
  it("Trendline đang nằm dưới giá -> báo khi giá thủng XUỐNG (danh sách ngày của chart có kèm 300 phiên tương lai)", async () => {
    await pick('[data-tool="trendline"]');
    // Giá 80 (nến 40) -> 90 (nến 120): nến cuối (159) = 94,9 < đóng cửa 101; ở phiên tương lai thứ 300 = 132.
    await send("pointerdown", 1, 40, 120, "mouse"); await send("pointermove", 1, 80, 115, "mouse"); await send("pointerup", 1, 120, 110, "mouse");
    await send("pointerdown", 1, 80, 115, "mouse"); await send("pointerup", 1, 80, 115, "mouse"); // bấm vào thân đường để chọn
    await act(async () => { chart().dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 200, clientY: 50 })); });
    await pick('[data-testid="ctx-alert-drawing"]');
    expect(addAlert).toHaveBeenCalledWith("FPT", expect.objectContaining({ condition: expect.objectContaining({ type: "line", side: "below" }) }));
  });
});

describe("T-247 — báo khi tài khoản không nhận hình", () => {
  it("hiện thông báo kèm lý do, và trạng thái ở danh sách hình", async () => {
    cloud.sync.mockImplementation(async (_s: string, primitives: DrawnPrimitive[]) => ({ state: "rejected", primitives, merged: false, reason: "có 101 hình, mức lưu theo tài khoản là 100 hình mỗi mã" }));
    await pickShape("hline");
    await send("pointerdown", 1, 40, 80, "mouse");
    await saved();
    expect(document.body.textContent).toContain("Hình vẽ FPT chưa lưu được theo tài khoản: có 101 hình");
  });
});
