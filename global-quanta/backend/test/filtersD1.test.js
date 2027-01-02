// T-346 (cờ filtersD1): sửa dữ liệu bộ lọc. Cờ tắt phải y như trước.
import test from "node:test";
import assert from "node:assert/strict";
import { mergeFundamentals } from "../src/market/fundamentals/warehouse.js";
import { detectCupHandleV2, scanCupHandleV2 } from "../src/market/strategies/cupHandleV2.js";
import { fundamentalFactors, prepareCs } from "../src/market/strategies/canSlimV2.js";
import { analyzePatterns, hasSessionLeftInWeek, isPartialWeek } from "../src/market/strategies/patternScan.js";
import { readFeatureFlags } from "../src/market/featureFlags.js";

const quarters = ["2024-03-31", "2024-06-30", "2024-09-30", "2024-12-31", "2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31"];
const vndRec = { tpl: "corp", quarters: quarters.map((fiscal) => ({ fiscal, created: null, v: { revenue: 100e9, npatParent: 10e9, gross: 30e9, equity: 220e9, nci: 20e9, inventory: 5e9 } })) };

test("ROE và nhãn quý: cờ tắt như cũ (không vốn chủ, ROE trống); cờ bật có ROE theo vốn chủ trừ lợi ích thiểu số", () => {
  const off = mergeFundamentals({ vndRec }), on = mergeFundamentals({ vndRec, filtersD1: true });
  assert.equal(off.fa.balance.quarters[0].totalEquity, undefined);
  assert.equal(off.fa.income.quarters[0].periodLabel, undefined);
  const a = fundamentalFactors(off.fa, "2026-06-01"), b = fundamentalFactors(on.fa, "2026-06-01");
  assert.equal(a.roe, null);
  assert.equal(a.latestQuarter, undefined);
  assert.equal(b.latestQuarter, "Q4/2025");
  assert.ok(Math.abs(b.roe - 40e9 / 200e9) < 1e-9, `roe ${b.roe}`);
  assert.equal(on.fa.balance.quarters.length, 8);
});

test("tuần chưa trọn theo lịch nghỉ: sau phiên cuối không còn ngày giao dịch thì tuần đã trọn", () => {
  assert.equal(hasSessionLeftInWeek("2026-12-31"), false); // thứ Năm, 01/01 nghỉ
  assert.equal(isPartialWeek("2026-12-31"), true);         // cách cũ vẫn gắn cờ
  assert.equal(hasSessionLeftInWeek("2026-12-23"), true);  // thứ Tư, còn thứ Năm, Sáu
  assert.equal(hasSessionLeftInWeek("2026-12-25"), false); // thứ Sáu
  assert.equal(hasSessionLeftInWeek(undefined), false);
  const bars = Array.from({ length: 80 }, (_, i) => {
    const date = new Date(Date.UTC(2026, 9, 13) + i * 86_400_000).toISOString().slice(0, 10);
    return { date, open: 10_000, high: 10_100, low: 9_900, close: 10_000, volume: 1000 };
  });
  assert.equal(bars.at(-1).date, "2026-12-31");
  assert.equal(analyzePatterns(bars, { filtersD1: false }).partialWeek, true);
  assert.equal(analyzePatterns(bars, { filtersD1: true }).partialWeek, false);
});

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const bar = (i, c, volume) => ({ date: day(i), open: c, high: c * 1.002, low: c * 0.998, close: c, volume });
/** Cùng dạng cupHandleV2.test.js: đà tăng, cốc chữ U 25%, tay cầm 10 phiên, rồi `tail`. */
function cupBars(tail) {
  const closes = [];
  for (let i = 0; i < 100; i++) closes.push(100_000 + (40_000 * i) / 99);
  for (let i = 1; i <= 120; i++) closes.push(140_000 - 35_000 * Math.sin(Math.PI * (i / 120)) - (i === 120 ? 1_000 : 0));
  for (let i = 1; i <= 10; i++) closes.push(139_000 - 8_000 * Math.sin((Math.PI * i) / 11));
  const n = closes.length;
  closes.push(...tail);
  return closes.map((c, i) => bar(i, c, i >= n ? 3_000_000 : i > n - 11 ? 600_000 : 1_000_000));
}

test("phá vỡ quá vùng mua: cờ tắt không ghi; cờ bật ghi EXTENDED khi quét, backtest không đổi", () => {
  for (const tail of [[150_000], [150_000, 151_000, 152_000]]) {
    const S = prepareCs(cupBars(tail));
    const off = scanCupHandleV2(S, S.n - 1);
    assert.ok(off === null || off.status === "FORMING", `cờ tắt: ${off?.status}`);
    const on = scanCupHandleV2(S, S.n - 1, { beyondZone: true });
    assert.equal(on?.status, "EXTENDED");
    assert.equal(on.cup.daysSinceBreakout, tail.length - 1);
    assert.equal(detectCupHandleV2(S, S.n - tail.length, { breakoutOnly: true }), null);
  }
});

test("phá vỡ trong vùng mua: cờ bật không đổi kết quả", () => {
  const S = prepareCs(cupBars([141_000]));
  assert.deepEqual(scanCupHandleV2(S, S.n - 1, { beyondZone: true }), scanCupHandleV2(S, S.n - 1));
  assert.equal(scanCupHandleV2(S, S.n - 1).status, "BREAKOUT");
});

test("công tắc mặc định tắt", () => {
  assert.equal(readFeatureFlags({}).filtersD1, false);
  assert.equal(readFeatureFlags({ FEATURE_FILTERS_D1: "1" }).filtersD1, true);
});
