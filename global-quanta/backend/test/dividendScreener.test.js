import test from "node:test";
import assert from "node:assert/strict";
import { buildScreener, createDividendScreener, dividendProfile, screenerRow } from "../src/market/events/dividendScreener.js";
import { buildSummaryRow } from "../src/market/fundamentals/kqkdEngine.js";

const C = (ex, cash, year = null, extra = {}) => ({ cat: "CASH", ex, cash, year, ...extra });
test("BL1 hồ sơ cổ tức: 12 tháng, đợt kế tiếp, năm tài chính, chuỗi năm, tăng trưởng 3 năm, số lần cắt", () => {
  const ev = [C("2022-06-10", 1000, 2021), C("2023-06-10", 1200, 2022), C("2024-06-10", 1500, 2023), C("2025-06-10", 1000, 2024), C("2025-12-10", 800, 2025), C("2026-06-10", 1200, 2025),
    C("2026-12-01", 900, 2026, { pay: "2026-12-20" }), { cat: "BONUS", ex: "2026-03-01", ratio: 20 }, { cat: "AGM", meeting: "2027-04-20" }];
  const p = dividendProfile(ev, "2026-11-07");
  assert.equal(p.ttmCash, 2000); assert.equal(p.payments12m, 2);
  assert.deepEqual([p.nextEx, p.nextCash, p.nextPay, p.agmNext, p.stockPct12m], ["2026-12-01", 900, "2026-12-20", "2027-04-20", 20]);
  assert.deepEqual([p.lastFy, p.lastFyCash, p.streak], [2025, 2000, 5]);
  assert.equal(p.cagr3, Math.round((Math.pow(2000 / 1200, 1 / 3) - 1) * 1e4) / 1e4);
  assert.deepEqual([p.cuts5, p.years5], [1, 4]); // 2024 < 0,9 × 2023
});
test("BL1 một dòng: lợi suất trước/sau thuế, P/E, P/B, chi trả = DPS / EPS 12 tháng, độ phủ dòng tiền tự do; thiếu -> null", () => {
  const div = dividendProfile([C("2026-06-10", 2000, 2025)], "2026-11-07");
  const kq = { quarter: "Q3/2026", tpl: "corp", mcap: 100e12, equity: 25e12, roe: 0.24, kpi: { debtToEquity: 0.4 }, ttm: { eps: 5000, npat: 10e12, cfo: 9e12, capex: -3e12 }, f: 7, ttmGrowth: { value: 0.15 } };
  const r = screenerRow({ t: "AAA", uni: { name: "A", industry: "CNTT" }, scan: { price: 50000, priceTrend: "UP", rsi14: 55 }, kq, div, ex: null });
  assert.deepEqual([r.yieldGross, r.yieldNet, r.fund.pe, r.fund.pb, r.fund.payout], [0.04, 0.038, 10, 4, 0.4]);
  // cổ tức trả = 2.000 × (10e12 / 5.000 = 2 tỷ cp) = 4e12; FCF = 9e12 − 3e12 = 6e12 -> độ phủ 1,5
  assert.equal(r.fund.fcfCover, 1.5);
  const bare = screenerRow({ t: "BBB", uni: {}, scan: null, kq: null, div: dividendProfile([], "2026-11-07"), ex: null });
  assert.deepEqual([bare.price, bare.yieldGross, bare.fund, bare.trend], [null, null, null, null]);
  const loss = screenerRow({ t: "CCC", uni: {}, scan: { price: 10000 }, kq: { ...kq, ttm: { ...kq.ttm, eps: -200 } }, div, ex: null });
  assert.deepEqual([loss.fund.pe, loss.fund.payout], [null, null]); // lỗ: không tính P/E, chi trả
});
test("BL1 dịch vụ: ghép đủ danh mục, độ phủ dữ liệu, đệm theo mốc nguồn (đổi nguồn mới dựng lại)", async () => {
  let gen = "g1"; let builds = 0;
  const s = createDividendScreener({ getKv: async (k) => (k === "scanner:universe" ? { builtAt: "u", tickers: [{ ticker: "AAA" }, { ticker: "BBB" }] } : { generatedAt: gen, items: [{ ticker: "AAA", price: 10000 }] }),
    getKqSummary: async () => { builds += 1; return { builtAt: "k", rows: [] }; }, getEvents: () => ({ fetchedAt: "e", events: [{ t: "AAA", cat: "CASH", ex: "2026-06-01", cash: 500 }] }), getEx: () => null, now: () => Date.parse("2026-11-07T01:00:00Z") });
  const a = await s.get();
  assert.equal(a.count, 2); assert.equal(a.coverage.price, 1); assert.equal(a.rows[0].yieldGross, 0.05);
  assert.equal(await s.get(), a); // cùng mốc -> cùng bản
  gen = "g2"; assert.notEqual(await s.get(), a);
  assert.equal(buildScreener({ universe: [], scanItems: [], kqRows: [], eventsByTicker: new Map(), today: "2026-11-07" }).count, 0);
});

test("BL3 điểm FM-v1 trong DS: xếp hạng toàn mặt cắt, nhãn theo kiểm định", async () => {
  const { FM_LABEL } = await import("../src/market/events/dividendScreener.js");
  const f = (i) => ({ yield: 0.02 + 0.01 * i, payout5: 0.5, fcfCover5: 1, streak: 5, cuts10: 0, divCagr3: 0.05, npatGrowth: 0.1, roe: 0.1 + 0.01 * i, cfoToNpat: 1, accrual: 0, earningsYield: 0.08, bookYield: 0.5, vol1y: 0.4 - 0.01 * i, mdd1y: -0.3 });
  const uni = Array.from({ length: 6 }, (_, i) => ({ ticker: `S${i}`, sectorGroup: "A" }));
  const doc = buildScreener({ universe: uni, scanItems: [], kqRows: [], eventsByTicker: new Map(), dqByTicker: Object.fromEntries(uni.map((u, i) => [u.ticker, { series: [], risk: null, fm: f(i) }])), today: "2026-11-07" });
  const s5 = doc.rows.find((r) => r.t === "S5").fm, s0 = doc.rows.find((r) => r.t === "S0").fm;
  assert.equal(s5.rank, 1); assert.equal(s5.quintile, 5); assert.equal(s0.quintile, 1); assert.equal(s5.label, FM_LABEL); assert.equal(FM_LABEL, "MÔ TẢ");
  assert.equal(doc.coverage.fm, 6);
});

test("EPS-v1 (P0): số CP lấy trực tiếp; ngân hàng KHÔNG ÁP DỤNG dòng tiền tự do / CFO / accrual; ghi nguồn EPS + đối chiếu", () => {
  const div = dividendProfile([C("2026-06-10", 500, 2025)], "2026-11-07");
  const bank = { quarter: "Q3/2026", tpl: "bank", mcap: 118e12, equity: 104e12, roe: 0.165, cfoToNpat: 0.23, accrual: 0.012,
    ttm: { eps: 2773, npat: 16.096e12, cfo: 3.7e12, capex: -1.2e12, shares: 5804421957, epsSource: "VND_EPS_TR", epsCheck: 0.0001 } };
  const r = screenerRow({ t: "ACB", uni: {}, scan: { price: 20350 }, kq: bank, div, ex: null });
  assert.equal(r.fund.pe, 7.3386); assert.equal(r.fund.epsTtm, 2773); assert.equal(r.fund.epsSource, "VND_EPS_TR"); assert.equal(r.fund.epsCheck, 0.0001);
  assert.deepEqual([r.fund.fcfCover, r.fund.cfoToNpat, r.fund.accrual], [null, null, null]);
  assert.ok(r.fund.na.includes("fcfCover") && r.fund.na.includes("f"));
  assert.equal(r.fund.payout, Math.round((500 / 2773) * 1e4) / 1e4);
  const corp = screenerRow({ t: "AAA", uni: {}, scan: { price: 50000 }, kq: { ...bank, tpl: "corp", ttm: { eps: 5000, npat: 10e12, cfo: 9e12, capex: -3e12, shares: 2.5e9 } }, div, ex: null });
  // số CP lấy trực tiếp 2,5 tỷ (không suy 10e12 / 5.000 = 2 tỷ): cổ tức trả 500 × 2,5 tỷ = 1,25e12; FCF 6e12 -> 4,8
  assert.equal(corp.fund.fcfCover, 4.8); assert.deepEqual(corp.fund.na, []);
});

test("T-084 FEATURE_DIV_NORMALIZE: lợi suất theo niên độ gần nhất — GDKHQ trôi không cộng hai đợt của hai niên độ", () => {
  // Trả 2.000 đ/năm, GDKHQ 20/12/2025 (niên độ 2024) và 15/12/2026 (niên độ 2025); hôm nay 17/12/2026; giá 40.000 đ.
  const ev = [C("2024-12-18", 2000, 2023), C("2025-12-20", 2000, 2024), C("2026-12-15", 2000, 2025)];
  const off = screenerRow({ t: "AAA", uni: {}, scan: { price: 40000 }, kq: null, div: dividendProfile(ev, "2026-12-17"), ex: null });
  assert.equal(off.yieldGross, 0.1); // tắt: y như main (lỗi CB-02)
  const p = dividendProfile(ev, "2026-12-17", { normalize: true });
  assert.equal(p.ttmCash, 4000); assert.equal(p.annualCash, 2000); assert.equal(p.yieldBasis, "FY2025");
  const on = screenerRow({ t: "AAA", uni: {}, scan: { price: 40000 }, kq: { ttm: { eps: 4000 } }, div: p, ex: null, normalize: true });
  assert.equal(on.yieldGross, 0.05); assert.equal(on.fund.payout, 0.5); assert.equal(on.div.annualCash, 2000);
  // Trả hai đợt trong cùng niên độ (tạm ứng + còn lại) vẫn cộng đủ.
  const two = dividendProfile([C("2026-01-10", 1000, 2025), C("2026-07-10", 1500, 2025)], "2026-12-17", { normalize: true });
  assert.equal(two.annualCash, 2500);
});

test("T-084 FEATURE_DIV_NORMALIZE: lịch sử cổ tức/CP quy về số CP hiện tại sau thưởng — không báo cắt oan", () => {
  const ev = [C("2022-06-10", 2000, 2021), C("2023-06-10", 2000, 2022), C("2024-06-10", 2000, 2023), { cat: "BONUS", ex: "2025-03-01", ratio: 50 }, { cat: "BONUS", ex: "2025-03-01", ratio: 50 },
    C("2025-06-10", 1500, 2024), C("2026-06-10", 1500, 2025)];
  const off = dividendProfile(ev, "2026-12-17");
  assert.equal(off.cuts5, 1); // tắt: y như main (lỗi CB-03)
  const on = dividendProfile(ev, "2026-12-17", { normalize: true });
  assert.equal(on.cuts5, 0);
  assert.ok(Math.abs(on.cagr3 - ((1500 / (2000 / 1.5)) ** (1 / 3) - 1)) < 1e-4);
  assert.deepEqual(on.history.at(0), [2021, 1333.33]); // 2.000 / 1,5 (đợt thưởng trùng chỉ tính một lần)
  assert.equal(on.annualCash, 1500);
});

test("T-084 FEATURE_DIV_NORMALIZE: bản ghi trùng (cùng GDKHQ + số tiền) chỉ tính một lần, hai đợt khác số tiền cùng ngày vẫn cộng", () => {
  const dup = [C("2026-06-10", 1500, 2025, { id: "a" }), C("2026-06-10", 1500, 2025, { id: "b" })];
  assert.equal(dividendProfile(dup, "2026-12-17").ttmCash, 3000); // tắt: y như main (lỗi CB-04)
  assert.equal(dividendProfile(dup, "2026-12-17", { normalize: true }).ttmCash, 1500);
  assert.equal(dividendProfile([C("2026-06-10", 500, 2025), C("2026-06-10", 300, 2025)], "2026-12-17", { normalize: true }).ttmCash, 800);
  const b = buildScreener({ universe: [{ ticker: "AAA" }], scanItems: [{ ticker: "AAA", price: 30000 }], kqRows: [], eventsByTicker: new Map([["AAA", dup]]), exByTicker: {}, today: "2026-12-17", normalize: true });
  assert.equal(b.rows[0].yieldGross, 0.05);
});

// T-085: chuỗi quý doanh nghiệp n quý tới Q3/2026, công bố 30 ngày sau quý.
function corpQuarters(n, f) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const k = 2026 * 4 + 2 - i; const y = Math.floor(k / 4), q = (k % 4) + 1, m = q * 3;
    const fiscal = `${y}-${String(m).padStart(2, "0")}-${m === 3 || m === 12 ? 31 : 30}`;
    out.push({ fiscal, created: new Date(Date.parse(fiscal) + 30 * 864e5).toISOString().slice(0, 10), v: f(i) });
  }
  return out;
}

test("T-085 FEATURE_FUND_FIX: ROE / P/B trên VCSH công ty mẹ (trừ lợi ích CĐ không kiểm soát); tắt = y như main", () => {
  // VCSH 1.000 tỷ, NCI 400 tỷ -> VCSH mẹ 600 tỷ; LNST mẹ 30 tỷ/quý -> TTM 120 tỷ. ROE đúng 20%.
  const row = buildSummaryRow({ ticker: "AAA", tpl: "corp", quarters: corpQuarters(8, () => ({ revenue: 500e9, gross: 100e9, npat: 40e9, npatParent: 30e9, assets: 3000e9, equity: 1000e9, nci: 400e9, liabilities: 2000e9 })), annual: [] }, { today: "2026-12-17", mcap: 1200e9 });
  assert.equal(row.roe, 0.12); // KQKD giữ công thức cũ
  assert.equal(row.roeParent, 0.2); assert.equal(row.equityParent, 600e9);
  const off = screenerRow({ t: "AAA", uni: {}, scan: { price: 10000 }, kq: row, div: dividendProfile([], "2026-12-17"), ex: null });
  assert.equal(off.fund.roe, 0.12); assert.equal(off.fund.pb, 1.2); assert.equal(off.fund.growthStatus, undefined);
  const on = screenerRow({ t: "AAA", uni: {}, scan: { price: 10000 }, kq: row, div: dividendProfile([], "2026-12-17"), ex: null, fundFix: true });
  assert.equal(on.fund.roe, 0.2); assert.equal(on.fund.pb, 2);
  // Không có NCI: như cũ.
  const noNci = buildSummaryRow({ ticker: "BBB", tpl: "corp", quarters: corpQuarters(8, () => ({ revenue: 500e9, gross: 100e9, npat: 30e9, npatParent: 30e9, assets: 3000e9, equity: 1000e9 })), annual: [] }, { today: "2026-12-17" });
  assert.equal(noNci.roeParent, noNci.roe);
});

test("T-085 FEATURE_FUND_FIX: lãi -> lỗ gửi growthStatus TO_LOSS; F-Score gửi kèm mẫu số", () => {
  const row = buildSummaryRow({ ticker: "LOS", tpl: "corp", quarters: corpQuarters(8, (i) => ({ revenue: 500e9, gross: 50e9, npat: i >= 4 ? 50e9 : -10e9, npatParent: i >= 4 ? 50e9 : -10e9, eps: i >= 4 ? 500 : -100, assets: 3000e9, equity: 1000e9 })), annual: [] }, { today: "2026-12-17" });
  assert.deepEqual(row.ttmGrowth, { value: null, status: "TO_LOSS" });
  const off = screenerRow({ t: "LOS", uni: {}, scan: { price: 10000 }, kq: row, div: dividendProfile([], "2026-12-17"), ex: null });
  assert.equal(off.fund.growthTtm, null); assert.equal(off.fund.growthStatus, undefined);
  const on = screenerRow({ t: "LOS", uni: {}, scan: { price: 10000 }, kq: row, div: dividendProfile([], "2026-12-17"), ex: null, fundFix: true });
  assert.equal(on.fund.growthStatus, "TO_LOSS");
  // Mẫu số F: thiếu vốn góp -> 8 phép thử biết được.
  const f8 = buildSummaryRow({ ticker: "F8", tpl: "corp", quarters: corpQuarters(8, (i) => ({ revenue: 600e9 - i * 10e9, gross: 150e9 - i * 2e9, npat: 60e9 - i * 2e9, npatParent: 60e9 - i * 2e9, cfo: 90e9, assets: 3000e9, equity: 1500e9, ltDebt: 300e9 + i * 10e9, curAssets: 1200e9 + (8 - i) * 5e9, curLiab: 800e9 })), annual: [] }, { today: "2026-12-17" });
  assert.equal(f8.fOf, 8); assert.ok(f8.f != null);
  assert.equal(screenerRow({ t: "F8", uni: {}, scan: { price: 10000 }, kq: f8, div: null, ex: null }).fund.fOf, 8);
});
