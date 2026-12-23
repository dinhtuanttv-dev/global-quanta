import test from "node:test";
import assert from "node:assert/strict";
import { createDiskWatch, diskLevel } from "../src/market/diskSpace.js";

const fsStat = (usedPct, totalMb = 500) => async () => ({ bsize: 4096, blocks: (totalMb * 1048576) / 4096, bavail: (totalMb * 1048576 * (100 - usedPct) / 100) / 4096 });

test("mức: dưới 85% ok, từ 85% warn, từ 95% crit", () => {
  assert.equal(diskLevel(10), "ok");
  assert.equal(diskLevel(84.9), "ok");
  assert.equal(diskLevel(85), "warn");
  assert.equal(diskLevel(94.9), "warn");
  assert.equal(diskLevel(95), "crit");
  assert.equal(diskLevel(99.8), "crit");
});

test("đo: tính MB, % dùng từ bavail; không có ổ -> null", async () => {
  const w = createDiskWatch({ dir: "/data", statfsImpl: fsStat(82, 434), log: () => {} });
  assert.equal(w.snapshot(), null);
  const s = await w.refresh();
  assert.equal(s.totalMb, 434);
  assert.equal(s.usedPct, 82);
  assert.equal(s.freeMb, 78);
  assert.equal(s.level, "ok");
  assert.deepEqual(w.snapshot(), s);
  assert.equal(await createDiskWatch({ dir: null }).refresh(), null);
});

test("ổ đầy như sự cố 23/12 (0 MB trống): crit + log NGUY CẤP đúng một lần dù đo nhiều lần", async () => {
  const logs = []; let t = 0;
  const w = createDiskWatch({ dir: "/data", statfsImpl: fsStat(100, 434), log: (m) => logs.push(m), now: () => t });
  for (let i = 0; i < 5; i++) { t += 60_000; await w.refresh(); }
  assert.equal(w.snapshot().level, "crit");
  assert.equal(w.snapshot().freeMb, 0);
  assert.equal(logs.length, 1);
  assert.match(logs[0], /NGUY CẤP/);
});

test("đổi mức mới log lại; lặp lại nhắc sau repeatMs khi chưa hồi; hồi phục có log", async () => {
  const logs = []; let t = 0; let pct = 50;
  const w = createDiskWatch({ dir: "/data", statfsImpl: async () => fsStat(pct)(), log: (m) => logs.push(m), now: () => t, repeatMs: 1000 });
  await w.refresh(); assert.equal(logs.length, 0);          // ok từ đầu: không log
  pct = 88; t += 10; await w.refresh(); assert.equal(logs.length, 1);   // ok -> warn
  t += 10; await w.refresh(); assert.equal(logs.length, 1);              // chưa hết repeatMs
  t += 2000; await w.refresh(); assert.equal(logs.length, 2);            // nhắc lại
  pct = 97; t += 10; await w.refresh(); assert.equal(logs.length, 3);    // warn -> crit
  pct = 40; t += 10; await w.refresh(); assert.equal(logs.length, 4);    // hồi phục
  assert.match(logs[3], /bình thường/);
});

test("statfs lỗi: snapshot mang trường error, không ném", async () => {
  const w = createDiskWatch({ dir: "/data", statfsImpl: async () => { throw Object.assign(new Error("x"), { code: "ENOENT" }); }, log: () => {} });
  const s = await w.refresh();
  assert.equal(s.error, "ENOENT");
  assert.equal(s.level, undefined);
});
