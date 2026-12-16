// PA2: tab Price Action dưới chart Kỹ thuật — 6 khối, khung D / W, chỉ số / khung trong ngày, bấm để nhảy tới nến.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { SWRConfig } from "swr";
import { cleanup, render, screen } from "../../../test/rtl-lite";
import PriceActionPanel from "./PriceActionPanel";
import { paParityBars } from "../../../lib/price-action/paParityFixture";

vi.mock("../../../services/marketDataClient", () => ({
  fetchMarketJson: async (path: string) => (path.includes("/securities") ? { securities: [{ symbol: "NAF", exchange: "HOSE" }] } : { tickers: [] }),
}));
afterEach(() => { cleanup(); vi.useRealTimers(); });
const bars = paParityBars(7, 24_000);

async function show(props: Partial<Parameters<typeof PriceActionPanel>[0]> = {}) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T09:00:00Z"));
  const onJump = vi.fn();
  render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
    <PriceActionPanel ticker="NAF" dailyBars={bars} timeframe="D" priceBasis="ADJUSTED_CUMULATIVE" onJump={onJump} {...props} />
  </SWRConfig>);
  await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); });
  return onJump;
}
const q = (id: string) => screen.getByTestId(id);

describe("PriceActionPanel", () => {
  it("khung ngày: đủ 6 khối + nhãn kiểm định; sàn HOSE; cấu trúc tuần làm bối cảnh", async () => {
    await show();
    for (const id of ["pa-dock-context", "pa-dock-buy", "pa-dock-sell", "pa-dock-zones", "pa-dock-patterns", "pa-dock-swings", "pa-dock-study", "pa-dock-validation"]) expect(q(id)).toBeTruthy();
    expect(q("pa-dock-context").textContent).toContain("HOSE · 10/50/100 đ");
    expect(q("pa-dock-context").textContent).toContain("Cấu trúc tuần (bối cảnh)");
    expect(q("pa-dock-context").textContent).toContain("nến ngày cuối đã đóng");
    expect(q("pa-dock-validation").textContent).toContain("PA-VOL-r1 · KHÔNG ĐẠT");
    expect(document.querySelectorAll('[data-testid="pa-dock-zone"]').length).toBeGreaterThan(0);
    expect(document.querySelectorAll('[data-testid="pa-dock-pattern"]').length).toBeGreaterThan(0);
    expect(q("pa-dock-study").textContent).toMatch(/5 phiên.*10 phiên.*20 phiên/s);
    expect(q("pa-dock-buy").querySelectorAll('[data-testid="pa-dock-setup-row"]').length).toBeGreaterThan(0);
  });
  it("bấm mẫu nến / đỉnh đáy -> nhảy chart tới đúng ngày", async () => {
    const onJump = await show();
    const pat = document.querySelector<HTMLButtonElement>('[data-testid="pa-dock-pattern"]')!;
    await act(async () => { pat.click(); });
    expect(onJump).toHaveBeenCalledTimes(1);
    expect(bars.map((b) => b.date)).toContain(onJump.mock.calls[0][0]);
    await act(async () => { document.querySelector<HTMLButtonElement>('[data-testid="pa-dock-swing"]')!.click(); });
    expect(onJump).toHaveBeenCalledTimes(2);
  });
  it("khung tuần: chạy trên nến tuần (ngày thứ Hai), khung ngày làm bối cảnh, đơn vị 'tuần'", async () => {
    const onJump = await show({ timeframe: "W" });
    expect(q("pa-dock-context").textContent).toContain("Cấu trúc ngày (bối cảnh)");
    expect(q("pa-dock-study").textContent).toMatch(/5 tuần/);
    expect(q("pa-dock-context").textContent).toMatch(/đến tuần \d{2}\/\d{2}\/\d{4}/);
    await act(async () => { document.querySelector<HTMLButtonElement>('[data-testid="pa-dock-swing"]')!.click(); });
    expect(new Date(`${onJump.mock.calls[0][0]}T00:00:00Z`).getUTCDay()).toBe(1);
  });
  it("mã chỉ số và khung trong ngày: không chạy engine, báo rõ lý do", async () => {
    await show({ ticker: "VNINDEX" });
    expect(q("pa-dock").textContent).toContain("không áp dụng cho chỉ số VNINDEX");
    cleanup();
    await show({ timeframe: "1H" });
    expect(q("pa-dock").textContent).toContain("khung Ngày hoặc Tuần");
  });
});

describe("PriceActionPanel — chờ danh sách mã", () => {
  it("chưa có danh sách mã: báo đang tải, chưa hiện kết quả tạm tính", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <PriceActionPanel ticker="NAF" dailyBars={bars} timeframe="D" priceBasis="ADJUSTED_CUMULATIVE" />
    </SWRConfig>);
    expect(screen.getByTestId("pa-dock").textContent).toContain("Đang tải danh sách mã");
    expect(document.querySelector('[data-testid="pa-dock-context"]')).toBeNull();
  });
});
