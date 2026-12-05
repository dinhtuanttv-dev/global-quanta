// IA1 (05/12/2026): đường cong KL trong phiên (nghiên cứu, docs/intraday-alerts/01) + cờ "KL thực đã đủ".
import test from "node:test";
import assert from "node:assert/strict";
import { buildVolumeCurve, dayFractions, fractionAt, groupCurve } from "../src/market/strategies/intradayVolumeCurve.js";
import { intradayBreakout } from "../src/market/strategies/sepa/intraday.js";

// Phiên HOSE tổng hợp: ATO 9:15 = 10%, liên tục đều 9:16–11:29 + 13:00–14:29 = 60%, ATC 14:45 = 30%.
function day(date, total = 1_000_000) {
  const bars = [{ date: `${date}T09:15:00+07:00`, volume: 0.1 * total }];
  const mins = [];
  for (let t = 9 * 60 + 16; t < 11 * 60 + 30; t++) mins.push(t);
  for (let t = 13 * 60; t < 14 * 60 + 30; t++) mins.push(t);
  for (const t of mins) bars.push({ date: `${date}T${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}:00+07:00`, volume: (0.6 * total) / mins.length });
  bars.push({ date: `${date}T14:45:00+07:00`, volume: 0.3 * total });
  return bars;
}

test("tỉ phần lũy kế: ATO có ở mốc 15 phút, ATC chỉ ở cuối, F(cuối) = 1", () => {
  const f = dayFractions(day("2026-11-02"), "HOSE");
  assert.ok(Math.abs(f[3] - 0.1) < 0.01, `F(15) = ${f[3]}`);
  assert.ok(f[f.length - 2] < 0.71 && f[f.length - 2] > 0.69, "trước ATC ≈ 70%");
  assert.equal(f[f.length - 1], 1);
});

test("đường cong chỉ dùng phiên TRƯỚC ngày `before` (không nhìn trước); thiếu phiên -> null; nội suy + đơn điệu", () => {
  const bars = ["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09"].flatMap((d) => day(d));
  assert.equal(buildVolumeCurve(bars, "HOSE", { before: "2026-11-05" }), null, "chỉ 3 phiên < 5");
  const c = buildVolumeCurve(bars, "HOSE", { before: "2026-11-09" });
  assert.equal(c.days, 5);
  for (let i = 1; i < c.f.length; i++) assert.ok(c.f[i] >= c.f[i - 1]);
  assert.ok(Math.abs(fractionAt(c, 15) - 0.1) < 0.01);
  assert.ok(fractionAt(c, 17.5) > fractionAt(c, 15) && fractionAt(c, 17.5) < fractionAt(c, 20));
  assert.equal(groupCurve([c, c], "HOSE"), null, "cần ≥ 3 mã");
  assert.equal(groupCurve([c, c, c], "HOSE").tickers, 3);
});

test("cờ KL thực đã đủ: KL đã khớp ≥ 1,4× TB50 (không ngoại suy); thiếu KL -> false", () => {
  const base = { pivot: 100, vol50: 1_000_000, price: 101, minutesElapsed: 60 };
  assert.equal(intradayBreakout({ ...base, totalVolume: 1_400_000 }).volumeMet, true);
  assert.equal(intradayBreakout({ ...base, totalVolume: 1_399_999 }).volumeMet, false);
  assert.equal(intradayBreakout({ ...base, totalVolume: 0, volumeMissing: true }).volumeMet, false);
});
