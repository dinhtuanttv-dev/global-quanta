// T-260 — điện thoại: đang mở một bảng phân tích rồi đổi mã (chart bị thay bằng khung "đang tải") thì bảng vẫn mở. Chỉ thay TVChartManager, dữ liệu giá.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const dates: string[] = [];
for (let t = Date.UTC(2026, 0, 5); dates.length < 160; t += 86_400_000) if (new Date(t).getUTCDay() % 6) dates.push(new Date(t).toISOString().slice(0, 10));
const bars = dates.map((date, i) => ({ date, open: 100, high: 102 + (i % 3), low: 98, close: 100 + (i % 2), volume: 1000 + i }));
const series = vi.hoisted(() => ({ loading: false }));
vi.mock("../../../hooks/useTaSeries", async (orig) => ({
  ...(await orig<object>()),
  useTaSeries: () => ({ bars: series.loading ? [] : bars, isLoading: series.loading, error: null, priceBasis: "ADJUSTED_CUMULATIVE", corporateActions: [], warnings: [], provenance: null, quality: undefined, retry: () => undefined }),
}));
vi.mock("../../../hooks/useTaLive", () => ({ useTaLive: () => ({ bar: null, receivedAt: null, quote: null, status: null }) }));
vi.mock("../../../lib/ta-command-center/TVChartManager", async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const base: Record<string, unknown> = { futureDates: () => [], paneInfo: () => [], panes: () => [], getPanes: () => [], paneLayout: () => [], getScaleMode: () => ({ mode: "normal", inverted: false }) };
  class Fake { constructor() { return new Proxy(this, { get: (_o, k: string) => (k === "then" ? undefined : base[k] ?? (() => () => undefined)) }); } }
  return { ...real, TVChartManager: Fake };
});

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });
afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("T-260: bảng phân tích trên điện thoại", () => {
  it("đổi mã vẫn giữ bảng đang mở", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, top: 0, left: 0, right: 390, bottom: 600, width: 390, height: 600, toJSON: () => ({}) } as DOMRect);
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} });
    globalThis.fetch = vi.fn(async () => { throw new TypeError("không có mạng trong kiểm thử"); }) as never;
    const { default: Tab } = await import("./TaCommandCenterTab");
    const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host);
    const show = (ticker: string) => act(async () => { root.render(<Tab ticker={ticker} />); });
    const tab = () => host.querySelector<HTMLButtonElement>('[data-dock-tab="methods"]')!;
    await show("FPT");
    expect(tab().getAttribute("aria-selected")).toBe("false"); // điện thoại: mặc định đóng
    await act(async () => { tab().click(); });
    expect(tab().getAttribute("aria-selected")).toBe("true");
    series.loading = true; await show("CEO");
    expect(tab()).toBeNull();
    series.loading = false; await show("CEO");
    expect(tab().getAttribute("aria-selected")).toBe("true");
    await act(async () => { root.unmount(); });
  });
});
