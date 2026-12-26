// T-256: nối nến giữa hai khung, và chart phụ để trang cuộn được khi vuốt dọc.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { linkedIndex, type Frame } from "./multiTfModel";

const calls = vi.hoisted(() => [] as string[]);
vi.mock("../../../../lib/ta-command-center/TVChartManager", () => ({
  TVChartManager: class { constructor() { return new Proxy({}, { get: (_t, k) => (k === "then" ? undefined : (..._a: unknown[]) => { calls.push(String(k)); return () => {}; }) }); } },
}));

describe("linkedIndex — T-256", () => {
  it("tháng -> tuần: tuần có thứ Sáu thuộc tháng sau không nằm trong tháng này", () => {
    const M: Frame = { tf: "M", dates: ["2026-11-02", "2026-12-01"] };
    const W: Frame = { tf: "W", dates: ["2026-11-16", "2026-11-23", "2026-11-30"] };
    expect(W.dates[linkedIndex(M, 0, W)]).toBe("2026-11-23");
  });
  it("4 giờ buổi chiều mà thiếu dữ liệu 1 giờ buổi chiều: -1, không nhảy sang nến buổi sáng", () => {
    const H4: Frame = { tf: "4H", dates: ["2026-12-24T09:00:00+07:00", "2026-12-24T13:00:00+07:00", "2026-12-25T09:00:00+07:00"] };
    const H1: Frame = { tf: "1H", dates: ["2026-12-24T09:00:00+07:00", "2026-12-24T10:00:00+07:00", "2026-12-24T11:00:00+07:00", "2026-12-25T09:00:00+07:00"] };
    expect(linkedIndex(H4, 1, H1)).toBe(-1);
    expect(linkedIndex(H4, 0, H1)).toBe(2);
  });
});

it("T-256: chart phụ gọi allowPageScroll", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const { default: MiniTfChart } = await import("./MiniTfChart");
  const root = createRoot(document.createElement("div"));
  const bars = [{ date: "2026-12-24", open: 10, high: 11, low: 9, close: 10, volume: 1 }];
  await act(async () => { root.render(<MiniTfChart ticker="FPT" tf="D" bars={bars} forming={false} status={null} options={[]} layers={null} prefs={{ type: "candles", scale: "normal", inverted: false } as never} primitives={[]} maLines={null} plotStyles={{}} magnet={false} onPick={() => {}} onPromote={() => {}} onClose={() => {}} onReady={() => {}} />); });
  expect(calls).toContain("allowPageScroll");
  act(() => root.unmount());
});
