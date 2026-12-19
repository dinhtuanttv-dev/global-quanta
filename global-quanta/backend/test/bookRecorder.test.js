// T-065 ĐĐ PR 6: sổ lệnh tóm tắt theo phút cho mã đang có tick.
import test from "node:test";
import assert from "node:assert/strict";
import { createBookAggregator, createBookRecorder, pruneBookMinutes, BOOK_TABLE } from "../src/market/stream/bookRecorder.js";
import { StreamHub } from "../src/market/stream/streamHub.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";

const q = (time, price, bid, ask, extra = {}) => ({ symbol: "HPG", time: `2026-12-18T${time}`, price, ceiling: 21_400, floor: 18_600, bid, ask, ...extra });
const lv = (...pairs) => pairs.map(([price, volume]) => ({ price, volume }));
const at = (time) => Date.parse(`2026-12-18T${time}+07:00`);

test("trung bình và cuối phút của dư mua / dư bán 3 bước giá, mất cân bằng", () => {
  const ag = createBookAggregator();
  const a = q("10:00:00", 20_000, lv([19_950, 100], [19_900, 100], [19_850, 100], [19_800, 999]), lv([20_000, 100], [20_050, 100], [20_100, 100]));
  const b = q("10:00:30", 20_000, lv([19_950, 500], [19_900, 100], [19_850, 100]), lv([20_000, 100], [20_050, 100], [20_100, 100]));
  ag.observe(null, a, at("10:00:00"));
  ag.observe(a, b, at("10:00:30"));
  const [row] = ag.drain();
  assert.equal(row.trading_date, "2026-12-18");
  assert.deepEqual(row.minutes.m, [600]);
  assert.deepEqual([row.minutes.b[0], row.minutes.a[0], row.minutes.bl[0], row.minutes.al[0]], [500, 300, 700, 300], "bước thứ 4 không tính");
  assert.equal(row.minutes.i[0], Math.round(((0 + 0.4) / 2) * 1000));
  assert.deepEqual([row.minutes.n[0], row.minutes.g[0]], [2, 30]);
  assert.equal(row.summary.gaps, 1, "khoảng hở > 20 giây được đếm");
  assert.deepEqual(ag.drain(), [], "không đổi thì không ghi lại");
});

test("dư bán giá tốt nhất bị ăn hết khi giá lên; dư mua bị ăn hết khi giá xuống", () => {
  const ag = createBookAggregator();
  const p0 = q("10:01:00", 20_000, lv([19_950, 100]), lv([20_000, 100]));
  const up = q("10:01:05", 20_000, lv([19_950, 100]), lv([20_050, 100])); // ask 20.000 bị ăn hết
  const dn = q("10:01:09", 19_950, lv([19_900, 100]), lv([20_050, 100])); // bid 19.950 bị ăn hết
  ag.observe(null, p0, at("10:01:00"));
  ag.observe(p0, up, at("10:01:05"));
  ag.observe(up, dn, at("10:01:09"));
  const [row] = ag.drain();
  assert.deepEqual([row.minutes.ae[0], row.minutes.be[0]], [1, 1]);
  assert.deepEqual([row.summary.askEaten, row.summary.bidEaten], [1, 1]);
});

test("ngày khoá trần: ghi dư mua ở giá trần", () => {
  const ag = createBookAggregator();
  ag.observe(null, q("14:20:00", 21_400, lv([21_400, 1_900_000], [21_350, 10]), lv()), at("14:20:00"));
  const [row] = ag.drain();
  assert.deepEqual(row.minutes.cb, [1_900_000]);
  assert.equal(row.minutes.fa, undefined);
});

test("sổ toàn 0 / chưa có sổ: không ghi; sang phiên mới giải phóng phiên cũ", () => {
  const ag = createBookAggregator();
  ag.observe(null, q("10:00:00", 20_000, [], []), at("10:00:00"));
  ag.observe(null, q("10:00:00", 20_000, lv([0, 0]), lv([0, 0])), at("10:00:00"));
  assert.equal(ag.size(), 0);
  assert.equal(ag.stats().skippedEmpty, 2);
  ag.observe(null, q("10:00:00", 20_000, lv([19_950, 1]), lv()), at("10:00:00"));
  ag.observe(null, { ...q("10:00:00", 20_000, lv([19_950, 1]), lv()), time: "2026-12-19T10:00:00" }, at("10:00:00") + 86_400_000);
  assert.equal(ag.size(), 1);
  assert.equal(ag.snapshot("HPG").trading_date, "2026-12-19");
  assert.equal(ag.stats().sessionsReset, 1);
});

test("giới hạn số mã gom cùng lúc", () => {
  const ag = createBookAggregator({ maxSymbols: 2 });
  for (const s of ["AAA", "BBB", "CCC"]) ag.observe(null, { ...q("10:00:00", 1, lv([1, 1]), lv()), symbol: s }, at("10:00:00"));
  assert.equal(ag.size(), 2);
  assert.equal(ag.stats().skippedCap, 1);
});

test("giả lập 50 mã cả phiên: mỗi dòng ≤ 12 KB, trạng thái giữ trong bộ nhớ ≤ 15 MB", () => {
  const ag = createBookAggregator({ maxSymbols: 50 });
  let seed = 7;
  const r = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const minutes = [...Array.from({ length: 150 }, (_, i) => 540 + i), ...Array.from({ length: 105 }, (_, i) => 780 + i)];
  const heap0 = process.memoryUsage().heapUsed;
  for (let k = 0; k < 50; k++) {
    const sym = `S${String(k).padStart(2, "0")}`;
    let prev = null;
    for (const m of minutes) for (let s = 0; s < 20; s++) {
      const p = 20_000 + Math.round(r() * 20) * 50;
      const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:${String(s * 3).padStart(2, "0")}`;
      const next = { symbol: sym, time: `2026-12-18T${time}`, price: p, ceiling: 21_400, floor: 18_600,
        bid: lv([p - 50, Math.round(r() * 500_000)], [p - 100, Math.round(r() * 500_000)], [p - 150, Math.round(r() * 500_000)]),
        ask: lv([p, Math.round(r() * 500_000)], [p + 50, Math.round(r() * 500_000)], [p + 100, Math.round(r() * 500_000)]) };
      ag.observe(prev, next, at(time));
      prev = next;
    }
  }
  const rows = ag.drain();
  assert.equal(rows.length, 50);
  const sizes = rows.map((x) => Buffer.byteLength(JSON.stringify(x.minutes)));
  assert.ok(Math.max(...sizes) <= 12 * 1024, `dòng lớn nhất ${Math.max(...sizes)} B`);
  assert.ok(sizes.reduce((a, b) => a + b, 0) <= 15 * 1024 * 1024);
  const heapMb = (process.memoryUsage().heapUsed - heap0) / 1_048_576;
  assert.ok(heapMb < 60, `heap tăng ${heapMb.toFixed(1)} MB (đo thô, gồm rác chưa dọn)`);
});

test("bộ ghi: ghi lỗi thì thử lại lần sau, không mất phút", async () => {
  const ag = createBookAggregator();
  const store = createMemoryStore();
  let fail = true;
  const flaky = { upsertRows: async (...args) => { if (fail) throw new Error("mạng"); return store.upsertRows(...args); } };
  const rec = createBookRecorder({ aggregator: ag, store: flaky });
  ag.observe(null, q("10:00:00", 20_000, lv([19_950, 100]), lv([20_000, 100])), at("10:00:00"));
  assert.equal(await rec.flush(), 0);
  assert.equal(rec.status().errors, 1);
  ag.observe(null, q("10:01:00", 20_000, lv([19_950, 100]), lv([20_000, 100])), at("10:01:00"));
  fail = false;
  assert.equal(await rec.flush(), 1);
  const [row] = await store.selectRows(BOOK_TABLE, {});
  assert.deepEqual(row.minutes.m, [600, 601]);
});

test("dọn dòng cũ hơn số ngày giữ", async () => {
  const store = createMemoryStore();
  await store.upsertRows(BOOK_TABLE, ["2026-10-01", "2026-10-19", "2026-10-20", "2026-12-18"].map((d) => ({ symbol: "HPG", trading_date: d, minutes: {} })), "symbol,trading_date");
  await pruneBookMinutes(store, { today: "2026-12-19", keepDays: 60 });
  assert.deepEqual((await store.selectRows(BOOK_TABLE, { order: "trading_date.asc" })).map((x) => x.trading_date), ["2026-10-20", "2026-12-18"]);
});

function hubSetup() {
  let t = Date.UTC(2026, 9, 1, 3, 0);
  const conns = [];
  const hub = new StreamHub({
    now: () => t, monitorIntervalMs: 60_000, upstreamEnabled: () => true,
    createConnection: (opts) => { const c = { channel: opts.channel, opts, start() {}, stop() { this.stopped = true; }, setChannel(ch) { this.channel = ch; } }; conns.push(c); return c; },
    fetchFallbackQuotes: async (symbols) => ({ quotes: symbols.map((symbol) => ({ symbol, price: 1000, bid: [], ask: [] })), source: "LEGACY", fallbackReason: "NETWORK" }),
  });
  hub.subscribe({ symbols: ["HPG"], send: () => {} });
  const shard = conns.find((c) => c.channel.startsWith("X:"));
  shard.opts.onStatus("connected");
  const x = (time, last, totalVol) => ({ DataType: "X", Content: { Symbol: "HPG", LastPrice: last, TotalVol: totalVol, BidPrice1: 19950, BidVol1: 1000, AskPrice1: 20000, AskVol1: 2000, RefPrice: 20000, TradingDate: "01/10/2026", Time: time } });
  return { hub, shard, x, advance: (ms) => { t += ms; } };
}

test("StreamHub: cờ tắt (không đặt bookObserver) thì không gom gì", () => {
  const s = hubSetup();
  assert.equal(s.hub.bookObserver, null);
  s.shard.opts.onMessage(s.x("10:00:00", 20000, 10_000));
  s.shard.opts.onMessage(s.x("10:00:05", 20000, 12_000));
  s.hub.shutdown();
});

test("StreamHub: cờ bật thì mỗi ảnh chụp sau ảnh đầu được gom vào phút", () => {
  const s = hubSetup();
  const ag = createBookAggregator();
  s.hub.bookObserver = ag.observe;
  s.shard.opts.onMessage(s.x("10:00:00", 20000, 10_000));
  s.advance(5_000);
  s.shard.opts.onMessage(s.x("10:00:05", 20000, 12_000));
  const row = ag.snapshot("HPG");
  assert.deepEqual([row.minutes.m, row.minutes.b, row.minutes.a], [[600], [1000], [2000]]);
  s.hub.shutdown();
});
