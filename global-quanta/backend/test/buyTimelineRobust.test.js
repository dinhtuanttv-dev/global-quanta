// T-086 (tab Cơ bản PR-5): Timeline điểm mua chịu lỗi từng dòng — một ngày neo sai không làm hỏng cả Timeline.
import test from "node:test";
import assert from "node:assert/strict";
import { buildBuyTimeline, timelineBody } from "../src/market/cotuc/buyTimelineCore.js";

const cal = { isTradingDay: (d) => { const w = new Date(d * 864e5).getUTCDay(); return w !== 0 && w !== 6; } };
const w = { id: "w", label: "x", selected: true, entryFrom: -5, entryTo: -1, exitOffset: 3, nEvents: 10, winRate: 0.6, netExpectancy: 0.01, netExpectancyLcb: 0.001, fdrQValue: 0.05 };
const dec = (ticker, ex) => ({ ticker, exDate: { value: ex, status: "CONFIRMED" }, decisionLevel: "FAVORABLE", dividendProbability: 0.9, windows: [w] });

test("T-086: GDKHQ sai định dạng -> bỏ riêng dòng đó, ghi lý do; dòng hợp lệ vẫn có", () => {
  const skipped = [];
  const rows = buildBuyTimeline({ today: "2026-12-17", cal, decisions: [dec("GOOD", "2027-01-20"), dec("BAD", "20/01/2027")], seasonality: [], sectors: new Map(), skipped });
  assert.deepEqual(rows.map((r) => r.ticker), ["GOOD"]);
  assert.equal(skipped.length, 1); assert.equal(skipped[0].ticker, "BAD"); assert.match(skipped[0].reason, /20\/01\/2027/);
  // Không truyền mảng skipped: vẫn không ném lỗi.
  assert.doesNotThrow(() => buildBuyTimeline({ today: "2026-12-17", cal, decisions: [dec("BAD", "2027-02-30")], seasonality: [], sectors: new Map() }));
});

test("T-086: ngày công bố KQKD dự kiến thiếu -> bỏ và ghi lý do (không neo về 1970)", () => {
  const skipped = [];
  buildBuyTimeline({ today: "2026-12-17", cal, decisions: [], sectors: new Map(), skipped,
    seasonality: [{ ticker: "AAA", earnings: { quarterLabel: "Q4/2026", expectedAnnounce: { date: null, method: "EST" } }, stats: { 4: { selectedWindowId: "w", windows: [w] } } }] });
  assert.deepEqual(skipped.map((x) => [x.ticker, x.kind, x.reason]), [["AAA", "EARNINGS", "ngày neo không hợp lệ: thiếu"]]);
});

test("T-086: timelineBody gửi skipped chỉ khi có; dữ liệu sạch -> thân phản hồi như cũ", () => {
  const row = (t, ex) => ({ ticker: t, computedAt: "2026-12-16T08:00:00.000Z", snapshot: { exDate: { value: ex, status: "CONFIRMED" }, decision: { level: "FAVORABLE" }, signals: [], backtest: [w] } });
  const clean = timelineBody({ today: "2026-12-17", cal, decisionRows: [row("GOOD", "2027-01-20")], seasonRows: [], sectors: new Map(), universeSize: 1 });
  assert.equal("skipped" in clean, false); assert.equal(clean.rows.length, 1);
  const dirty = timelineBody({ today: "2026-12-17", cal, decisionRows: [row("GOOD", "2027-01-20"), row("BAD", "x")], seasonRows: [], sectors: new Map(), universeSize: 2 });
  assert.equal(dirty.rows.length, 1); assert.equal(dirty.skipped.length, 1);
});
