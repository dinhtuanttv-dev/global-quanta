// T-278 / T-279 / T-280 giao diện: cột tự ẩn, dấu TO, dòng mở bằng bàn phím, thẻ điện thoại, nhãn còn vào được, đợt chỉ CafeF có, chuỗi năm "≥".
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DIVIDEND_STOCKS, type DividendStock } from "../../../../lib/quant-cotuc";
import { hiddenColumns } from "../../../../lib/cotuc/screenerPrefs";
import { entryState, type ToOverview, type ToRadarRow } from "../../../../lib/cotuc/to";
import { dividendHabits, type CorpEvent } from "../../../../lib/events/calendar";
import { dsToStock, type DqView, type DsRow } from "../../../../lib/cotuc/dsStocks";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("../../../../hooks/useBoardQuotes", () => ({ useBoardQuotes: () => ({ quotes: {}, flash: {}, now: 0 }) }));
const { DividendScreenerTable } = await import("./DividendScreenerTable");
const { ScreenerCards } = await import("./ScreenerCards");
const { ToRadar } = await import("../to/ToRadar");
const { default: DividendQualityPanel } = await import("./DividendQualityPanel");

const stock = (ticker: string, over: Partial<DividendStock> = {}): DividendStock => ({ ...DIVIDEND_STOCKS[0], ticker, sector: "Thép", price: 20000, dividendYield: 5, dividend12m: 1000, exDividendDate: "", paymentDate: "", agmDate: "", ...over });
const to = (t: string, o: Partial<ToRadarRow> = {}): ToRadarRow => ({ t, name: null, sector: null, ex: "2027-01-05", disclosed: "2026-12-23", check: null, cash: 2000, yieldPre: 0.06, bucket: "≥5%", yieldNow: 0.06, lastPrice: 34, lastPriceDate: null, adv: 5e10, liquidityOk: true, entryDate: null, limitUpEntry: null, qualifies: true, sessionsSinceAnn: 0, runUp: null, runUpPct: null, runUpShareOfTypical: null, buyDate: "2026-12-28", lastCumDate: "2027-01-04", sessionsLeft: 4, t2Ok: true, expected: { n: 101, mean: 0.0148, ci95: [0.004, 0.027], hit: 0.624 }, weakSector: false, label: "THĂM DÒ", ...o });
let root: Root | null = null;
const render = async (ui: ReactElement) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); await act(async () => { root!.render(ui); }); return el; };
afterEach(async () => { await act(async () => root?.unmount()); root = null; document.body.innerHTML = ""; });
const table = { sortField: "dividendYield", sortAsc: false, onSort: () => {}, isPinned: () => false, onTogglePin: () => {}, livePrices: {}, liveChangePct: {}, flash: {}, now: 0 };

describe("T-279 cột tự ẩn", () => {
  const rows = Array.from({ length: 20 }, (_, i) => stock(`A${i}`, i === 0 ? { paymentDate: "06/01/2027", agmDate: "20/01/2027" } : {}));
  it("dưới 20% có nội dung thì ẩn; bật tay thì hiện; đang lọc riêng nhóm có đợt thì tự hiện", () => {
    const has = (t: string) => t === "A0";
    expect([...hiddenColumns({}, rows, has)]).toEqual(["payAgm", "window", "expected", "decision"]);
    expect([...hiddenColumns({ window: true, pe: false }, rows, has)]).toEqual(["payAgm", "pe", "expected", "decision"]);
    expect([...hiddenColumns({}, rows.slice(0, 3), has)]).toEqual([]);
    expect([...hiddenColumns({}, [], has)]).toContain("window");
  });
  it("cột ẩn nhưng thông tin còn: dấu TO cạnh mã, ngày trả và ĐHCĐ dưới GDKHQ; mã là nút, không gọi mở hai lần", async () => {
    const onSelect = vi.fn(), by = new Map([["A0", to("A0", { t2Ok: false, sessionsLeft: 1 })]]);
    const el = await render(<DividendScreenerTable {...table} onSelect={onSelect} rows={rows} toByTicker={by} hidden={hiddenColumns({}, rows, (t) => by.has(t))} />);
    expect(el.querySelector('[data-testid="to-mark-A0"]')!.getAttribute("title")).toContain("không kịp T+2");
    expect(el.querySelector('[data-testid="pay-agm-A0"]')!.textContent).toBe("trả 06/01 · ĐHCĐ 20/01");
    const b = el.querySelector<HTMLButtonElement>('button[aria-label="Mở hồ sơ A0"]')!; expect(b.closest("td")!.className).toContain("sticky");
    await act(async () => { b.click(); }); expect(onSelect).toHaveBeenCalledTimes(1);
    expect(el.querySelectorAll("tbody tr")[0].querySelectorAll("td")).toHaveLength(el.querySelectorAll("thead tr:last-child th").length);
  });
});

describe("T-279 thẻ điện thoại", () => {
  it("40 thẻ rồi hiện thêm; bấm thẻ mở mã, bấm sao chỉ ghim", async () => {
    const onSelect = vi.fn(), onTogglePin = vi.fn(), rows = Array.from({ length: 50 }, (_, i) => stock(`B${i}`));
    const el = await render(<ScreenerCards rows={rows} sortField="dividendYield" sortAsc={false} onSortChange={() => {}} onSelect={onSelect} isPinned={() => false} onTogglePin={onTogglePin} livePrices={{ B0: 21000 }} liveChangePct={{ B0: 1.2 }} />);
    const n = () => el.querySelectorAll('[data-testid="screener-card"]').length; expect(n()).toBe(40);
    expect(el.querySelector('[data-testid="screener-card"]')!.textContent).toContain("21.00"); expect(el.textContent).toContain("còn 10");
    await act(async () => { el.querySelector<HTMLButtonElement>('[data-testid="cards-more"]')!.click(); }); expect(n()).toBe(50);
    await act(async () => { el.querySelector<HTMLButtonElement>('[aria-label="Ghim B0"]')!.click(); }); expect(onTogglePin).toHaveBeenCalledWith("B0"); expect(onSelect).not.toHaveBeenCalled();
    await act(async () => { el.querySelector<HTMLButtonElement>('[aria-label="Mở hồ sơ B0"]')!.click(); }); expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

describe("T-279 Radar: còn vào đúng quy tắc hay đã quá", () => {
  it("chỉ đợt chưa qua phiên vào và kịp T+2 mới xanh", async () => {
    expect([to("A"), to("B", { sessionsSinceAnn: 1 }), to("C", { t2Ok: false }), to("D", { qualifies: false })].map(entryState)).toEqual(["OPEN", "PASSED", "CLOSED", "NO"]);
    const data = { rule: { minYield: 0.05 }, radar: { asOf: "2026-12-27", priceAsOf: "2026-12-25", rows: [to("SAB", { t2Ok: false, sessionsSinceAnn: 28 }), to("IDC", { sessionsSinceAnn: 2 })] } } as unknown as ToOverview;
    const el = await render(<ToRadar data={data} />);
    expect(el.querySelector('[data-testid="to-open-count"]')!.textContent).toContain("0 còn vào"); expect(el.querySelector('[data-testid="to-q-SAB"]')!.textContent).toBe("đủ ĐK · quá hạn vào"); expect(el.querySelector('[data-testid="to-q-IDC"]')!.textContent).toBe("đủ ĐK · đã qua phiên vào");
    expect(el.textContent).not.toContain("ĐỦ ĐIỀU KIỆN");
  });
});

describe("T-278 / T-280 số liệu", () => {
  const cash = (y: number) => ({ cat: "CASH", cash: 1000, year: y, ex: `${y + 1}-06-01`, date: `${y + 1}-06-01`, disclosed: null }) as unknown as CorpEvent;
  it("chuỗi năm chạm mép nguồn 2022 là 'ít nhất'", () => {
    expect(dividendHabits([2021, 2022, 2023, 2024, 2025].map(cash), 2026)).toMatchObject({ streak: 5, atLeast: true });
    expect(dividendHabits([2022, 2024, 2025].map(cash), 2026)).toMatchObject({ streak: 2, atLeast: false }); expect(dividendHabits([], 2026)).toMatchObject({ streak: 0, atLeast: false });
  });
  it("RS lấy từ dữ liệu Bộ lọc", () => { expect(dsToStock({ t: "SIP", name: "", price: 1, rsRating: 87, div: null, fund: null } as unknown as DsRow).rsRating).toBe(87); });
  it("bảng độ bền: có parent thì tách cổ đông công ty mẹ khỏi dòng tiền hợp nhất; không có thì như cũ", async () => {
    const dq = { version: "DQ", yield: {}, company: { years: 20, streak: 15, cuts10: 3 }, lintner: { ok: false, n: 3, reason: "chưa đủ 8 năm" }, checks: [], checksPassed: 0, checksKnown: 0, risk: null, trap: null } as unknown as DqView;
    const on = await render(<DividendQualityPanel dq={{ ...dq, parent: { from: 2022, to: 2024, streak: 0, gapKnown: true, cuts: 0, comps: 0 } }} />);
    expect(on.querySelector('[data-testid="dq-parent"]')!.textContent).toContain("công ty mẹ: 0 niên độ"); expect(on.textContent).toContain("gồm trả cổ đông thiểu số: chi cổ tức tiền 15 năm");
    await act(async () => root!.render(<DividendQualityPanel dq={dq} />)); expect(on.querySelector('[data-testid="dq-parent"]')).toBeNull(); expect(on.textContent).toContain("Chi cổ tức tiền 15 năm liên tục");
  });
});
