// T-276 (FEATURE_DIV_YIELD_V3): cổ tức DS-v3 — số thật của các mã sai trong bản rà soát T-275.
import test from "node:test";
import assert from "node:assert/strict";
import { buildScreener, createDividendScreener, dedupeCashV3, dividendProfile, dividendProfileV3, DS_VERSION, DS_VERSION_V3, screenerRow, shareAdjusterV3 } from "../src/market/events/dividendScreener.js";
import { DQ_VERSION, dividendQuality } from "../src/market/events/dividendQuality.js";
import { dividendBlock } from "../src/market/elite/profileFa.js";

const C = (ex, cash, year, period = null) => ({ cat: "CASH", ex, cash, year, period });
const S = (ex, ratio, cat = "STOCK") => ({ cat, ex, ratio });
const T = "2026-12-27";

test("quy về số CP hiện tại: thưởng SAU đợt tiền (VHM 6.000 đ trước 100:100)", () => {
  const p = dividendProfileV3([C("2026-06-29", 6000, 2025), S("2026-08-20", 100)], T);
  assert.equal(p.ttmCash, 3000); assert.equal(p.ttmCashRaw, 6000); assert.equal(p.lastCash, 6000, "số tiền của đợt giữ nguyên như công bố");
  assert.equal(dividendProfile([C("2026-06-29", 6000, 2025), S("2026-08-20", 100)], T).ttmCash, 6000, "tắt cờ: như main");
});
test("thưởng CÙNG ngày cũng chia; nhiều tỷ lệ cùng ngày cộng lại (1,30 không phải 1,32); thưởng trước đợt tiền thì không", () => {
  const adj = shareAdjusterV3([S("2026-06-10", 20), S("2026-06-10", 10, "BONUS")], T);
  assert.equal(adj("2026-06-10"), 1 / 1.3); assert.equal(adj("2026-06-11"), 1); assert.equal(adj("2026-01-01"), 1 / 1.3);
  const two = shareAdjusterV3([S("2026-03-01", 100), S("2026-06-10", 50), S("2026-06-10", 50)], T);
  assert.equal(two("2026-01-01"), 1 / 3, "bản ghi thưởng trùng chỉ tính một lần");
  assert.equal(shareAdjusterV3([S("2027-01-15", 100)], T)("2026-06-10"), 1, "thưởng chưa tới GDKHQ chưa tính");
});
test("khử trùng: VCG, QNS, PAC là một đợt; HCM, ANV là hai đợt thật; thiếu niên độ thì giữ cả hai và gắn nghi vấn", () => {
  const n = (a) => dedupeCashV3(a);
  assert.equal(n([C("2025-05-27", 800, 2024), C("2025-05-27", 800, 2024)]).cash.length, 1);
  for (const pair of [[3, null], [null, 3]]) { const r = n(pair.map((p) => C("2024-04-16", 2000, 2023, p))); assert.equal(r.cash.length, 1); assert.equal(r.cash[0].period, 3); }
  assert.equal(n([C("2023-01-17", 250, 2021), C("2023-01-17", 250, 2022)]).cash.length, 2);
  assert.equal(n([C("2026-10-29", 500, 2025, 1), C("2026-10-29", 500, 2025, 2)]).cash.length, 2, "hai kỳ khác nhau là hai đợt");
  const u = n([C("2026-10-29", 500, null), C("2026-10-29", 500, 2025)]); assert.equal(u.cash.length, 2); assert.equal(u.suspect, 1);
  assert.equal(n([C("2026-10-29", 500, 2025, 1), C("2026-10-29", 500, 2025, 2)]).suspect, 0);
});
test("niên độ N−1 chỉ nhận từ 01/10; sang năm mới không coi tạm ứng là cả năm", () => {
  const fpt = [C("2024-12-02", 1000, 2024), C("2025-06-12", 1000, 2024), C("2025-12-01", 1000, 2025), C("2026-06-10", 1000, 2025), C("2026-12-01", 1000, 2026)];
  assert.deepEqual([dividendProfile(fpt, "2027-01-04").lastFy, dividendProfile(fpt, "2027-01-04").lastFyCash], [2026, 1000], "lỗi của main ngày 04/01/2027");
  const p = dividendProfileV3(fpt, "2027-01-04");
  assert.deepEqual([p.lastFy, p.lastFyCash, p.streak, p.cuts5], [2025, 2000, 2, 0]); assert.deepEqual(p.fyPartial, [[2026, 1000]]);
  assert.equal(dividendProfileV3(fpt, "2027-09-30").lastFy, 2025); assert.equal(dividendProfileV3(fpt, "2027-10-01").lastFy, 2026);
  assert.deepEqual(dividendProfileV3(fpt, "2027-10-01").fyPartial, []);
});
test("chưa có niên độ trọn -> null, không phải 0; 12 tháng vẫn đúng", () => {
  const p = dividendProfileV3([C("2026-12-01", 1500, 2026)], T);
  assert.deepEqual([p.lastFy, p.lastFyCash, p.streak, p.cagr3], [null, null, 0, null]); assert.equal(p.ttmCash, 1500); assert.deepEqual(p.fyPartial, [[2026, 1500]]);
  const row = screenerRow({ t: "NEW", uni: {}, scan: { price: 30000 }, kq: null, div: p, ex: null, dqBase: { series: [] }, yieldV3: true });
  assert.equal(row.yieldGross, 0.05); assert.equal(row.dq.yield.fy, null); assert.equal(row.dq.yield.median3, null); assert.equal(row.dq.yield.catchUp, false);
});
test("cờ bẫy dùng lợi suất 12 tháng đã quy đổi, cùng cơ sở với cột đang hiện", () => {
  const base = { series: [], price: 50000, mcap: 1e12, kq: null, risk: { ret1y: -0.4 }, financial: false };
  assert.equal(dividendQuality({ ...base, ttmCash: 3000, fy: { lastFy: 2025, lastFyCash: 6000, history: [[2025, 6000]] }, yieldV3: true }).trap, null, "6% dưới ngưỡng 8%");
  assert.deepEqual(dividendQuality({ ...base, ttmCash: 5000, fy: { lastFy: 2025, lastFyCash: 1000, history: [[2025, 1000]] }, yieldV3: true }).trap, ["giá giảm 40% trong 1 năm"]);
});
test("tắt cờ: đầu ra y như main; bật cờ thay hẳn FEATURE_DIV_NORMALIZE; chuyển qua dịch vụ", async () => {
  const ev = [C("2025-12-29", 2000, 2025), C("2026-06-29", 6000, 2025), S("2026-08-20", 100)].map((e) => ({ ...e, t: "VHM" }));
  const args = { universe: [{ ticker: "VHM" }], scanItems: [{ ticker: "VHM", price: 50000 }], kqRows: [], eventsByTicker: new Map([["VHM", ev]]), dqByTicker: { VHM: { series: [] } }, today: T };
  const off = buildScreener(args); assert.equal(off.version, DS_VERSION); assert.equal(off.rows[0].dq.version, DQ_VERSION);
  assert.deepEqual(Object.keys(off.rows[0].div).filter((k) => /Raw|Basis|Partial|Suspect|annual/.test(k)), []); assert.deepEqual(Object.keys(off.rows[0].dq.yield), ["fy", "fyYear", "median3", "ttm", "catchUp", "company"]);
  const on = buildScreener({ ...args, yieldV3: true, normalize: true }); assert.equal(on.version, DS_VERSION_V3);
  assert.equal(on.rows[0].yieldGross, 0.08); assert.equal("annualCash" in on.rows[0].div, false); assert.equal(on.rows[0].div.yieldBasis, "TTM_ADJ");
  const svc = createDividendScreener({ getKv: async (k) => (k === "scanner:universe" ? { tickers: args.universe } : { items: args.scanItems }), getKqSummary: async () => null, getEvents: () => ({ events: ev }), getEx: () => null, now: () => Date.parse("2026-12-27T03:00:00Z"), yieldV3: true });
  const doc = await svc.get(); assert.equal(doc.rows[0].yieldGross, 0.08);
  assert.equal(dividendBlock(doc.rows[0]).ttmCashRaw, 8000); assert.equal("ttmCashRaw" in dividendBlock(off.rows[0]), false);
});
