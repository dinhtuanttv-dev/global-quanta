// T-042 L1 (18/12/2026): phiên yên tĩnh — việc nặng chạy bù trong giờ khớp lệnh được hoãn tới nghỉ trưa / sau ATC.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { createScheduler } from "../src/market/scheduler.js";

const VN = (hhmm) => Date.parse(`2026-12-18T${hhmm}:00+07:00`); // thứ Sáu, ngày giao dịch
const settle = () => new Promise((r) => setTimeout(r, 5));
function make(t, extra = {}) {
  const calls = [];
  const job = (n) => async () => { calls.push(n); };
  const jobs = Object.fromEntries(["syncSecurities", "syncPriceLimits", "syncEod", "reconcile", "backfill", "warmEliteIntraday", "sessionCatchUp", "inSession"].map((n) => [n, job(n)]));
  const clock = { t };
  const sched = createScheduler(jobs, { now: () => clock.t, extraSchedule: [
    { name: "warmEliteIntraday", at: "08:40", tradingDayOnly: true },
    { name: "sessionCatchUp", at: "06:30", tradingDayOnly: false },
    { name: "inSession", at: "13:25", tradingDayOnly: true },
  ], ...extra });
  return { sched, calls, clock };
}
afterEach(() => { delete process.env.FEATURE_QUIET_SESSION; });

test("tắt (mặc định): khởi động lại 13:30 chạy bù mọi việc ngay như trước", async () => {
  const { sched, calls } = make(VN("13:30"));
  sched.start({ runOnStart: ["syncSecurities", "sessionCatchUp"] }); await settle(); sched.stop();
  for (const n of ["syncSecurities", "sessionCatchUp", "warmEliteIntraday", "backfill", "syncPriceLimits", "inSession"]) assert.ok(calls.includes(n), n);
});

test("bật: 13:30 chỉ chạy việc gấp + việc hẹn đúng giờ trong phiên; việc nặng hoãn và chạy khi qua ATC", async () => {
  process.env.FEATURE_QUIET_SESSION = "1";
  const { sched, calls, clock } = make(VN("13:30"));
  sched.start({ runOnStart: ["syncSecurities", "sessionCatchUp"] }); await settle();
  assert.deepEqual([...new Set(calls)].sort(), ["inSession", "sessionCatchUp", "syncPriceLimits"].sort());
  assert.deepEqual(sched.deferred().sort(), ["backfill", "syncSecurities", "warmEliteIntraday"].sort());
  clock.t = VN("14:20"); sched.tick(); await settle();
  assert.ok(!calls.includes("warmEliteIntraday")); // vẫn trong phiên
  clock.t = VN("14:46"); sched.tick(); await settle(); sched.stop();
  for (const n of ["syncSecurities", "warmEliteIntraday", "backfill"]) assert.equal(calls.filter((c) => c === n).length, 1, n);
  assert.deepEqual(sched.deferred(), []);
});

test("bật: nghỉ trưa 12:00 không phải giờ khớp lệnh -> chạy bù bình thường", async () => {
  process.env.FEATURE_QUIET_SESSION = "1";
  const { sched, calls } = make(VN("12:00"));
  sched.start({ runOnStart: ["syncSecurities"] }); await settle(); sched.stop();
  assert.ok(calls.includes("syncSecurities") && calls.includes("warmEliteIntraday"));
});

test("bật: lượt thử lại trong phiên được giữ, chạy khi hết phiên; chạy tay không bị hoãn", async () => {
  process.env.FEATURE_QUIET_SESSION = "1";
  let n = 0;
  const clock = { t: VN("08:41") };
  const sched = createScheduler({ syncSecurities: async () => {}, syncPriceLimits: async () => {}, syncEod: async () => {}, reconcile: async () => {}, backfill: async () => {},
    flaky: async () => { n++; if (n === 1) throw new Error("mạng"); } }, { now: () => clock.t, extraSchedule: [{ name: "flaky", at: "08:40", tradingDayOnly: true }], retryMs: 60 * 60_000, log: { warn() {}, info() {} } });
  sched.tick(); await settle();
  assert.equal(n, 1);
  clock.t = VN("10:00"); sched.tick(); await settle();
  assert.equal(n, 1); // tới giờ thử lại nhưng đang khớp lệnh -> giữ
  clock.t = VN("11:35"); sched.tick(); await settle();
  assert.equal(n, 2); // nghỉ trưa -> thử lại
  await sched.run("flaky"); assert.equal(n, 3);
});

test("T-043: việc xếp hàng lúc 12:59 sau một việc dài, tới lượt lúc 13:01 (đã vào phiên) -> hoãn, chạy bù sau ATC; deferred sạch sau khi chạy", async () => {
  process.env.FEATURE_QUIET_SESSION = "1";
  const clock = { t: VN("12:59") };
  const calls = [];
  let release;
  const sched = createScheduler({ syncSecurities: async () => {}, syncPriceLimits: async () => {}, syncEod: async () => {}, reconcile: async () => {}, backfill: async () => {},
    longJob: () => new Promise((r) => { release = r; }).then(() => calls.push("longJob")),
    heavy: async () => { calls.push("heavy"); } },
  { now: () => clock.t, extraSchedule: [{ name: "longJob", at: "12:00", tradingDayOnly: true }, { name: "heavy", at: "12:01", tradingDayOnly: true }], log: { warn() {}, info() {} } });
  sched.tick(); await settle(); // 12:59 nghỉ trưa: longJob chạy, heavy (trễ) xếp hàng sau nó
  clock.t = VN("13:01"); release(); await settle();
  assert.ok(calls.includes("longJob"));
  assert.ok(!calls.includes("heavy"), "heavy không chạy trong phiên");
  assert.ok(sched.deferred().includes("heavy"));
  clock.t = VN("14:46"); sched.tick(); await settle(); sched.stop();
  assert.equal(calls.filter((c) => c === "heavy").length, 1);
  assert.ok(!sched.deferred().includes("heavy"));
});
