// T-149 (Chart Pro C5b): đồng hồ đếm ngược dưới nhãn giá cuối; bảng phải thu gọn thành dải 36px chỉ khi có cờ.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import BarCountdown from "./BarCountdown";
import type { TVChartManager } from "../../../../lib/ta-command-center/TVChartManager";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });
const render = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return document.body; };
const tv = { lastPriceAnchor: () => ({ y: 200, scaleWidth: 64 }) } as unknown as TVChartManager;

describe("BarCountdown", () => {
  it("hiện mm:ss dưới giá cuối, chạy mỗi giây; không active / ngoài giờ -> không hiện", () => {
    vi.useFakeTimers();
    let t = Date.parse("2026-12-22T14:58:30+07:00");
    const b = render(<BarCountdown tv={tv} timeframe="D" active now={() => t} />);
    const el = b.querySelector("[data-testid=bar-countdown]") as HTMLElement;
    expect(el.textContent).toBe("01:30");
    expect([el.style.top, el.style.width]).toEqual(["210px", "64px"]);
    t += 1000; act(() => { vi.advanceTimersByTime(1000); });
    expect(b.querySelector("[data-testid=bar-countdown]")!.textContent).toBe("01:29");
    t = Date.parse("2026-12-22T15:01:00+07:00"); act(() => { vi.advanceTimersByTime(1000); });
    expect(b.querySelector("[data-testid=bar-countdown]")).toBeNull();
    act(() => root!.render(<BarCountdown tv={tv} timeframe="D" active={false} now={() => Date.parse("2026-12-22T10:00:00+07:00")} />));
    expect(b.querySelector("[data-testid=bar-countdown]")).toBeNull();
  });
});

describe("TVChartPanel — cờ taChartExtras", () => {
  const src = readFileSync(path.resolve(process.cwd(), "src/components/MainTabs/TaVnIndex/TVChartPanel.tsx"), "utf8");
  it("dải thu gọn, đồng hồ, nhãn Cao / Thấp chỉ khi cờ bật", () => {
    expect(src).toContain('isWide ? (ws.inspectorOpen ? "docked" : taChartExtras ? "rail" : "off")');
    expect(src).toContain("{taChartExtras && !classic && <BarCountdown");
    expect(src).toContain("tvApi?.setHighLowLabels(taChartExtrasOn)");
  });
});
