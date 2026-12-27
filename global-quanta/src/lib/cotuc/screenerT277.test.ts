// T-277 (đợt 2 rà soát tab Cổ tức): bộ lọc mặc định, nhãn rủi ro, sắp xếp, URL, ⚠ lợi suất, ngày trả tiền sau GDKHQ.
import { describe, expect, it } from "vitest";
import { DEFAULT_FILTER, detectRiskFlags, explainFilter, filterAndSortStocks, filterVerdict, riskReview, type DividendStock } from "../quant-cotuc";
import { dsToStock, type DqView, type DsRow } from "./dsStocks";
import { filterToSaved, sanitizePrefs, SCREENER_PRESETS } from "./screenerPrefs";
import { filterFromQuery, filterToQuery } from "../../hooks/useDividendFilterUrl";
import { yieldAnomaly } from "./universe-stocks";

const dq = { version: "DQ-v1", yield: { fy: 0.05, fyYear: 2025, median3: null, ttm: 0.05, catchUp: false, company: null }, trap: null } as unknown as DqView;
const row = (t: string, o: { div?: Partial<NonNullable<DsRow["div"]>>; fund?: Partial<NonNullable<DsRow["fund"]>>; price?: number | null; dq?: DqView | null } = {}): DsRow => ({
  t, name: t, sector: "Thép", sectorGroup: null, price: o.price === undefined ? 20000 : o.price, changePct: null, liquidity20: null, mcap: null, trend: null, ma50: null, ma200: null, rsi14: 50, rsRating: null, yieldGross: null, yieldNet: null,
  div: { ttmCash: 1000, payments12m: 1, stockPct12m: 0, lastEx: "2026-03-01", lastCash: 1000, nextEx: null, nextCash: null, nextPay: null, nextRecord: null, agmNext: null, lastFy: 2025, lastFyCash: 1000, streak: 3, cagr3: null, cuts5: 0, years5: 3, history: [], ...o.div },
  fund: { quarter: "Q3/2026", tpl: "corp", pe: 10, pb: 1, roe: 0.15, de: 0.3, interestCover: null, netDebtEbitda: null, netMargin: null, growthTtm: 0.1, npatYoY: 0.1, epsTtm: 2000, payout: 0.5, fcfCover: null, cfoToNpat: null, accrual: null, f: 6, m: null, mFlag: null, z: null, zZone: null, flags: [], ...o.fund },
  ex: null, dq: o.dq === undefined ? dq : o.dq });
const st = (t: string, o?: Parameters<typeof row>[1]) => dsToStock(row(t, o));

describe("bộ lọc mặc định", () => {
  const paidOld = st("OLD"), none = st("NON", { div: { ttmCash: 0, payments12m: 0, lastEx: "2022-06-01" } }), first = st("NEW", { div: { ttmCash: 0, payments12m: 0, lastEx: null, nextEx: "2099-01-10", nextCash: 500 } });
  it("hiện mã có trả tiền 12 tháng hoặc có đợt tới; ẩn mã không trả, đếm riêng; bật được 'hiện tất cả'", () => {
    expect([paidOld, none, first].map((s) => filterVerdict(s, DEFAULT_FILTER))).toEqual(["PASS", "NO_DIVIDEND", "PASS"]);
    expect(explainFilter([paidOld, none, first], DEFAULT_FILTER)).toMatchObject({ pass: 2, noDividend: 1, stale: 0 });
    expect(filterVerdict(none, { ...DEFAULT_FILTER, onlyDividend12m: false })).toBe("PASS");
    expect(filterVerdict({ ...none, payments12m: undefined }, DEFAULT_FILTER)).toBe("PASS"); // nguồn không gửi số đợt -> không ẩn
  });
  it("mẫu 'Xu hướng tăng' / 'Sắp ĐHCĐ' gồm cả mã không trả; lựa chọn mới lưu được", () => {
    for (const id of ["uptrend", "agm30"]) expect(SCREENER_PRESETS.find((p) => p.id === id)!.f.onlyDividend12m).toBe(false);
    expect(filterToSaved({ ...DEFAULT_FILTER, onlyDividend12m: false, hideStaleEvents: true })).toEqual({ onlyDividend12m: false, hideStaleEvents: true });
    expect(sanitizePrefs({ screens: [{ name: "A", filter: { onlyDividend12m: false } }] }).screens[0].filter).toEqual({ onlyDividend12m: false });
  });
});

describe("nhãn rủi ro", () => {
  it("mã lỗ có cờ (không phụ thuộc FEATURE_FUND_FIX) và chỉ một cờ cho cùng một việc", () => {
    const s = st("DCL", { fund: { epsTtm: -500, growthTtm: null, payout: null, pe: null } });
    expect(detectRiskFlags(s)).toEqual(["Đang lỗ (EPS 12 tháng ≤ 0)"]);
    expect(detectRiskFlags(st("DCL", { fund: { epsTtm: -500, growthTtm: null, growthStatus: "TO_LOSS", payout: null } }))).toEqual(["Đang lỗ (EPS 12 tháng ≤ 0)"]);
  });
  it("chỉ kết luận 'chưa thấy' khi đủ dữ liệu và không có bẫy / cờ BCTC", () => {
    expect(riskReview(st("OK1"))).toEqual({ flags: [], notes: [], missing: [] });
    expect(riskReview(st("MIS", { fund: { growthTtm: null, payout: null } })).missing).toEqual(["Tỷ lệ chi trả", "Tăng trưởng LNST"]);
    expect(riskReview(st("NDQ", { dq: null })).missing).toEqual(["Độ bền cổ tức"]);
    const t = riskReview(st("TRP", { dq: { ...dq, trap: ["giá giảm 40% trong 1 năm"] }, fund: { flags: ["Z_DISTRESS", "SEASON_DEV"] } }));
    expect(t.notes).toEqual(["Altman Z trong vùng nguy hiểm", "Dấu hiệu bẫy lợi suất: giá giảm 40% trong 1 năm"]);
    expect(riskReview(st("BNK", { fund: { tpl: "bank", na: ["f", "m", "z", "de"], de: null, flags: ["NEG_CFO"] } }))).toEqual({ flags: [], notes: [], missing: [] });
  });
});

describe("sắp xếp", () => {
  const open = { ...DEFAULT_FILTER, onlyDividend12m: false };
  it("theo Mã chạy đúng hai chiều; giá thiếu luôn xếp cuối", () => {
    const r = [st("HPG", { price: 30000 }), st("ACB", { price: null }), st("VNM", { price: 10000 })];
    const by = (f: keyof DividendStock, asc: boolean) => filterAndSortStocks(r, open, f, asc).map((s) => s.ticker);
    expect(by("ticker", true)).toEqual(["ACB", "HPG", "VNM"]); expect(by("ticker", false)).toEqual(["VNM", "HPG", "ACB"]);
    expect(by("price", true)).toEqual(["VNM", "HPG", "ACB"]); expect(by("price", false)).toEqual(["HPG", "VNM", "ACB"]);
  });
});

describe("URL", () => {
  it("bỏ giá trị hỏng, kẹp miền, có đủ lựa chọn mới, giữ tham số khác", () => {
    expect(filterFromQuery("?minYield=abc&minRoe=99&trend=X&onlyDividend12m=false&hideStaleEvents=true&showUnknown=1&tab=co-ban")).toEqual({ minRoe: 30, onlyDividend12m: false, hideStaleEvents: true });
    const q = new URLSearchParams(filterToQuery("?tab=co-ban&minYield=5", { ...DEFAULT_FILTER, onlyDividend12m: false }));
    expect(Object.fromEntries(q)).toEqual({ tab: "co-ban", onlyDividend12m: "false" });
  });
});

describe("cảnh báo ⚠ và ngày trả tiền", () => {
  const ev = (d: string, v: number, title: string, type = "CASH") => ({ eventType: type, exrightDate: d, valuePerShare: v, eventTitleVi: title }) as never;
  const two = [ev("2026-06-01", 1500, "Trả cổ tức đợt 2/2025"), ev("2026-11-01", 1000, "Trả cổ tức đợt 1/2026")];
  it("tạm ứng + chốt năm là nhịp thường: không ⚠ khi không trả dồn; trả dồn thì vẫn ⚠", () => {
    expect(yieldAnomaly(two, 6, "2026-12-27", { catchUp: false })).toBeNull();
    expect(yieldAnomaly(two, 6, "2026-12-27", { catchUp: true })!.fiscalYears).toEqual([2025, 2026]);
    expect(yieldAnomaly(two, 6, "2026-12-27")).not.toBeNull();
  });
  it("DS-v3 đã quy đổi thì không còn cảnh báo 'tính trên số cổ phiếu trước khi chia'", () => {
    const split = [ev("2026-06-01", 1500, "Trả cổ tức năm 2025"), ev("2026-08-01", 0, "Thưởng", "BONUS_ISSUE")];
    expect(yieldAnomaly(split, 6, "2026-12-27")!.reasons.join()).toContain("trước khi chia"); expect(yieldAnomaly(split, 6, "2026-12-27", { adjusted: true })).toBeNull();
  });
  it("đợt đã qua GDKHQ chưa trả tiền vẫn hiện ngày thanh toán; dòng dưới lợi suất là tổng 12 tháng", () => {
    const s = st("VNM", { div: { ttmCash: 5850, lastCash: 1500, pendingPay: { ex: "2026-12-15", pay: "2027-02-10", cash: 1500 } } });
    expect(s.paymentDate).toBe("10/02/2027"); expect(s.dividend12m).toBe(5850); expect(s.dividendAmount).toBe(1500);
    expect(st("AAA").paymentDate).toBe("");
  });
});
