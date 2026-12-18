// T-042 L2: StreamHub chế độ phiên (FEATURE_STREAM_SESSION) — đổi mã không mở lại luồng, giữ mã 60 s, gom khớp lại shard,
// poll snapshot không bị bỏ lượt, watchdog shard im lặng. Tắt cờ: y như main (khớp lại ngay, dừng shard rỗng ngay).
import test from "node:test";
import assert from "node:assert/strict";
import { StreamHub } from "../src/market/stream/streamHub.js";

const IN_SESSION = Date.UTC(2026, 9, 1, 3, 0); // 10:00 thứ Năm giờ VN
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function setup({ sessionMode = true, slowPoll = 0 } = {}) {
  let t = IN_SESSION;
  const connections = [], polls = [];
  const hub = new StreamHub({
    now: () => t, monitorIntervalMs: 60_000, upstreamEnabled: () => true, sessionMode,
    createConnection: (opts) => {
      const conn = { channel: opts.channel, started: 0, stopped: false, opts,
        start() { this.started++; this.stopped = false; }, stop() { this.stopped = true; }, setChannel(c) { this.channel = c; } };
      connections.push(conn);
      return conn;
    },
    fetchFallbackQuotes: async (symbols) => {
      polls.push(symbols);
      if (slowPoll) await wait(slowPoll);
      return { quotes: symbols.map((symbol) => ({ symbol, price: 1000, bid: [], ask: [] })), source: "LEGACY", fallbackReason: "NETWORK" };
    },
  });
  const events = [];
  const subscribe = (symbols, extra = {}) => hub.subscribe({ symbols, send: (event, data) => events.push({ event, data }), ...extra });
  const xShards = () => connections.filter((c) => !c.stopped && c.channel.startsWith("X:"));
  const tracked = () => new Set(xShards().flatMap((c) => c.channel.slice(2).split("-")));
  return { hub, connections, polls, events, subscribe, xShards, tracked, advance: (ms) => { t += ms; } };
}

test("cờ tắt: không có update; bỏ mã -> shard dừng ngay (y như main)", () => {
  const s = setup({ sessionMode: false });
  const stop = s.subscribe(["FPT", "HPG"]);
  assert.equal(s.xShards().length, 1);
  assert.throws(() => s.hub.subscribe({ symbols: [], send() {}, allowEmpty: true }), /Cần ít nhất 1 mã/);
  stop();
  assert.equal(s.xShards().length, 0);
  s.hub.shutdown();
});

test("phiên: update thêm/bớt mã không mở lại luồng, mã mới nhận ngay quote đang có, khớp lại shard được gom", async () => {
  const s = setup();
  const other = s.subscribe(["VCB"]);
  await wait(300);
  s.connections.find((c) => c.channel.startsWith("X:")).opts.onMessage({ DataType: "X", Content: { Symbol: "VCB", LastPrice: 90000, RefPrice: 90000, TradingDate: "01/10/2026", Time: "10:00:00" } });
  const stop = s.subscribe(["FPT"]);
  s.events.length = 0;
  const shardCount = s.connections.length;
  const r = stop.update({ add: ["VCB", "HPG"], remove: ["FPT"] });
  assert.deepEqual({ ok: r.ok, added: r.added, removed: r.removed }, { ok: true, added: 2, removed: 1 });
  assert.ok(s.events.some((e) => e.event === "quote" && e.data.symbol === "VCB"), "mã thêm nhận ngay quote đang có");
  stop.update({ add: ["SSI"] }); stop.update({ add: ["MWG"] });
  await wait(300);
  assert.equal(s.connections.length, shardCount, "không tạo kết nối SSI mới cho mỗi lần đổi");
  for (const x of ["VCB", "HPG", "SSI", "MWG", "FPT"]) assert.ok(s.tracked().has(x), `${x} còn trên upstream (FPT đang giữ)`);
  assert.throws(() => stop.update({ add: ["bad code!"] }), /không hợp lệ/);
  stop(); other();
  s.hub.shutdown();
});

test("phiên: mã bỏ giữ upstream 60 s rồi mới bỏ; quay lại trong 60 s thì không đổi kênh", async () => {
  const s = setup();
  const a = s.subscribe(["FPT", "HPG"]);
  await wait(300);
  const conn = s.xShards()[0];
  a(); // đóng luồng (VD cuộn bảng kiểu cũ)
  await wait(300);
  assert.equal(conn.stopped, false, "shard không dừng ngay");
  assert.ok(s.tracked().has("FPT"));
  const b = s.subscribe(["FPT", "HPG"]);
  await wait(300);
  assert.equal(s.xShards()[0], conn, "cùng kết nối SSI");
  b();
  s.advance(61_000);
  await s.hub.tick();
  assert.equal(s.xShards().length, 0, "hết 60 s -> shard rỗng dừng");
  s.hub.shutdown();
});

test("phiên: snapshot cho mã mới không bị bỏ khi đang có lượt poll", async () => {
  const s = setup({ slowPoll: 80 });
  const stop = s.subscribe(["FPT"]);
  await wait(10); // poll FPT đang chạy
  stop.update({ add: ["HPG"] });
  await wait(250);
  assert.ok(s.polls.some((p) => p.includes("HPG")), `HPG được poll ngay sau lượt trước: ${JSON.stringify(s.polls)}`);
  assert.ok(s.events.some((e) => e.event === "quote" && e.data.symbol === "HPG"));
  stop();
  s.hub.shutdown();
});

test("phiên: watchdog kết nối lại shard im lặng > 25 s khi shard khác vẫn có tick", async () => {
  const s = setup();
  const stop = s.subscribe(Array.from({ length: 60 }, (_, i) => `M${String(i).padStart(3, "0")}`));
  await wait(300);
  const [a, b] = s.xShards();
  a.opts.onStatus("connected"); b.opts.onStatus("connected");
  s.advance(30_000);
  const sym = b.channel.slice(2).split("-")[0];
  b.opts.onMessage({ DataType: "X", Content: { Symbol: sym, LastPrice: 1000, RefPrice: 1000, TradingDate: "01/10/2026", Time: "10:00:30" } });
  const before = a.started;
  await s.hub.tick();
  assert.equal(a.started, before + 1, "shard im lặng được khởi động lại");
  assert.equal(b.started, 1, "shard có tick không bị đụng");
  await s.hub.tick();
  assert.equal(a.started, before + 1, "tối đa 1 lần / phút");
  stop();
  s.hub.shutdown();
});

test("T-043: sau shutdown, đóng luồng muộn / update không mở lại upstream", async () => {
  const s = setup();
  const stop = s.subscribe(["FPT"]);
  await wait(300);
  s.hub.shutdown();
  stop();
  assert.deepEqual(stop.update({ add: ["HPG"] }), { ok: false });
  await wait(300);
  assert.equal(s.xShards().length, 0);
  assert.equal(s.hub.sessionStats().lingering, 0);
});

test("T-043: ở trần, đổi mã (bỏ 1 thêm 1) không bị 429; mã đang giữ không bị đẩy ra khi yêu cầu bị từ chối", async () => {
  process.env.MARKET_STREAM_MAX_SYMBOLS = "2";
  try {
    const s = setup();
    const stop = s.subscribe(["FPT", "VCB"]);
    const r = stop.update({ remove: ["VCB"], add: ["HPG"] });
    assert.equal(r.ok, true);
    // VCB đang giữ; yêu cầu thêm 2 mã mới vượt trần (FPT,HPG + 2) -> 429, VCB vẫn được giữ.
    assert.throws(() => stop.update({ add: ["SSI", "MWG"] }), (e) => e.statusCode === 429);
    assert.equal(s.hub.sessionStats().lingering, 1);
    stop();
    s.hub.shutdown();
  } finally { delete process.env.MARKET_STREAM_MAX_SYMBOLS; }
});

test("T-043: watchdog giãn chu kỳ khi shard vẫn im sau lần nối lại (mã kém thanh khoản)", async () => {
  const s = setup();
  const stop = s.subscribe(Array.from({ length: 60 }, (_, i) => `M${String(i).padStart(3, "0")}`));
  await wait(300);
  const [a, b] = s.xShards();
  a.opts.onStatus("connected"); b.opts.onStatus("connected");
  const bSym = b.channel.slice(2).split("-")[0];
  const pulse = () => b.opts.onMessage({ DataType: "X", Content: { Symbol: bSym, LastPrice: 1000, RefPrice: 1000, TradingDate: "01/10/2026", Time: "10:00:30" } });
  const restarts = [];
  for (let sec = 0; sec <= 400; sec += 5) {
    s.advance(5_000); pulse();
    const n = a.started;
    await s.hub.tick();
    if (a.started > n) { restarts.push(sec); a.opts.onStatus("connected"); }
  }
  // Không còn mỗi 60 s: lần 2 cách lần 1 ≥ 60 s, lần 3 cách lần 2 ≥ 120 s.
  assert.equal(restarts.length, 3, JSON.stringify(restarts)); // cũ: mỗi 60 s -> ~6 lần trong 400 s
  assert.ok(restarts[1] - restarts[0] >= 60, JSON.stringify(restarts));
  assert.ok(restarts[2] - restarts[1] >= 120, JSON.stringify(restarts));
  stop();
  s.hub.shutdown();
});
