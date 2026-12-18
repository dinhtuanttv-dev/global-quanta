// Pring Insight PI-2 (T-049): độ rộng thị trường (pring/breadth.js + job) và dự báo khung tuần (PCF-1W). Cờ tắt -> job y như main.
import test from "node:test";
import assert from "node:assert/strict";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { createStrategyJobs } from "../src/market/strategies/strategyJobs.js";
import { BREADTH_KV, marketBreadth } from "../src/market/strategies/pring/breadth.js";
import { FORECAST_TABLE_W } from "../src/market/strategies/pring/forecastTableW.js";
import { transitionProbs } from "../src/market/strategies/pring/insight.js";
import { pringInsightDetail, pringWeeklyForecast, WEEKLY_BACKTEST } from "../src/market/strategies/pring/insightTask.js";

const day = (i) => new Date(Date.UTC(2023, 0, 2) + i * 86_400_000).toISOString().slice(0, 10);
/** Chuỗi ngày liên tục: giá theo hàm f(i) (nghìn đồng), GTGD 10 tỷ/phiên (đạt eligibility). */
const bars = (n, f, { value = 1e10 } = {}) => Array.from({ length: n }, (_, i) => {
  const c = f(i) * 1000, o = i ? f(i - 1) * 1000 : c;
  return { date: day(i), open: o, high: Math.max(o, c) * 1.004, low: Math.min(o, c) * 0.996, close: c, volume: value / c, value };
});

test("độ rộng: tỷ lệ mã đạt eligibility trên MA50, chg10 = hiệu 10 phiên, chỉ đếm mã đủ điều kiện", () => {
  const up = bars(320, (i) => 20 + i * 0.05), down = bars(320, (i) => 60 - i * 0.05);
  const thin = bars(320, (i) => 20 + i * 0.05, { value: 1e8 }); // GTGD 0,1 tỷ: không đạt -> không tính
  const d = marketBreadth([up, down, thin]);
  assert.equal(d.n, 2);
  assert.equal(d.br, 0.5);
  assert.equal(d.chg10, 0);
  assert.equal(d.days.length, 30);
  assert.equal(d.label, "Mô tả, chưa kiểm định");
  // mã thứ hai đảo chiều 10 phiên cuối -> độ rộng tăng trong 10 phiên
  const turn = bars(320, (i) => (i < 310 ? 60 - i * 0.05 : 44.5 + (i - 309) * 1.5)); // 10 phiên trước còn dưới MA50, phiên cuối đã trên
  const e = marketBreadth([up, turn]);
  assert.equal(e.br, 1);
  assert.ok(e.chg10 > 0 && e.state === "UP");
  // point-in-time: thêm nến sau d không đổi giá trị tại d
  const cut = marketBreadth([up.slice(0, 310), turn.slice(0, 310)]);
  const same = e.days.find((x) => x.date === cut.dataAsOf);
  assert.deepEqual({ br: same.br, chg10: same.chg10 }, { br: cut.br, chg10: cut.chg10 });
});

function ihsLikeBars() { return bars(320, (i) => 50 + 10 * Math.sin(i / 9) + i * 0.02); }
async function makeService(tickers) {
  const store = createMemoryStore();
  await store.setKv("scanner:universe", { tickers: tickers.map((ticker) => ({ ticker, sector: "Test", name: `${ticker} Corp` })) });
  return { store };
}

test("job: cờ tắt -> không job pringBreadth, không KV pring:breadth, kết quả quét không có trường breadth; bật -> ghi KV", async () => {
  const corporateActions = { get: async () => ({ covered: true, events: [] }) };
  const run = async (features) => {
    const service = await makeService(["AAA", "BBB"]);
    for (const s of ["AAA", "BBB"]) {
      const b = ihsLikeBars();
      await service.store.upsertBars(s, b, "SSI");
      await service.store.upsertMarketDaily(b.slice(-5).map((x) => ({ symbol: s, ...x })));
    }
    const jobs = createStrategyJobs({ service, corporateActions, features });
    const r = await jobs.scanStrategies();
    return { jobs, r, kv: (await service.store.getKv(BREADTH_KV))?.value ?? null };
  };
  const off = await run(undefined);
  assert.equal(off.jobs.pringBreadth, undefined);
  assert.equal("breadth" in off.r, false);
  assert.equal(off.kv, null);
  const on = await run({ pringInsight: true });
  assert.equal(typeof on.jobs.pringBreadth, "function");
  assert.ok(on.kv && on.kv.engine === "pring-breadth/PI-2", JSON.stringify(on.r.breadth));
  assert.equal(on.r.breadth.dataAsOf, on.kv.dataAsOf);
  assert.deepEqual(on.r.results, off.r.results, "độ rộng không đổi kết quả bộ lọc");
  assert.equal(on.r.ledger, off.r.ledger);
});

test("bảng PCF-1W: cấu trúc, nến ≤ 2024, tổng xác suất = 1 theo k, phần lẻ ô", () => {
  const T = FORECAST_TABLE_W;
  assert.equal(T.timeframe, "W");
  assert.equal(T.dataTo, "2024-12-31");
  assert.equal(T.horizon, 26);
  assert.ok(T.skill.nTest > 0 && T.skill.train.endsWith("2021-12-31"));
  for (const f of T.categories) for (const k of [0, 1, 3, 25]) {
    const r = transitionProbs(f, k, T);
    const s = Object.values(r.p).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(s - 1) < 1e-9, `${f} k=${k} ${s}`);
  }
  assert.equal(transitionProbs("bull:G1", 26, T), null);
  assert.ok(WEEKLY_BACKTEST.brierSkillDir <= 0, "ghi đúng: không có kỹ năng theo hướng");
});

test("dự báo tuần: bỏ tuần đang dở, chuỗi ngắn -> null, có trong pringInsightDetail", () => {
  assert.equal(pringWeeklyForecast(bars(200, (i) => 30 + i * 0.01)), null);
  const b = ihsLikeBars(); // 320 phiên lịch liên tục ≈ 46 tuần -> chưa đủ 61 tuần
  assert.equal(pringWeeklyForecast(b), null);
  const long = bars(700, (i) => 50 + 10 * Math.sin(i / 25) + i * 0.01);
  const w = pringWeeklyForecast(long);
  assert.ok(w, "đủ tuần");
  assert.ok(w.dataAsOf <= long.at(-1).date);
  assert.equal(typeof w.partialDropped, "boolean");
  assert.equal(w.forecast.model.engine, "pring-forecast/PCF-1W");
  assert.equal(w.backtest, WEEKLY_BACKTEST);
  const d = pringInsightDetail("AAA", { bars: long, priceBasis: "TEST" });
  assert.equal(d.weekly.dataAsOf, w.dataAsOf);
});

test("sửa nóng 19/12: route insight không kích job pringBreadth (không nạp bộ đệm cả universe ngoài 15:45)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/routes/market.js", import.meta.url), "utf8");
  const start = src.indexOf('router.get("/pring/insight/:symbol"');
  const body = src.slice(start, src.indexOf("router.get(", start + 10));
  assert.ok(start > 0);
  assert.equal(/scheduler\.run\(/.test(body), false);
});
