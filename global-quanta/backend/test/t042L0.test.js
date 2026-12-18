// T-042 L0 (18/12/2026): sửa lỗi chắc chắn trên đường giá + đo độ trễ event loop.
import test from "node:test";
import assert from "node:assert/strict";

import { StreamHub } from "../src/market/stream/streamHub.js";
import * as signalr from "../src/market/stream/signalrConnection.js";
import { trackJob, resetLoopLagForTest, _internals } from "../src/market/loopLag.js";

const frame = (...contents) => JSON.stringify({ C: "x", M: contents.map((c) => ({ H: "FcMarketDataV2Hub", M: "Broadcast", A: [JSON.stringify(c)] })) });

test("L0 · bộ đọc SignalR trả MỌI broadcast trong một khung, theo thứ tự (trước chỉ lấy cái đầu)", () => {
  assert.equal(typeof signalr.parseSignalrFrames, "function");
  const raw = frame(
    { DataType: "X", Content: JSON.stringify({ Symbol: "FPT", LastPrice: 1 }) },
    { DataType: "X", Content: JSON.stringify({ Symbol: "HPG", LastPrice: 2 }) },
    { DataType: "X", Content: JSON.stringify({ Symbol: "VCB", LastPrice: 3 }) },
  );
  const out = signalr.parseSignalrFrames(raw);
  assert.deepEqual(out.map((c) => c.Content.Symbol), ["FPT", "HPG", "VCB"]);
  assert.equal(signalr.parseSignalrFrame(raw).Content.Symbol, "FPT"); // hàm cũ giữ nghĩa "cái đầu"
});

test("L0 · một invocation hỏng không làm mất các invocation hợp lệ; khung rỗng / keep-alive -> []", () => {
  const raw = JSON.stringify({ M: [
    { H: "FcMarketDataV2Hub", M: "Broadcast", A: ["{hỏng"] },
    { H: "FcMarketDataV2Hub", M: "Broadcast", A: [JSON.stringify({ DataType: "X", Content: JSON.stringify({ Symbol: "SSI" }) })] },
    { H: "KhacHub", M: "Broadcast", A: ["{}"] },
  ] });
  assert.deepEqual(signalr.parseSignalrFrames(raw).map((c) => c.Content.Symbol), ["SSI"]);
  assert.deepEqual(signalr.parseSignalrFrames("{}"), []);
  assert.deepEqual(signalr.parseSignalrFrames("không phải json"), []);
  assert.equal(signalr.parseSignalrFrame("{}"), undefined);
});

test("L0 · đóng phiên SSE thì hub không còn giữ phiên đó (lastStatusKey) — 500 lần đăng ký/huỷ không rò", () => {
  const hub = new StreamHub({
    now: () => Date.UTC(2026, 9, 1, 3, 0), monitorIntervalMs: 60_000, upstreamEnabled: () => true,
    createConnection: (opts) => ({ channel: opts.channel, opts, start() {}, stop() {}, setChannel(c) { this.channel = c; } }),
    fetchFallbackQuotes: async (symbols) => ({ quotes: symbols.map((symbol) => ({ symbol, price: 1000, bid: [], ask: [] })), source: "LEGACY" }),
  });
  for (let i = 0; i < 500; i++) {
    const off = hub.subscribe({ symbols: ["FPT", `M${i % 40}`], send: () => {} });
    off();
  }
  assert.equal(hub.subscribers.size, 0);
  assert.equal(hub.lastStatusKey.size, 0);
  hub.shutdown();
});

test("L0 · trackJob ghi tên + thời lượng việc nền, kể cả việc Promise và việc ném lỗi", async () => {
  resetLoopLagForTest();
  assert.equal(trackJob("sync", () => 7), 7);
  await trackJob("async", () => new Promise((r) => setTimeout(r, 20)));
  assert.throws(() => trackJob("boom", () => { throw new Error("x"); }));
  assert.deepEqual(_internals.jobs.map((j) => j.name), ["sync", "async", "boom"]);
  assert.ok(_internals.jobs[1].ms >= 15);
  assert.equal(_internals.active.size, 0);
});
