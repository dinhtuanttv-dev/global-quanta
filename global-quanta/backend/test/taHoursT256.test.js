process.env.MARKET_ALERTS_ENABLED = "false";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { adjustHours, createTaHours } from "../src/market/adjusted/taHours.js";
import { TtlCache, addDays } from "../src/market/util.js";
import { isSessionDate } from "../src/market/calendar.js";

const m = (date, close) => ({ date, open: close, high: close + 1, low: close - 1, close, volume: 100 });
const SAT = Date.parse("2026-12-26T03:00:00Z");
function make(range, now, daily = []) {
  const calls = [];
  const th = createTaHours({
    service: { router: { providers: { ssiFcV2: { isConfigured: () => true, getIntradayOhlcv: async () => [], getIntradayRange: async (s, from, to) => {
      calls.push([from, to]);
      const out = [];
      for (let d = from; d <= to; d = addDays(d, 1)) if (isSessionDate(d)) out.push(...range(d, calls.length));
      return out;
    } } } }, cache: new TtlCache({ now }) },
    taSeries: { get: async () => ({ priceBasis: "ADJUSTED_CUMULATIVE", bars: daily, corporateActions: [] }) },
    dir: fs.mkdtempSync(path.join(os.tmpdir(), "ta-hours-t256-")), now, years: 1, log: {}, pauseMs: 0, sleep: async () => {},
  });
  return { th, calls };
}
const full = (d) => [m(`${d}T09:20:00+07:00`, 50), m(`${d}T13:20:00+07:00`, 50)];

test("T-256: đóng cửa đã khớp nến ngày (cao / thấp lệch) -> không nhân hệ số quyền lần hai", () => {
  const rows = [["2026-01-05T09", 100, 110, 95, 105, 1], ["2026-01-05T14", 105, 108, 100, 100, 1]];
  const r = adjustHours(rows, [{ date: "2026-01-05", high: 115, low: 95, close: 100 }], [{ date: "2026-01-08", factor: 0.9 }]);
  assert.deepEqual(r.rows.map((x) => x[4]), [105, 100]);
});

test("T-256: lỗ giữa lịch sử đã lưu (có nến ngày, thiếu nến giờ) được tải bù", async () => {
  const hole = "2026-12-10", daily = [];
  for (let d = "2026-10-27"; d <= "2026-12-25"; d = addDays(d, 1)) if (isSessionDate(d)) daily.push({ date: d, high: 51, low: 49, close: 50, volume: 100 });
  assert.ok(daily.some((b) => b.date === hole));
  const { th } = make((d, call) => (d === hole && call === 1 ? [] : full(d)), () => SAT, daily);
  const has = (r) => r.rows.some((x) => x[0].startsWith(hole));
  assert.equal(has(await th.get({ symbol: "FPT" })), false);
  await th.idle();
  const r = await th.get({ symbol: "FPT" });
  await th.idle();
  assert.equal(has(r), true);
});

test("T-256: phiên cuối mới có buổi sáng -> sau 30 phút tải lại, trước đó thì không", async () => {
  let now = SAT, afternoon = false;
  const { th, calls } = make((d) => (d === "2026-12-25" && !afternoon ? full(d).slice(0, 1) : full(d)), () => now);
  const pm = (r) => r.rows.some((x) => x[0].startsWith("2026-12-25T13"));
  assert.equal(pm(await th.get({ symbol: "FPT" })), false);
  await th.idle();
  afternoon = true;
  const n = calls.length;
  now += 10 * 60_000;
  await th.get({ symbol: "FPT" });
  assert.equal(calls.length, n);
  now += 21 * 60_000;
  assert.equal(pm(await th.get({ symbol: "FPT" })), true);
});
