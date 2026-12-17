// C3: số nền ngôi sao Danh mục sau FEATURE_WATCHLIST_PULSE (mặc định tắt -> Gateway y như main).
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { TtlCache } from "../src/market/util.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";
import {
  BASELINE_MAX_SYMBOLS, WATCHLIST_CURVES_KV, createWatchlistBaselineService, dailyBaseline, exchangeCurves, handleBaselineRequest, parseBaselineSymbols, pickCurveSample,
} from "../src/market/watchlists/watchlistBaseline.js";
import { tradingDatesBack } from "../src/market/scanner/scannerJobs.js";

// 16/12/2026 (thứ Tư) 10:00 giờ VN: phiên 16/12 đang mở, phiên đã đóng gần nhất là 15/12.
const NOW = Date.parse("2026-12-16T03:00:00Z");
const CLOSED = "2026-12-15";
const TODAY = "2026-12-16";

/** Nến phút một phiên HOSE: ATO 9:15 lớn, sáng đều, chiều đều, ATC 14:45 lớn (hình chữ U). */
function sessionBars(date, scale = 1) {
  const bars = [];
  const at = (h, m, v) => bars.push({ date: `${date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`, open: 10, high: 10, low: 10, close: 10, volume: v * scale });
  at(9, 15, 5000);
  for (let m = 16; m < 150; m += 2) at(9 + Math.floor(m / 60), m % 60, 300);
  for (let m = 0; m < 105; m += 2) at(13 + Math.floor(m / 60), m % 60, 200);
  at(14, 45, 6000);
  return bars;
}
const days = (n, end = CLOSED) => tradingDatesBack(end, n);

test("công tắc FEATURE_WATCHLIST_PULSE: mặc định tắt (giữ main); chỉ 1/true/on/yes mới bật; tắt -> route 404 disabled", () => {
  assert.equal(readFeatureFlags({}).watchlistPulse, false);
  for (const v of ["1", "true", " on ", "YES"]) assert.equal(readFeatureFlags({ FEATURE_WATCHLIST_PULSE: v }).watchlistPulse, true, v);
  for (const v of ["0", "", "abc", undefined]) assert.equal(readFeatureFlags({ FEATURE_WATCHLIST_PULSE: v }).watchlistPulse, false, String(v));
  assert.equal(featureGate(readFeatureFlags({}), "watchlistPulse").status, 404);
  assert.equal(featureGate(undefined, "watchlistPulse").body.disabled, true);
  assert.equal(featureGate(readFeatureFlags({ FEATURE_WATCHLIST_PULSE: "1" }), "watchlistPulse"), null);
});

test("route: cờ tắt -> 404 và không gọi dịch vụ; cờ bật -> 200; quá 60 mã -> 400", async () => {
  let calls = 0;
  const svc = { baseline: async (symbols) => { calls++; return { symbols: Object.fromEntries(symbols.map((s) => [s, {}])) }; } };
  const off = await handleBaselineRequest({ features: readFeatureFlags({}), baselineService: svc, query: { symbols: "FPT" } });
  assert.equal(off.status, 404);
  assert.equal(off.body.disabled, true);
  assert.equal(calls, 0);
  const on = { ...readFeatureFlags({}), watchlistPulse: true };
  const ok = await handleBaselineRequest({ features: on, baselineService: svc, query: { symbols: "fpt, hpg;FPT 1X" } });
  assert.equal(ok.status, 200);
  assert.deepEqual(Object.keys(ok.body.symbols), ["FPT", "HPG"]);
  assert.deepEqual(ok.body.invalid, ["1X"]);
  const many = Array.from({ length: BASELINE_MAX_SYMBOLS + 1 }, (_, i) => `A${String(i).padStart(2, "0")}`).join(",");
  const tooMany = await handleBaselineRequest({ features: on, baselineService: svc, query: { symbols: many } });
  assert.equal(tooMany.status, 400);
  const empty = await handleBaselineRequest({ features: on, baselineService: svc, query: {} });
  assert.equal(empty.status, 400);
  assert.equal(calls, 1);
});

test("parseBaselineSymbols: đúng 60 mã được nhận, 61 bị từ chối; bỏ trùng, bỏ chỉ số", () => {
  const sixty = Array.from({ length: 60 }, (_, i) => `B${String(i).padStart(2, "0")}`);
  assert.equal(parseBaselineSymbols(sixty.join(",")).symbols.length, 60);
  assert.throws(() => parseBaselineSymbols([...sixty, "C00"].join(",")), /Tối đa 60/);
  const r = parseBaselineSymbols("vnindex,FPT,fpt");
  assert.deepEqual(r.symbols, ["FPT"]);
  assert.deepEqual(r.invalid, ["vnindex"]);
});

test("exchangeCurves: F tăng dần, F cuối = 1, lưới 5 phút; chỉ dùng phiên đã đóng (nến hôm nay bị bỏ)", () => {
  const perTicker = ["AAA", "BBB", "CCC"].map((s, i) => ({ symbol: s, exchange: "HOSE", bars: days(8).flatMap((d) => sessionBars(d, 1 + i)) }));
  const c = exchangeCurves(perTicker, { closedThrough: CLOSED }).HOSE;
  assert.ok(c);
  assert.equal(c.f.length, Math.floor(255 / 5) + 1);
  for (let i = 1; i < c.f.length; i++) assert.ok(c.f[i] >= c.f[i - 1], `F giảm ở mốc ${i}`);
  assert.equal(c.f.at(-1), 1);
  assert.ok(c.f[3] > 0.1 && c.f[3] < 0.5, `ATO 9:15 có phần lớn nhưng chưa phải cả phiên (F(15) = ${c.f[3]})`);
  // Phiên hôm nay (đang mở, chỉ có nến ATO) không được làm lệch đường cong.
  const withToday = perTicker.map((t) => ({ ...t, bars: [...t.bars, ...sessionBars(TODAY).slice(0, 1).map((b) => ({ ...b, volume: 9e9 }))] }));
  assert.deepEqual(exchangeCurves(withToday, { closedThrough: CLOSED }).HOSE.f, c.f);
  // Không đủ mã cùng sàn -> null (không đoán).
  assert.equal(exchangeCurves(perTicker.slice(0, 2), { closedThrough: CLOSED }).HOSE, null);
  assert.equal(exchangeCurves(perTicker, { closedThrough: CLOSED }).HNX, null);
});

test("dailyBaseline: KL TB20 và ATR14% chỉ từ phiên đã đóng; thiếu phiên -> null", () => {
  const ds = days(30);
  const bars = ds.map((d, i) => ({ date: d, open: 100, high: 102, low: 98, close: 100, volume: i < 10 ? 999 : 1000 }));
  const b = dailyBaseline([...bars, { date: TODAY, open: 100, high: 150, low: 50, close: 100, volume: 1e9 }], { closedThrough: CLOSED });
  assert.equal(b.asOf, CLOSED);
  assert.equal(b.avgVol20, 1000);
  assert.equal(b.atr14Pct, 4); // biên 4 điểm trên giá 100, không lẫn phiên hôm nay (biên 100 điểm)
  const short = dailyBaseline(bars.slice(-10), { closedThrough: CLOSED });
  assert.equal(short.avgVol20, null);
  assert.equal(short.atr14Pct, null);
});

test("pickCurveSample: mã thanh khoản nhất mỗi sàn, bỏ chỉ số và dòng thiếu sàn", () => {
  const rows = [
    { symbol: "FPT", exchange: "HOSE", value: 900 }, { symbol: "HPG", exchange: "HOSE", value: 1000 }, { symbol: "VNINDEX", exchange: "HOSE", value: 9e9 },
    { symbol: "SHS", exchange: "HNX", value: 50 }, { symbol: "BSR", exchange: "UPCOM", value: 70 }, { symbol: "XYZ", value: 1e6 },
  ];
  assert.deepEqual(pickCurveSample(rows, 1), { HOSE: ["HPG"], HNX: ["SHS"], UPCOM: ["BSR"] });
});

test("dịch vụ: job dựng đường cong theo sàn từ phiên đã đóng, route trả TB20, ATR14%, F(m); đệm tới hết ngày", async () => {
  const store = createMemoryStore();
  const symbols = ["AAA", "BBB", "CCC"];
  await store.upsertMarketDaily(symbols.map((s, i) => ({ date: CLOSED, symbol: s, exchange: "HOSE", value: 1000 - i, close: 100, volume: 1000 })));
  for (const s of symbols) await store.upsertBars(s, days(40).map((d) => ({ date: d, open: 100, high: 101, low: 99, close: 100, volume: 2000 })), "test");
  const asked = [];
  const provider = {
    isConfigured: () => true,
    async getIntradayRange(symbol, from, to) { asked.push({ symbol, from, to }); return [...days(20).flatMap((d) => sessionBars(d)), ...sessionBars(TODAY)]; },
  };
  const service = { store, cache: new TtlCache(), router: { providers: { ssiFcV2: provider } } };
  const svc = createWatchlistBaselineService({ service, now: () => NOW, log: { warn() {} } });
  const r = await svc.jobs.buildWatchlistCurves();
  assert.equal(r.asOf, CLOSED);
  assert.equal(r.tickers, 3);
  assert.ok(asked.every((a) => a.to === CLOSED), "chỉ hỏi tới phiên đã đóng");
  const doc = (await store.getKv(WATCHLIST_CURVES_KV)).value;
  assert.equal(doc.curves.HOSE.f.at(-1), 1);
  assert.equal(doc.curves.HNX, null);

  const body = await svc.baseline(["AAA", "ZZZ"]);
  assert.equal(body.asOf, CLOSED);
  assert.equal(body.curvesAsOf, CLOSED);
  assert.deepEqual(body.curves.HOSE.f, doc.curves.HOSE.f);
  assert.deepEqual(body.symbols.AAA, { exchange: "HOSE", asOf: CLOSED, sessions: 40, avgVol20: 2000, atr14Pct: 2 });
  assert.equal(body.symbols.ZZZ.avgVol20, null);
  // Gọi lại trong ngày: dùng đệm, không đọc lại kho.
  const getBars = store.getBars;
  let reads = 0;
  store.getBars = async (...a) => { reads++; return getBars.apply(store, a); };
  await svc.baseline(["AAA"]);
  assert.equal(reads, 0);
});
