// PA2: tab Price Action dưới chart Kỹ thuật — 6 khối, khung D / W, chỉ số / khung trong ngày, bấm để nhảy tới nến.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { SWRConfig } from "swr";
import { cleanup, render, screen } from "../../../test/rtl-lite";
import PriceActionPanel from "./PriceActionPanel";
import { paParityBars } from "../../../lib/price-action/paParityFixture";

const gw = vi.hoisted(() => ({ exchange: "HOSE", limits: [] as unknown[], asked: [] as string[] }));
vi.mock("../../../services/marketDataClient", () => ({
  fetchMarketJson: async (path: string) => {
    if (path.includes("/price-limits")) { gw.asked.push(path); return { limits: gw.limits }; }
    return path.includes("/securities") ? { securities: [{ symbol: "NAF", exchange: gw.exchange }] } : { tickers: [] };
  },
}));
afterEach(() => { cleanup(); vi.useRealTimers(); gw.exchange = "HOSE"; gw.limits = []; gw.asked.length = 0; });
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

describe("PriceActionPanel — mã chuyển HNX sang HOSE 28/12/2026 (T-251)", () => {
  const hnx = { symbol: "NAF", refPrice: 20_000, ceiling: 22_000, floor: 18_000 }, hose = { ...hnx, ceiling: 21_400, floor: 18_600 };
  it("phiên cuối còn biên độ HNX: ghi rõ nến cũ theo HNX ±10%", async () => {
    gw.limits = [hnx];
    await show();
    expect(gw.asked).toEqual(["/api/market/price-limits?date=2026-12-23", "/api/market/price-limits?date=2026-12-22"]);
    expect(q("pa-dock-context").textContent).toContain("HOSE · 10/50/100 đ");
    expect(q("pa-dock-moved").textContent).toBe("Trước 28/12/2026: HNX, biên độ ±10%, bước giá 100 đ");
  });
  it("HOSE từ trước: không có dòng chuyển sàn; chưa có số liệu: như trước", async () => {
    gw.limits = [hose];
    await show();
    expect(document.querySelector('[data-testid="pa-dock-moved"]')).toBeNull();
    cleanup();
    gw.limits = [];
    await show();
    expect(q("pa-dock-context").textContent).toContain("HOSE · 10/50/100 đ");
    expect(document.querySelector('[data-testid="pa-dock-moved"]')).toBeNull();
  });
  it("mã UPCoM hoặc còn ở HNX: không hỏi giá trần / sàn cũ", async () => {
    gw.exchange = "UPCOM"; gw.limits = [hnx];
    await show();
    expect(gw.asked).toEqual([]);
    expect(document.querySelector('[data-testid="pa-dock-moved"]')).toBeNull();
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
    await act(async () => { await Promise.resolve(); });
  });
});

describe("PA4 — cảnh báo từ thẻ setup", () => {
  it("không truyền alerts -> không có nút (như PA2)", async () => {
    await show();
    expect(document.querySelectorAll('[data-testid="pa-dock-alerts"]').length).toBe(0);
  });
  it("khung ngày: setup đang chờ có nút kích hoạt + cắt lỗ; bấm gọi add đúng setup / vai trò; đã gắn -> tắt nút", async () => {
    const add = vi.fn();
    const armed = (_s: unknown, r: string) => r === "stop";
    await show({ alerts: { add, armed, note: null } });
    const rows = [...document.querySelectorAll<HTMLElement>('[data-testid="pa-dock-setup-row"]')];
    const forming = rows.filter((r) => r.dataset.setupState === "forming");
    expect(forming.length).toBeGreaterThan(0);
    const trig = forming[0].querySelector<HTMLButtonElement>('[data-testid="pa-dock-alert-trigger"]')!;
    const stop = forming[0].querySelector<HTMLButtonElement>('[data-testid="pa-dock-alert-stop"]')!;
    expect(trig.disabled).toBe(false);
    expect(stop.disabled).toBe(true);
    expect(stop.textContent).toContain("Đã gắn");
    await act(async () => { trig.click(); });
    expect(add).toHaveBeenCalledTimes(1);
    expect(add.mock.calls[0][0].state).toBe("forming");
    expect(add.mock.calls[0][1]).toBe("trigger");
    for (const r of rows.filter((x) => x.dataset.setupState === "triggered")) expect(r.querySelector('[data-testid="pa-dock-alert-trigger"]')).toBeNull();
  });
  it("chưa đăng nhập: nút tắt + ghi lý do; khung tuần: chỉ ghi 'chỉ khung Ngày'", async () => {
    await show({ alerts: { add: vi.fn(), armed: () => false, note: "Cần đăng nhập" } });
    const b = document.querySelector<HTMLButtonElement>('[data-testid="pa-dock-alert-trigger"], [data-testid="pa-dock-alert-stop"]')!;
    expect(b.disabled).toBe(true);
    expect(document.querySelector('[data-testid="pa-dock-alerts"]')!.textContent).toContain("Cần đăng nhập");
    cleanup();
    await show({ timeframe: "W", alerts: { add: vi.fn(), armed: () => false, note: null } });
    expect(document.querySelectorAll('[data-testid="pa-dock-alerts"]').length).toBe(0);
    expect(q("pa-dock-buy").textContent + q("pa-dock-sell").textContent).toContain("Cảnh báo chỉ cho khung Ngày");
  });
});

