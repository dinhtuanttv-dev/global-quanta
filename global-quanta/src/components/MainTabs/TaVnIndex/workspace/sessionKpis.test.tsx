import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { fmtVol, sessionKpis } from "./sessionKpis";
import SessionKpiStrip from "./SessionKpiStrip";
import SessionBrief from "./SessionBrief";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLDivElement | null = null;
function render(el: ReactElement) { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); act(() => root!.render(el)); }
const q = (id: string) => host!.querySelector(`[data-testid="${id}"]`) as HTMLElement;
const click = (id: string) => act(() => { q(id).click(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const bar = (i: number, o: Partial<OhlcvBar> = {}): OhlcvBar => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, open: 100, high: 102, low: 98, close: 100, volume: 1000, ...o });

describe("sessionKpis (T-011 P4)", () => {
  it("rỗng → null; 1 nến → không có thay đổi / TB20 / ATR", () => {
    expect(sessionKpis([])).toBeNull();
    const k = sessionKpis([bar(0)])!;
    expect(k.close).toBe(100);
    expect(k.chg).toBeNull();
    expect(k.rangePct).toBeNull();
    expect(k.volRatio).toBeNull();
    expect(k.atr14).toBeNull();
  });

  it("thay đổi, biên độ, KL / TB20 (20 nến TRƯỚC, không gồm nến cuối), ATR 14 theo %", () => {
    const bars = Array.from({ length: 21 }, (_, i) => bar(i));
    bars[20] = bar(20, { close: 105, high: 106, low: 99, volume: 3000 });
    const k = sessionKpis(bars)!;
    expect(k.chg).toBe(5);
    expect(k.chgPct).toBeCloseTo(5, 10);
    expect(k.range).toBe(7);
    expect(k.rangePct).toBeCloseTo(7, 10);
    expect(k.volAvg20).toBe(1000);
    expect(k.volRatio).toBe(3);
    // TR = 4 cho 20 nến đầu; nến cuối TR = max(7, |106−100|, |99−100|) = 7 → ATR Wilder: ((4·13 + 4)/14 …) — chỉ cần > 4 và % đúng công thức.
    expect(k.atr14).toBeGreaterThan(4);
    expect(k.atrPct).toBeCloseTo((k.atr14! / 105) * 100, 10);
  });

  it("thiếu khối lượng (0) → không tính tỷ lệ, không bịa số", () => {
    const bars = Array.from({ length: 21 }, (_, i) => bar(i, { volume: i === 5 ? 0 : 1000 }));
    expect(sessionKpis(bars)!.volAvg20).toBeNull();
    bars[20] = bar(20, { volume: 0 });
    expect(sessionKpis(bars)!.volume).toBeNull();
  });

  it("định dạng khối lượng tiếng Việt", () => {
    expect(fmtVol(488_590_000)).toBe("488,6 tr");
    expect(fmtVol(2_100_000_000)).toBe("2,1 tỷ");
  });
});

describe("SessionKpiStrip + SessionBrief", () => {
  it("dải 3 ô (không còn ô Đóng cửa trùng thanh đầu), thiếu dữ liệu hiện —", () => {
    const bars = [bar(0), bar(1, { close: 101 })];
    render(<SessionKpiStrip bars={bars} timeframe="D" />);
    const strip = q("session-kpis");
    expect(strip.querySelectorAll("[data-kpi]")).toHaveLength(3);
    expect(strip.querySelector('[data-kpi="close"]')).toBeNull();
    expect(strip.textContent).not.toContain("Đóng cửa");
    expect(strip.querySelector('[data-kpi="vol"] .ta-kpi-val')?.textContent).toBe("—");
    expect(strip.querySelector('[data-kpi="atr"] .ta-kpi-val')?.textContent).toBe("—");
  });

  it("thẻ tóm tắt: câu đầu trắng, '…' mở câu 3, nút AI chỉ gọi callback", () => {
    let asked = 0;
    render(<SessionBrief ticker="VNINDEX" summary={["Câu một.", "Câu hai.", "Câu ba."]} closes={[1, 2, 3, 2]} onAskAi={() => { asked++; }} />);
    const text = q("brief-text");
    expect(text.querySelector(".text-slate-100")?.textContent).toBe("Câu một.");
    expect(text.textContent).not.toContain("Câu ba.");
    click("brief-more");
    expect(q("brief-text").textContent).toContain("Câu ba.");
    click("brief-ai");
    expect(asked).toBe(1);
    expect(q("brief-spark")).toBeTruthy();
    expect(host!.textContent).toMatch(/Thử nghiệm · mô tả/);
  });
});
