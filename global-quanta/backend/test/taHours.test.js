process.env.MARKET_ALERTS_ENABLED = "false";

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { adjustHours, createTaHours, taHoursYears, toHours } from "../src/market/adjusted/taHours.js";
import { TtlCache, addDays } from "../src/market/util.js";
import { isSessionDate } from "../src/market/calendar.js";

const m = (date, open, high, low, close, volume = 100) => ({ date, open, high, low, close, volume });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "ta-hours-"));

test("toHours: nến phút -> 5 nến giờ của phiên, ATC vào giờ 14, phút trước 9:00 / nghỉ trưa không tạo giờ lạ", () => {
  const rows = toHours([
    m("2026-12-24T08:59:00+07:00", 10, 10, 10, 10), m("2026-12-24T09:15:00+07:00", 10, 12, 9, 11), m("2026-12-24T10:01:00+07:00", 11, 13, 11, 12),
    m("2026-12-24T11:29:00+07:00", 12, 12, 11, 11), m("2026-12-24T12:00:00+07:00", 11, 11, 8, 11), m("2026-12-24T13:00:00+07:00", 11, 14, 11, 14),
    m("2026-12-24T14:29:00+07:00", 14, 15, 14, 14), m("2026-12-24T14:45:00+07:00", 13, 13, 13, 13, 900), m("2026-12-24T15:00:00+07:00", 13, 16, 13, 16, 50),
    m("2026-12-24T10:30:00+07:00", 0, 0, 0, 0),
  ]);
  assert.deepEqual(rows.map((r) => r[0].slice(11)), ["09", "10", "11", "13", "14"]);
  assert.deepEqual(rows[0], ["2026-12-24T09", 10, 12, 9, 11, 200]);
  assert.deepEqual(rows[2], ["2026-12-24T11", 12, 12, 8, 11, 200]);
  assert.deepEqual(rows[4], ["2026-12-24T14", 14, 16, 13, 16, 1050]);
});

test("adjustHours: nhân hệ số sự kiện quyền; phiên nguồn đã điều chỉnh sẵn thì khớp theo nến ngày; số lệch lung tung thì không đoán", () => {
  const rows = [
    ["2026-01-05T09", 100, 110, 95, 105, 1], ["2026-01-05T14", 105, 108, 100, 100, 1], // giá gốc: nến ngày điều chỉnh = × 0,9
    ["2026-01-06T09", 90, 99, 85.5, 94.5, 1], ["2026-01-06T14", 94.5, 97.2, 90, 90, 1], // nguồn đã × 0,9 sẵn
    ["2026-01-07T09", 100, 110, 95, 100, 1], // nến ngày không nói cùng một hệ số
    ["2026-01-09T09", 100, 110, 95, 100, 1], // sau GDKHQ
  ];
  const daily = [{ date: "2026-01-05", high: 99, low: 85.5, close: 90 }, { date: "2026-01-06", high: 99, low: 85.5, close: 90 },
    { date: "2026-01-07", high: 104, low: 80, close: 93 }, { date: "2026-01-09", high: 110, low: 95, close: 100 }];
  const r = adjustHours(rows, daily, [{ date: "2026-01-08", factor: 0.9 }]);
  assert.equal(r.rows[1][4], 90);
  assert.equal(r.rows[3][4], 90, "không nhân đôi hệ số");
  assert.equal(r.rows[4][4], 90, "ba tỉ số không đồng ý -> theo sự kiện quyền");
  assert.equal(r.rows[5][4], 100);
  assert.equal(r.rebased, 1);
  assert.equal(adjustHours(rows, daily, [{ date: "2026-01-08", factor: 0.9 }], { isIndex: true }).rows[0][4], 105);
});

/** Nguồn giả: có dữ liệu từ `since`; mỗi phiên 2 nến phút. */
function fakeProvider(since, calls, { fail = () => false } = {}) {
  return {
    isConfigured: () => true,
    getIntradayRange: async (s, from, to) => {
      calls.push([from, to]);
      if (fail(from, to)) throw new Error("SSI hết thời gian chờ");
      const out = [];
      for (let d = from; d <= to; d = addDays(d, 1)) if (d >= since && isSessionDate(d)) out.push(m(`${d}T09:20:00+07:00`, 50, 51, 49, 50), m(`${d}T13:20:00+07:00`, 50, 52, 50, 51));
      return out;
    },
    getIntradayOhlcv: async (s, d) => [m(`${d}T09:20:00+07:00`, 60, 61, 59, 60)],
  };
}
const make = (provider, dir, now, over = {}) => createTaHours({
  service: { router: { providers: { ssiFcV2: provider } }, cache: new TtlCache({ now }) }, taSeries: { get: async () => ({ priceBasis: "ADJUSTED_CUMULATIVE", bars: [], corporateActions: [] }) },
  dir, now, years: 1, log: {}, pauseMs: 0, sleep: async () => {}, ...over,
});
const SAT = () => Date.parse("2026-12-26T03:00:00Z");

test("lần đầu trả 60 ngày gần nhất, phần cũ tải nền tới đủ số năm, mở lại đọc tệp chứ không gọi nguồn", async () => {
  const calls = [], dir = tmp(), th = make(fakeProvider("2020-01-01", calls), dir, SAT);
  const a = await th.get({ symbol: "fpt" });
  assert.deepEqual(calls[0], ["2026-10-27", "2026-12-25"]);
  assert.equal(a.backfill.done, false);
  assert.match(a.rows[0][0], /^2026-10-27T09:00:00\+07:00$/);
  await th.idle();
  const b = await th.get({ symbol: "FPT" });
  assert.equal(b.backfill.done, true);
  assert.ok(b.rows[0][0] <= "2025-12-30", b.rows[0][0]);
  assert.ok(b.sessions > 235, String(b.sessions));
  const dates = b.rows.map((r) => r[0]);
  assert.deepEqual(dates, [...new Set(dates)].sort(), "không trùng, đúng thứ tự");
  for (const [f, t] of calls.slice(1)) assert.ok((Date.parse(t) - Date.parse(f)) / 864e5 <= 29, "mỗi lượt nền không quá 30 ngày");
  const n = calls.length;
  assert.equal((await make(fakeProvider("2020-01-01", calls), dir, SAT).get({ symbol: "FPT" })).rows.length, b.rows.length);
  assert.equal(calls.length, n);
});

test("mã mới niêm yết: dừng sau hai cửa sổ trống, không gọi mãi", async () => {
  const calls = [], th = make(fakeProvider("2026-09-01", calls), tmp(), SAT, { years: 3 });
  await th.get({ symbol: "ABC" }); await th.idle();
  const r = await th.get({ symbol: "ABC" }); await th.idle();
  assert.equal(r.backfill.done, true);
  assert.ok(calls.length <= 5, String(calls.length));
});

test("nguồn lỗi khi tải nền: tạm dừng 30 phút, dữ liệu đã có vẫn trả; hôm sau chỉ tải đuôi và thay phiên cuối", async () => {
  let now = SAT(), bad = true;
  const calls = [], dir = tmp(), th = make(fakeProvider("2020-01-01", calls, { fail: (f) => bad && f < "2026-10-01" }), dir, () => now);
  await th.get({ symbol: "FPT" }); await th.idle();
  const r = await th.get({ symbol: "FPT" });
  assert.equal(r.backfill.paused, true);
  assert.ok(r.rows.length > 60);
  const n = calls.length;
  await th.idle();
  assert.equal(calls.length, n, "đang tạm dừng thì không gọi lại");
  bad = false; now += 31 * 60_000;
  await th.get({ symbol: "FPT" }); await th.idle();
  assert.equal((await th.get({ symbol: "FPT" })).backfill.done, true);
  now = Date.parse("2026-12-28T09:30:00Z"); // thứ Hai sau giờ đóng cửa
  const k = calls.length, c = await th.get({ symbol: "FPT" });
  assert.deepEqual(calls.slice(k), [["2026-12-25", "2026-12-28"]]);
  assert.match(c.rows.at(-1)[0], /^2026-12-28T13/);
  assert.equal(c.rows.filter((x) => x[0].startsWith("2026-12-25")).length, 2);
});

test("trong phiên: nối nến hôm nay từ lượt gọi riêng, không lưu vào tệp", async () => {
  const dir = tmp(), th = make(fakeProvider("2020-01-01", []), dir, () => Date.parse("2026-12-28T03:00:00Z"));
  const r = await th.get({ symbol: "FPT" });
  assert.equal(r.provenance.live, true);
  assert.deepEqual(r.rows.at(-1).slice(0, 5), ["2026-12-28T09:00:00+07:00", 60, 61, 59, 60]);
  await th.idle();
  assert.ok(fs.readdirSync(dir).includes("FPT.json.gz"));
  assert.equal((await make(fakeProvider("2020-01-01", []), dir, SAT).get({ symbol: "FPT" })).rows.some((x) => x[0].startsWith("2026-12-28")), false);
});

test("mã sai, chưa cấu hình SSI, số năm ngoài khoảng", async () => {
  await assert.rejects(() => make(fakeProvider("2020-01-01", []), tmp(), SAT).get({ symbol: "??" }), /không hợp lệ/);
  await assert.rejects(() => make({ isConfigured: () => false }, tmp(), SAT).get({ symbol: "FPT" }), (e) => e.statusCode === 503);
  assert.equal(taHoursYears({}), 2); assert.equal(taHoursYears({ TA_HOURS_YEARS: "3" }), 3); assert.equal(taHoursYears({ TA_HOURS_YEARS: "9" }), 2);
});
