// PF-01: kho đã dựng lưu trên Volume — khởi động lại thì mở thẳng, không dựng lại từ đầu.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isSessionDate } from "../src/market/calendar.js";
import { createFinder } from "../src/market/patternFinder/service.js";
import { sample, templates } from "../src/market/patternFinder/engine.js";
import { exchangeClosures } from "../src/market/patternFinder/sessions.js";
import { finderDirFromEnv, readSnapshot, settledSnapshot, writeSnapshot } from "../src/market/patternFinder/snapshot.js";
import { loadAdjustedUniverse } from "../src/market/universeSeries.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
const days = [];
for (let i = 0; days.length < 400; i++) {
  const d = new Date(Date.UTC(2024, 0, 2 + i)).toISOString().slice(0, 10);
  if (isSessionDate(d) && !exchangeClosures.includes(d)) days.push(d);
}
const shape = sample(templates.vcp, 63);
function market(last) {
  const bar = (date, close) => ({ date, open: close, high: close * 1.01, low: close * 0.99, close, volume: 1000 });
  const names = Array.from({ length: 25 }, (_, i) => "AA" + String.fromCharCode(65 + i));
  return {
    universe: names.map((ticker) => ({ ticker, exchange: "HOSE" })),
    sectorOf: new Map(names.map((n) => [n, "Ngân hàng"])),
    benchBars: days.slice(0, last + 1).map((d, i) => bar(d, 1000 + i)),
    seriesOf: new Map(names.map((n, s) => [n, days.slice(0, last + 1).map((d, i) => {
      const phase = (((i - last + 62 + s * 9) % 100) + 100) % 100;
      return bar(d, 100 + 30 * (shape[phase] ?? 1 - (phase - 62) / 38));
    })])),
  };
}
const query = { preset: "vcp", window: 63, mode: "advanced", where: "now", min: 65, filters: [], logic: "all", proOptions: {} };
const evening = (i, hour = "18:00") => Date.parse(days[i] + "T" + hour + ":00+07:00");
const until = async (ok) => { for (let n = 0; n < 200 && !ok(); n++) await new Promise((r) => setTimeout(r, 50)); assert.ok(ok(), "quá hạn chờ"); };
/** Một "tiến trình Gateway" giả: cùng thư mục, bộ nhớ riêng. */
function gateway(dir, { last = 399, at = evening(last), slow = null } = {}) {
  const state = { loads: 0 };
  const store = createMemoryStore();
  const finder = createFinder({
    store, dir, recovery: null, day: () => days[last], now: () => at,
    load: async () => { state.loads++; await slow; return market(last); },
  });
  return { finder, state, store };
}
const temp = (t) => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), "pf-snap-")); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
async function seed(dir, options) {
  const first = gateway(dir, options);
  const result = await first.finder.scan(query);
  await until(() => first.finder.status().health.fileMb != null);
  first.finder.close();
  return result;
}

test("khởi động lại: mở kho trên đĩa, không dựng lại, kết quả y hệt", async (t) => {
  const dir = temp(t), before = await seed(dir);
  const next = gateway(dir);
  t.after(() => next.finder.close());
  const after = await next.finder.scan(query);
  assert.equal(next.state.loads, 0);
  assert.equal(next.finder.status().health.source, "disk");
  assert.ok(before.rows.length > 0);
  assert.deepEqual(after.rows, before.rows);
  assert.equal(after.asOf, days[399]);
  assert.deepEqual(fs.readdirSync(dir), ["market.bin"]);
});
test("có phiên mới: trả ngay phiên trước kèm đúng ngày, dựng phiên mới ở nền", async (t) => {
  const dir = temp(t);
  await seed(dir, { last: 398 });
  let release;
  const next = gateway(dir, { slow: new Promise((r) => (release = r)) });
  t.after(() => next.finder.close());
  const early = await next.finder.scan(query);
  assert.equal(early.asOf, days[398]);
  assert.equal(early.target, days[399]);
  assert.equal(next.state.loads, 1);
  release();
  await until(() => next.finder.status().asOf === days[399]);
  assert.equal((await next.finder.scan(query)).asOf, days[399]);
});
test("bản lưu sớm trong ngày, quá 24 giờ hoặc khác danh mục mã chỉ dùng tạm rồi dựng lại một lần", async (t) => {
  for (const [name, setup] of [
    ["lưu trước 16:30", { at: evening(399, "15:40") }],
    ["quá 24 giờ", { at: evening(399), later: 25 * 3_600_000 }],
    ["đổi danh mục", { at: evening(399), universe: true }],
  ]) {
    const dir = temp(t);
    await seed(dir, { at: setup.at });
    const next = gateway(dir, { at: setup.at + (setup.later ?? 60_000) });
    if (setup.universe) await next.store.setKv("scanner:universe", { tickers: [{ ticker: "ZZZ", exchange: "HNX" }] });
    assert.equal((await next.finder.scan(query)).asOf, days[399], name);
    await until(() => next.finder.status().health.source === "build");
    await next.finder.scan(query);
    assert.equal(next.state.loads, 1, name);
    next.finder.close();
  }
});
test("tệp hỏng hoặc khác định dạng: dựng lại như thường và ghi đè", async (t) => {
  const dir = temp(t);
  fs.writeFileSync(path.join(dir, "market.bin"), "hong");
  const g = gateway(dir);
  t.after(() => g.finder.close());
  assert.ok((await g.finder.scan(query)).rows.length > 0);
  assert.equal(g.state.loads, 1);
  await until(() => g.finder.status().health.fileMb != null);
  assert.equal(readSnapshot(dir).meta.day, days[399]);
});
test("ổ gần đầy: không ghi, không để tệp tạm, quét vẫn chạy", (t) => {
  const dir = temp(t);
  assert.throws(() => writeSnapshot(dir, { day: days[1] }, {}, { free: () => 40 }), /gần đầy/);
  assert.deepEqual(fs.readdirSync(dir), []);
});
test("việc cuối ngày dựng sẵn kho dù chưa ai theo dõi mẫu nào; không có thư mục thì không làm thêm", async (t) => {
  const dir = temp(t), g = gateway(dir), bare = gateway(null);
  t.after(() => { g.finder.close(); bare.finder.close(); });
  await g.finder.refresh();
  assert.equal(g.finder.status().asOf, days[399]);
  await g.finder.refresh({ final: true });
  assert.equal(g.state.loads, 1);
  await bare.finder.refresh();
  assert.equal(bare.state.loads, 0);
});
test("công tắc và điều kiện dùng lâu dài", () => {
  assert.equal(finderDirFromEnv({ RAILWAY_VOLUME_MOUNT_PATH: "/data/" }), "/data/pattern-finder");
  assert.equal(finderDirFromEnv({ RAILWAY_VOLUME_MOUNT_PATH: "/data", PATTERN_FINDER_SNAPSHOT: "off" }), null);
  assert.equal(finderDirFromEnv({}), null);
  const meta = { day: days[5], builtAt: evening(5, "16:35") };
  assert.equal(settledSnapshot(meta, evening(5, "20:00")), true);
  assert.equal(settledSnapshot({ ...meta, builtAt: evening(5, "16:20") }, evening(5, "20:00")), false);
});
test("nạp kho nhường sau từng mã, không dồn nhiều mã vào một nhịp", async () => {
  const store = createMemoryStore(), n = 60;
  const tickers = Array.from({ length: n }, (_, i) => ({ ticker: "B" + String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)), exchange: "HOSE" }));
  await store.setKv("scanner:universe", { tickers });
  store.getMarketDailyDates = async () => [days[300]];
  store.getMarketDailyRange = async () => [];
  let burst = 0, worst = 0, running = true;
  store.getBars = async (s) => { if (s !== "VNINDEX") worst = Math.max(worst, ++burst); return []; };
  const tick = () => { burst = 0; if (running) setImmediate(tick); };
  setImmediate(tick);
  await loadAdjustedUniverse({ store, corporateActions: { get: async () => ({ events: [] }) }, asOf: days[300], yieldEvery: 1 });
  running = false;
  assert.ok(worst > 0 && worst <= 2, "dồn " + worst + " mã");
});
