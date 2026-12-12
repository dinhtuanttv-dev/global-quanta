import test from "node:test";
import assert from "node:assert/strict";
import { createSessionCatchUp } from "../src/market/sessionCatchUp.js";
import { createScheduler } from "../src/market/scheduler.js";

const store = (dates, scanAsOf) => ({ getMarketDailyDates: async () => dates, getKv: async () => (scanAsOf ? { value: { dataAsOf: scanAsOf } } : null) });

test("bù phiên: Siêu Quét chậm hơn dữ liệu ngày -> chạy lại chuỗi theo thứ tự; lỗi một job không chặn job sau", async () => {
  const calls = [];
  const jobs = { scanUniverse: async () => calls.push("scan"), scanStrategies: async () => { calls.push("strat"); throw new Error("x"); }, buildSectorRotation: async () => calls.push("rrg") };
  const run = createSessionCatchUp({ jobs, store: store(["2026-11-12", "2026-11-13"], "2026-11-12"), now: () => Date.parse("2026-11-14T05:00:00Z"), log: {} });
  const r = await run();
  assert.deepEqual(calls, ["scan", "strat", "rrg"]);
  assert.equal(r.session, "2026-11-13");
  assert.deepEqual(r.done.map((x) => x.ok), [true, false, true]);
});

test("bù phiên: vá nguồn ngày còn thiếu trước khi quét và giữ mốc cũ nếu nguồn vẫn chưa công bố", async () => {
  const day = "2026-11-24", earlier = "2026-11-23";
  const dates = [earlier], calls = [];
  let published = false;
  const jobs = { syncMarketDaily: async () => { calls.push("sync"); if (published) dates.push(day); }, scanUniverse: async () => calls.push("scan") };
  const run = createSessionCatchUp({ jobs, store: store(dates, earlier), now: () => Date.parse(`${day}T09:00:00Z`), log: {} });
  const missing = await run();
  assert.deepEqual(missing.dailyRepair, { expectedSession: day, available: false });
  assert.equal(missing.session, earlier);
  assert.deepEqual(calls, ["sync"]);
  published = true;
  const caughtUp = await run();
  assert.deepEqual(caughtUp.dailyRepair, { expectedSession: day, available: true });
  assert.equal(caughtUp.session, day);
  assert.deepEqual(calls, ["sync", "sync", "scan"]);
});

test("bù phiên: đã cập nhật -> không chạy; phiên hôm nay trước 15:40 -> để lịch thường chạy", async () => {
  let n = 0; const jobs = { scanUniverse: async () => n++ };
  assert.match((await createSessionCatchUp({ jobs, store: store(["2026-11-13"], "2026-11-13"), log: {} })()).skipped, /đã cập nhật/);
  const early = createSessionCatchUp({ jobs, store: store(["2026-11-16"], "2026-11-13"), now: () => Date.parse("2026-11-16T07:00:00Z"), log: {} }); // 14:00 VN
  assert.match((await early()).skipped, /Chưa tới giờ quét/);
  const late = createSessionCatchUp({ jobs, store: store(["2026-11-16"], "2026-11-13"), now: () => Date.parse("2026-11-16T09:00:00Z"), log: {} }); // 16:00 VN
  await late(); assert.equal(n, 1);
});

test("lập lịch: job treo quá thời hạn bị tính là lỗi và hàng đợi chạy tiếp job sau", async () => {
  const ran = [];
  const jobs = { hang: () => new Promise(() => {}), next: async () => { ran.push("next"); return 1; } };
  const s = createScheduler(jobs, { timeoutMs: 30, log: {} });
  const a = s.run("hang").catch((e) => e.message), b = s.run("next");
  assert.equal(s.status().length >= 0, true);
  assert.match(await a, /quá thời hạn/);
  assert.equal(await b, 1);
  assert.deepEqual(ran, ["next"]);
});

test("bù phiên: kết quả đúng phiên nhưng trạng thái VN-Index cũ hơn -> quét lại khi nến chỉ số đã hợp lệ", async () => {
  let n = 0; const jobs = { scanUniverse: async () => n++ };
  const st = { getMarketDailyDates: async () => ["2026-11-13"], getKv: async () => ({ value: { dataAsOf: "2026-11-13", indexState: { dataAsOf: "2026-11-12" } } }) };
  const notReady = createSessionCatchUp({ jobs, store: st, log: {}, indexReady: async () => false });
  assert.match((await notReady()).skipped, /đã cập nhật/); assert.equal(n, 0);
  const ready = createSessionCatchUp({ jobs, store: st, log: {}, indexReady: async (d) => d === "2026-11-13" });
  assert.equal((await ready()).rescanned, "indexState"); assert.equal(n, 1);
});

test("bù phiên: Siêu Quét đúng phiên nhưng bản Cổng 0 thiếu/cũ -> chỉ chạy scanCong0; đã đúng phiên -> không chạy", async () => {
  const calls = [];
  let cong0AsOf = null;
  const jobs = { scanUniverse: async () => calls.push("scan"), scanCong0: async () => { calls.push("cong0"); cong0AsOf = "2026-12-11"; } };
  const run = createSessionCatchUp({ jobs, store: store(["2026-12-11"], "2026-12-11"), now: () => Date.parse("2026-12-12T05:00:00Z"), log: {},
    followUps: [{ name: "scanCong0", asOf: async () => cong0AsOf }] });
  const first = await run();
  assert.match(first.skipped, /đã cập nhật/);
  assert.deepEqual(first.followUps, [{ name: "scanCong0", ok: true, before: null }]);
  cong0AsOf = "2026-12-10";
  const stale = await run();
  assert.equal(stale.followUps[0].before, "2026-12-10");
  const fresh = await run();
  assert.equal(fresh.followUps, undefined);
  assert.deepEqual(calls, ["cong0", "cong0"]);
});

test("bù phiên: scanCong0 lỗi -> ghi lỗi, không ném; asOf lỗi coi như thiếu", async () => {
  const jobs = { scanCong0: async () => { throw new Error("hết universe"); } };
  const run = createSessionCatchUp({ jobs, store: store(["2026-12-11"], "2026-12-11"), now: () => Date.parse("2026-12-12T05:00:00Z"), log: {},
    followUps: [{ name: "scanCong0", asOf: async () => { throw new Error("disk"); } }] });
  const r = await run();
  assert.equal(r.followUps[0].ok, false);
  assert.match(r.followUps[0].error, /hết universe/);
});
