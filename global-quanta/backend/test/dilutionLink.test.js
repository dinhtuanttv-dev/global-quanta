// T-302: bộ nối đợt phát hành với ngày cổ phiếu mới giao dịch, bản 2. Số liệu ca ABB, BID, TCB, SHB lấy từ kho sự kiện 28/12/2026.
import test from "node:test";
import assert from "node:assert/strict";
import { dilutionPhase, sessionClock } from "../src/market/elite/dilution.js";
import { DIL_V2, dilutionPhaseV2, issueList, lagsByKind, linkIssues, skipLoss } from "../src/market/elite/dilutionLink.js";

const clock = sessionClock((d) => ![0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay())), AS = "2026-12-28", market = { S: 31, R: 41 };
const iss = (t, cat, ex, ratio, disclosed, o = {}) => ({ id: `${t}${cat}${ex}`, t, cat, ex, date: ex, ratio, disclosed, title: "", ...o }), add = (t, date, disclosed, qty) => ({ id: `${t}L${date}`, t, cat: "ADD_LISTING", date, disclosed, title: `Số lượng ${qty.toLocaleString("en-US")} CP` });
const ABB = [
  iss("ABB", "RIGHTS", "2026-01-14", 30, "2025-12-31", { end: "2026-02-10", title: "Phát hành 310,511,028 cp cho CĐHH, giá 10000 đ/cp" }), add("ABB", "2026-06-19", "2026-06-01", 184472580), add("ABB", "2027-03-04", "2026-06-01", 177699343),
  iss("ABB", "STOCK", "2026-07-09", 15, "2026-06-26"), add("ABB", "2026-08-12", "2026-07-27", 209575263),
  iss("ABB", "BONUS", "2026-12-03", 12, "2026-11-27"), iss("ABB", "RIGHTS", "2026-12-03", 50, "2026-11-30", { end: "2027-01-15", title: "Phát hành 803,391,974 cp cho CĐHH, giá 10000 đ/cp" }),
];
const phase = (events, asOf = AS) => dilutionPhaseV2({ asOf, events, clock, market });

test("ABB: bản 1 nối vào lần niêm yết công bố trước đợt phát hành; bản 2 không, và trả đủ hai loại", () => {
  const v1 = dilutionPhase({ asOf: AS, events: ABB, clock, marketLag: 32 }); assert.deepEqual([v1.listing, v1.listingBasis, v1.parts], ["2027-03-04", "ANNOUNCED", undefined]);
  const p = phase(ABB); assert.equal(p.ex, "2026-12-03"); assert.notEqual(p.listing, "2027-03-04"); assert.deepEqual(p.parts.map((x) => [x.cat, x.ratio, x.basis === "ANNOUNCED", x.listed]), [["BONUS", 12, false, false], ["RIGHTS", 50, false, false]]);
  assert.ok(p.parts[1].listing > "2027-01-15", "quyền mua đếm từ hạn nộp tiền");
});
test("ABB: các đợt đã giao dịch nối đúng; mỗi lần niêm yết chỉ dùng một lần", () => {
  assert.deepEqual(linkIssues(ABB, AS).map((x) => [x.ev.ex, x.ev.cat, x.listing]), [["2026-01-14", "RIGHTS", "2026-06-19"], ["2026-07-09", "STOCK", "2026-08-12"], ["2026-12-03", "BONUS", null], ["2026-12-03", "RIGHTS", null]]);
  const l = lagsByKind(ABB, AS, clock); assert.equal(l.S.length, 1); assert.equal(l.R.length, 1); assert.ok(l.R[0] > 60, "bản 1 cắt ở 60 phiên nên mất đợt này");
});
test("công bố quá sớm trước ngày giao dịch (hàng hết hạn chế chuyển nhượng) thì không nhận", () => { const e = [iss("X", "STOCK", "2026-09-01", 20, "2026-08-20"), add("X", "2026-12-01", "2026-09-05", 1e7)]; assert.equal(linkIssues(e, AS)[0].listing, null); assert.equal(linkIssues([e[0], add("X", "2026-10-15", "2026-10-05", 1e7)], AS)[0].listing, "2026-10-15"); });
test("không nhìn trước: lần niêm yết công bố sau ngày tính thì chưa biết", () => { const e = [iss("TCB", "STOCK", "2026-10-29", 50, "2026-10-23"), add("TCB", "2026-12-25", "2026-12-14", 3543267842)]; assert.equal(linkIssues(e, "2026-12-13")[0].listing, null); const p = phase(e); assert.deepEqual([p.listing, p.listingBasis, p.listed], ["2026-12-25", "ANNOUNCED", true]); assert.equal(phase(e, "2027-01-05").phase, "NONE"); });
test("quyền mua đăng ký không hết vẫn nối; số lượng khớp thì cho chờ lâu", () => {
  const r = iss("S", "RIGHTS", "2026-02-02", 25, "2026-01-20", { end: "2026-02-27", title: "Phát hành 1,000,000 cp cho CĐHH, giá 10000 đ/cp" });
  assert.equal(linkIssues([r, add("S", "2026-09-10", "2026-09-01", 620000)], AS)[0].listing, "2026-09-10"); assert.equal(linkIssues([r, add("S", "2026-09-10", "2026-09-01", 90000)], AS)[0].listing, null, "lô nhỏ (ESOP) sau 120 ngày không nhận");
});
test("đợt cũ đã quá ngày ước tính không che đợt đang chờ, và tự hết sau 20 phiên", () => {
  const old = iss("A", "STOCK", "2026-10-26", 15, "2026-10-10"), cur = iss("A", "BONUS", "2026-12-21", 12, "2026-12-10"); assert.equal(phase([old, cur]).ex, "2026-12-21");
  const p = phase([old]); assert.deepEqual([p.phase, p.late, p.listed], ["POST_EX", true, false]); assert.equal(phase([old], "2027-02-01").phase, "NONE");
});
test("danh sách cho chart: từ 5%, giá trị mất khi không đăng ký, quá ngày ước tính", () => {
  const l = issueList({ events: [...ABB, iss("ABB", "STOCK", "2026-12-10", 4, "2026-12-01")], asOf: AS, clock, market, pcum: () => 16500 }); assert.deepEqual(l.map((x) => x.ratio), [30, 15, 12, 50]);
  assert.equal(l[0].skipLoss, skipLoss(16500, 30, 10000)); assert.equal(l[3].skipLoss, null, "cùng ngày có cổ phiếu thưởng thì không tách được giá"); assert.deepEqual([l[3].due, l[3].price], ["2027-01-15", 10000]);
  assert.equal(skipLoss(20000, 50, 10000), 0.1667); assert.equal(skipLoss(9000, 50, 10000), null); assert.equal(skipLoss(null, 50, 10000), null);
});
test("chưa tới GDKHQ và mã không có đợt nào", () => { const p = phase([iss("B", "STOCK", "2026-12-30", 14, "2026-12-15")]); assert.deepEqual([p.phase, p.sessionsTo, p.listingBasis], ["PRE_EX", 2, "ESTIMATED_MARKET"]); assert.deepEqual(phase([]), { phase: "NONE" }); assert.equal(DIL_V2.chartMin, 5); });

test("dịch vụ: tắt cờ thì phản hồi y như cũ; bật thì thêm danh sách đợt và sửa sổ đã nối nhầm", async () => {
  const { createDilution, PXL_KV } = await import("../src/market/elite/dilutionService.js"); const bonus = ABB[5];
  const run = async (v2) => {
    const kv = new Map([[PXL_KV, { entries: [{ id: bonus.id, t: "ABB", ex: bonus.ex, cat: "BONUS", ratio: 12, registeredAt: "2026-12-04", entry: "2026-12-04", listing: "2027-03-04", listingSeen: "2026-12-04", x: {} }] }]]);
    const s = createDilution({ v2, today: () => AS, log: { warn() {}, error() {}, info() {} }, store: { getKv: async (k) => (kv.has(k) ? { value: structuredClone(kv.get(k)) } : null), setKv: async (k, v) => { kv.set(k, structuredClone(v)); } }, corpEvents: { doc: () => ({ events: ABB }) }, panel: { panel: async () => ({ date: "2026-12-25", rows: [{ ticker: "ABB" }] }) },
      pricesOf: (t) => (t === "ABB" ? [["2026-01-13", 9, 1, 16.5], ["2026-01-14", 9, 1, 14]] : [["2026-01-13", 1500]]), isTradingDay: clock.isTrading });
    const d = await s.ticker("ABB"); await s.tick(); return { d, led: kv.get(PXL_KV).entries[0] };
  };
  const off = await run(false), on = await run(true); assert.equal("issues" in off.d, false); assert.equal(off.d.phase.listing, "2027-03-04"); assert.equal(off.led.listing, "2027-03-04");
  assert.equal(on.d.issues.length, 4); assert.equal(on.d.issues[0].skipLoss, skipLoss(16500, 30, 10000)); assert.equal(on.d.issuesAsOf, AS); assert.equal(on.led.listing, null); assert.equal(on.d.history.find((h) => h.ex === "2026-07-09").listing, "2026-08-12");
});
