// C4: dòng lệnh theo phút cho ngôi sao Danh mục, sau FEATURE_WATCHLIST_PULSE (tắt -> /stream y như main).
import test from "node:test";
import assert from "node:assert/strict";
import { TtlCache } from "../src/market/util.js";
import { readFeatureFlags } from "../src/market/featureFlags.js";
import {
  FLOW_MAX_SYMBOLS, attachFlowToStream, buildFlowState, createWatchlistFlowService, lastClosedMinute, nextFlowMessage, parseFlowSymbols, sessionVwap,
} from "../src/market/watchlists/watchlistFlow.js";

// 16/12/2026 (thứ Tư) 10:05:30 giờ VN, trong phiên khớp liên tục. Phút 10:05 đang chạy, phút đóng gần nhất là 10:04.
const TODAY = "2026-12-16";
const at = (hh, mm, ss = 0) => Date.parse(`${TODAY}T${String(hh - 7).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}Z`);
const NOW = at(10, 5, 30);
const M = (h, m) => h * 60 + m;
const hhmm = (minute) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** Nến phút hôm nay từ ATO 9:15 tới `last` (gồm cả phút `last`), giá tăng dần. */
function bars(last = M(10, 5), date = TODAY) {
  const out = [{ date: `${date}T09:15:00`, open: 20, high: 20, low: 20, close: 20, volume: 10_000 }];
  for (let m = M(9, 16); m <= last; m++) {
    const c = 20 + (m - M(9, 16)) * 0.01;
    out.push({ date: `${date}T${hhmm(m)}:00`, open: c - 0.01, high: c + 0.02, low: c - 0.02, close: c, volume: 1_000 + (m % 7) * 100 });
  }
  return out;
}
/** Lee–Ready của hub: mỗi phút mua 600, bán 300, không rõ 50, tỉ phần KL được phân loại theo `share`. */
function tickFlow(share, last = M(10, 5), date = TODAY) {
  const minutes = [];
  for (let m = M(9, 16); m <= last; m++) {
    const vol = 1_000 + (m % 7) * 100;
    minutes.push({ minute: m, buy: Math.round(vol * share * 2 / 3), sell: Math.round(vol * share / 3), unknown: 0, prints: 3, sizes: {} });
  }
  return { date, classifiedVolume: 0, minutes };
}

test("phút chưa đóng không gửi: nến 10:05 bị bỏ, through = 10:04", () => {
  assert.equal(lastClosedMinute(new Date(NOW)), M(10, 4));
  const st = buildFlowState({ date: TODAY, bars: bars(), refPrice: 20, closedThrough: lastClosedMinute(new Date(NOW)) });
  assert.equal(st.through, M(10, 4));
  assert.equal(st.minutes.at(-1).minute, M(10, 4));
  assert.ok(st.minutes.every((m) => m.minute <= M(10, 4)));
  // ATO 9:15 không phải phút liên tục, nên không nằm trong dòng lệnh.
  assert.equal(st.minutes[0].minute, M(9, 16));
});

test("phủ dưới 60% -> nguồn BVC; phủ từ 60% -> Lee–Ready với mua, bán đúng từng phút", () => {
  const closedThrough = M(10, 4);
  const low = buildFlowState({ date: TODAY, bars: bars(), refPrice: 20, tickFlow: tickFlow(0.5), closedThrough });
  assert.equal(low.source, "BVC");
  assert.ok(low.coverage < 0.6 && low.coverage > 0.45, String(low.coverage));
  for (const m of low.minutes) assert.equal(m.buy + m.sell, m.volume);

  const high = buildFlowState({ date: TODAY, bars: bars(), refPrice: 20, tickFlow: tickFlow(0.9), closedThrough });
  assert.equal(high.source, "LEE_READY");
  assert.ok(high.coverage >= 0.6, String(high.coverage));
  const first = high.minutes[0];
  const vol = 1_000 + (M(9, 16) % 7) * 100;
  const tp0 = 20, tp1 = (20.02 + 19.98 + 20) / 3;
  assert.deepEqual(first, {
    minute: M(9, 16), buy: Math.round(vol * 0.9 * 2 / 3), sell: Math.round(vol * 0.9 / 3), unknown: 0,
    volume: vol, close: 20, vwap: Math.round(((tp0 * 10_000 + tp1 * vol) / (10_000 + vol)) * 1e4) / 1e4, cumVolume: 10_000 + vol,
  });

  // Lee–Ready của phiên khác không được dùng cho hôm nay.
  const stale = buildFlowState({ date: TODAY, bars: bars(), refPrice: 20, tickFlow: tickFlow(0.9, M(10, 5), "2026-12-15"), closedThrough });
  assert.equal(stale.source, "BVC");
  assert.equal(stale.coverage, 0);
});

test("P̄ khớp Σ(giá × KL) ÷ ΣKL của nến mẫu, chỉ tính phút đã đóng", () => {
  const sample = [
    { date: `${TODAY}T09:15:00`, high: 20, low: 20, close: 20, volume: 1_000 },
    { date: `${TODAY}T09:16:00`, high: 21, low: 19, close: 20.5, volume: 2_000 },
    { date: `${TODAY}T09:17:00`, high: 22, low: 21, close: 21.5, volume: 500 },
    { date: `${TODAY}T09:18:00`, high: 30, low: 30, close: 30, volume: 9_000 }, // phút chưa đóng
  ];
  const tp = (b) => (b.high + b.low + b.close) / 3;
  const expected = (tp(sample[0]) * 1_000 + tp(sample[1]) * 2_000 + tp(sample[2]) * 500) / 3_500;
  assert.ok(Math.abs(sessionVwap(sample, M(9, 17)) - expected) < 1e-9);
  const st = buildFlowState({ date: TODAY, bars: sample, refPrice: 20, closedThrough: M(9, 17) });
  assert.ok(Math.abs(st.vwap - expected) < 1e-4, `${st.vwap} vs ${expected}`);
  assert.equal(sessionVwap([], M(9, 17)), null);
});

test("mỗi phút có giá đóng, P̄ và KL lũy kế tới cuối phút; phút cuối khớp P̄ của tin", () => {
  const st = buildFlowState({ date: TODAY, bars: bars(), refPrice: 20, closedThrough: M(10, 4) });
  const last = st.minutes.at(-1);
  assert.equal(last.vwap, st.vwap);
  const closed = bars().filter((b) => b.date <= `${TODAY}T10:04:00`);
  assert.equal(last.cumVolume, closed.reduce((s, b) => s + b.volume, 0));
  assert.equal(last.close, closed.at(-1).close);
  for (let i = 1; i < st.minutes.length; i++) assert.ok(st.minutes[i].cumVolume > st.minutes[i - 1].cumVolume);
});

test("tin đầu là snapshot, tin sau là delta chỉ có phút mới; nguồn đổi -> snapshot lại; không phút mới -> không tin", () => {
  const s1 = buildFlowState({ date: TODAY, bars: bars(), refPrice: 20, closedThrough: M(10, 4) });
  const first = nextFlowMessage("FPT", s1, null);
  assert.equal(first.mode, "snapshot");
  assert.equal(first.minutes.length, M(10, 4) - M(9, 16) + 1);
  const last = { date: first.date, through: first.through, source: first.source };
  assert.equal(nextFlowMessage("FPT", s1, last), null);

  const s2 = buildFlowState({ date: TODAY, bars: bars(M(10, 6)), refPrice: 20, closedThrough: M(10, 5) });
  const second = nextFlowMessage("FPT", s2, last);
  assert.equal(second.mode, "delta");
  assert.deepEqual(second.minutes.map((m) => m.minute), [M(10, 5)]);

  const s3 = buildFlowState({ date: TODAY, bars: bars(M(10, 6)), refPrice: 20, tickFlow: tickFlow(0.9), closedThrough: M(10, 5) });
  const switched = nextFlowMessage("FPT", s3, last);
  assert.equal(switched.source, "LEE_READY");
  assert.equal(switched.mode, "snapshot");
  assert.equal(switched.minutes[0].minute, M(9, 16));
});

function fakeDeps(nowRef, { barsFor = () => bars() } = {}) {
  let fetches = 0;
  const service = {
    cache: new TtlCache({ now: () => nowRef.t }),
    router: { providers: { ssiFcV2: { isConfigured: () => true, getIntradayOhlcv: async (symbol) => { fetches++; return barsFor(symbol, nowRef.t); } } } },
  };
  const hub = { getQuote: () => ({ refPrice: 20 }), getTickFlow: () => null };
  return { service, hub, fetches: () => fetches };
}

test("dịch vụ: mỗi mã nhiều nhất 1 tin mỗi phút, dù vòng chạy nhiều lần trong phút", async () => {
  const nowRef = { t: NOW };
  // Nến luôn có thêm phút đang chạy, để kiểm phút dở không lọt vào tin.
  const deps = fakeDeps(nowRef, { barsFor: (_s, t) => bars(M(10, 5) + Math.floor((t - at(10, 5)) / 60_000)) });
  const flow = createWatchlistFlowService({ service: deps.service, hub: deps.hub, now: () => nowRef.t, intervalMs: 3_600_000, log: { warn() {} } });
  const sent = [];
  const stop = flow.subscribe({ symbols: ["FPT", "VCB"], send: (event, data) => sent.push({ event, data }) });
  for (let i = 0; i < 4; i++) { nowRef.t = NOW + i * 7_000; await flow.tick(); }
  assert.deepEqual(sent.map((s) => `${s.event}:${s.data.symbol}:${s.data.mode}:${hhmm(s.data.through)}`).sort(), ["flow:FPT:snapshot:10:04", "flow:VCB:snapshot:10:04"]);

  nowRef.t = at(10, 6, 20);
  await flow.tick();
  await flow.tick();
  const newer = sent.slice(2);
  assert.equal(newer.length, 2);
  for (const s of newer) {
    assert.equal(s.data.mode, "delta");
    assert.deepEqual(s.data.minutes.map((m) => m.minute), [M(10, 5)]);
  }
  stop();
  assert.equal(flow.subscribers(), 0);
});

test("dịch vụ: ngoài giờ khớp lệnh không gửi gì", async () => {
  const nowRef = { t: at(16, 0) };
  const deps = fakeDeps(nowRef);
  const flow = createWatchlistFlowService({ service: deps.service, hub: deps.hub, now: () => nowRef.t, intervalMs: 3_600_000, log: { warn() {} } });
  const sent = [];
  const stop = flow.subscribe({ symbols: ["FPT"], send: (e, d) => sent.push(d) });
  await flow.tick();
  assert.equal(sent.length, 0);
  assert.equal(deps.fetches(), 0);
  stop();
});

test("mã: quá 60 mã, mã sai hoặc chỉ số bị từ chối", () => {
  const many = Array.from({ length: FLOW_MAX_SYMBOLS + 1 }, (_, i) => `A${String(i).padStart(2, "0")}`);
  assert.throws(() => parseFlowSymbols(many), /tối đa 60/);
  assert.equal(parseFlowSymbols(many.slice(0, FLOW_MAX_SYMBOLS)).length, FLOW_MAX_SYMBOLS);
  assert.throws(() => parseFlowSymbols(["1X"]), /không hợp lệ/);
  assert.throws(() => parseFlowSymbols(["VNINDEX"]), /không hợp lệ/);
  assert.throws(() => parseFlowSymbols([]), /ít nhất 1/);
  assert.deepEqual(parseFlowSymbols(["fpt", "FPT", "vcb"]), ["FPT", "VCB"]);
});

test("cờ tắt hoặc không xin flow=1 -> /stream không nối dòng lệnh, luồng y như main", () => {
  let subscribed = 0;
  const flowService = { subscribe: () => { subscribed++; return () => {}; } };
  const send = () => assert.fail("không được gửi");
  const off = readFeatureFlags({});
  const on = readFeatureFlags({ FEATURE_WATCHLIST_PULSE: "1" });
  assert.equal(attachFlowToStream({ features: off, flowService, query: { flow: "1" }, symbols: ["FPT"], send }), null);
  assert.equal(attachFlowToStream({ features: off, flowService: null, query: { flow: "1" }, symbols: ["FPT"], send }), null);
  assert.equal(attachFlowToStream({ features: on, flowService, query: {}, symbols: ["FPT"], send }), null);
  assert.equal(attachFlowToStream({ features: on, flowService: null, query: { flow: "1" }, symbols: ["FPT"], send }), null);
  assert.equal(subscribed, 0);
  assert.equal(typeof attachFlowToStream({ features: on, flowService, query: { flow: "1" }, symbols: ["FPT"], send }), "function");
  assert.equal(subscribed, 1);
});
