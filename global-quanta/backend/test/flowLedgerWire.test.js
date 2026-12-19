import test from "node:test";
import assert from "node:assert/strict";
import { summarizeSessions, sessionFlowRow } from "../src/market/research/flowHistory.js";
import { buildIntentFootprint, bvcMinutes } from "../src/market/scanner/ife.js";
import { buildFlowState } from "../src/market/watchlists/watchlistFlow.js";
import { normalizeFlowMinutes, normalizeFlowMinutesByExchange } from "../src/market/adjusted/taFlow.js";
import { flowSeriesFrom } from "../src/market/research/researchService.js";
import { loadExchangeByDate, withExchange, createExchangeResolver } from "../src/market/flowExchange.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { groupSessions } from "../src/market/scanner/intradayService.js";
import { tradingDatesBack } from "../src/market/scanner/scannerJobs.js";

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);

/** Nến phút một phiên theo sàn: HOSE có nến ATO 9:15 + ATC 14:45; HNX khớp liên tục từ 9:00, ATC 14:45, PLO 14:50; UPCoM tới 15:00. */
function sessionBars(r, date, ref, exchange) {
  const bars = [];
  let p = ref;
  const push = (m, v) => {
    const up = r() < 0.5;
    p *= up ? 1.001 : 0.999;
    bars.push({ date: `${date}T${hhmm(m)}:00+07:00`, open: p, high: p * 1.0005, low: p * 0.9995, close: p, volume: v });
  };
  if (exchange === "HOSE") push(9 * 60 + 15, 20_000);
  const am = exchange === "HOSE" ? range(9 * 60 + 16, 11 * 60 + 30) : range(9 * 60, 11 * 60 + 30);
  const pm = exchange === "UPCOM" ? range(13 * 60, 15 * 60 + 1) : range(13 * 60, 14 * 60 + 30);
  for (const m of [...am, ...pm]) push(m, Math.round(500 + r() * 3000));
  if (exchange !== "UPCOM") push(14 * 60 + 45, 30_000);
  if (exchange === "HNX") push(14 * 60 + 50, 5_000);
  return bars;
}

function sessions(exchange, n = 40, seed = 7) {
  const r = rng(seed);
  const dates = tradingDatesBack("2026-12-18", n);
  return groupSessions(dates.flatMap((d) => sessionBars(r, d, 20_000, exchange)));
}

test("cờ tắt (không gắn sàn): dòng flow y như main, không có cột mới", () => {
  const s = sessions("HOSE", 15);
  const { flow } = summarizeSessions(s);
  for (const row of flow) {
    assert.equal("defsVersion" in row, false);
    assert.equal("bvcDelta" in row, false);
    assert.equal("exchange" in row, false);
  }
});

test("mã HOSE: gắn sàn HOSE cho cùng KL liên tục, delta và lợi suất như main (chênh 0); chỉ thêm defs_version và bvc_delta", () => {
  const s = sessions("HOSE", 15);
  const byDate = new Map(s.map((x) => [x.date, "HOSE"]));
  const old = summarizeSessions(s).flow;
  const neu = summarizeSessions(s, { exchangeByDate: byDate }).flow;
  assert.equal(neu.length, old.length);
  for (let i = 0; i < old.length; i++) {
    for (const k of ["volume", "continuousVolume", "delta", "ret", "minuteP95", "method"]) assert.equal(neu[i][k], old[i][k], `${old[i].date} ${k}`);
    assert.equal(neu[i].defsVersion, "fd-1");
    assert.equal(neu[i].exchange, "HOSE");
    assert.ok(Math.abs(neu[i].bvcDelta - neu[i].delta) < 1e-6, "BVC: bvc_delta = delta");
  }
});

test("ngưỡng tay to chỉ từ phiên trước: 10 phiên đầu không có lệnh lớn (bản cũ dùng p95 của chính phiên)", () => {
  const s = sessions("HOSE", 15);
  const byDate = new Map(s.map((x) => [x.date, "HOSE"]));
  const old = summarizeSessions(s).flow;
  const neu = summarizeSessions(s, { exchangeByDate: byDate }).flow;
  assert.ok(old.slice(0, 10).some((f) => f.largeDelta !== 0), "bản cũ có tay to ngay phiên đầu");
  for (const f of neu.slice(0, 10)) assert.equal(f.largeDelta, 0);
  assert.equal(neu[10].largeDelta, old[10].largeDelta, "từ phiên thứ 11 hai bản trùng");
});

test("mã HNX: 15 phút 9:00–9:15 là khớp liên tục khi gắn sàn; bản cũ bỏ mất", () => {
  const s = sessions("HNX", 12);
  const byDate = new Map(s.map((x) => [x.date, "HNX"]));
  const old = summarizeSessions(s).flow;
  const neu = summarizeSessions(s, { exchangeByDate: byDate }).flow;
  const day = s.at(-1);
  const early = day.bars.filter((b) => b.date.slice(11, 16) < "09:16").reduce((a, b) => a + b.volume, 0);
  assert.ok(early > 0);
  assert.equal(neu.at(-1).continuousVolume - old.at(-1).continuousVolume, early);
  // PLO (14:50) và ATC (14:45) không mang chiều trong cả hai bản.
  const m = bvcMinutes(day.bars, day.refPrice, { exchange: "HNX", date: day.date }).map((x) => x.minute);
  assert.ok(m.includes(9 * 60) && !m.includes(14 * 60 + 45) && !m.includes(14 * 60 + 50));
});

test("mã UPCoM: 14:30–15:00 là khớp liên tục khi gắn sàn (bản cũ coi là ATC)", () => {
  const s = sessions("UPCOM", 12);
  const day = s.at(-1);
  const neu = bvcMinutes(day.bars, day.refPrice, { exchange: "UPCOM", date: day.date }).map((x) => x.minute);
  const old = bvcMinutes(day.bars, day.refPrice).map((x) => x.minute);
  assert.ok(neu.includes(14 * 60 + 40) && neu.includes(15 * 60));
  assert.ok(!old.includes(14 * 60 + 40));
});

test("IFE: mã HOSE gắn sàn cho kết quả y như main", () => {
  const s = sessions("HOSE", 40, 11);
  const history = s.slice(0, -1), today = s.at(-1);
  const a = buildIntentFootprint({ history, today });
  const b = buildIntentFootprint({ history: history.map((x) => ({ ...x, exchange: "HOSE" })), today: { ...today, exchange: "HOSE" } });
  assert.equal(a.ready, true);
  assert.deepEqual(b, a);
});

test("IFE: mã HNX gắn sàn tính thêm KL 9:00–9:15 vào nỗ lực phiên đang xem", () => {
  const s = sessions("HNX", 40, 13);
  const history = s.slice(0, -1), today = s.at(-1);
  const a = buildIntentFootprint({ history, today });
  const b = buildIntentFootprint({ history: history.map((x) => ({ ...x, exchange: "HNX" })), today: { ...today, exchange: "HNX" } });
  assert.ok(b.today.volume > a.today.volume);
});

test("dòng lệnh Danh mục: HNX gắn sàn có phút 9:05; HOSE gắn sàn y như main", () => {
  const r = rng(3);
  const date = "2026-12-18";
  const hnx = sessionBars(r, date, 20_000, "HNX");
  const old = buildFlowState({ date, bars: hnx, refPrice: 20_000, closedThrough: 10 * 60 });
  const neu = buildFlowState({ date, bars: hnx, refPrice: 20_000, closedThrough: 10 * 60, exchange: "HNX" });
  assert.ok(neu.minutes.some((m) => m.minute === 9 * 60 + 5));
  assert.ok(!old.minutes.some((m) => m.minute === 9 * 60 + 5));
  const hose = sessionBars(rng(4), date, 20_000, "HOSE");
  assert.deepEqual(buildFlowState({ date, bars: hose, refPrice: 20_000, closedThrough: 14 * 60, exchange: "HOSE" }),
    buildFlowState({ date, bars: hose, refPrice: 20_000, closedThrough: 14 * 60 }));
});

test("taFlow sổ phiên: phút 9:05 HNX có chiều, HOSE là ATO; ngưỡng lệnh lớn chỉ từ phiên trước", () => {
  const dates = tradingDatesBack("2026-12-18", 14);
  const rows = [];
  for (const [k, d] of dates.entries()) {
    rows.push({ date: d, minute: 9 * 60 + 5, buy: 300, sell: 100, unknown: 0, prints: 4, sizes: { 100: 4 } });
    rows.push({ date: d, minute: 10 * 60, buy: 200, sell: 100, unknown: 0, prints: 3, sizes: { 100: 2, [100 + k]: 1 } });
  }
  const hnx = normalizeFlowMinutesByExchange(rows, { exchangeByDate: new Map(dates.map((d) => [d, "HNX"])) });
  const hose = normalizeFlowMinutesByExchange(rows, { exchangeByDate: new Map(dates.map((d) => [d, "HOSE"])) });
  const at905 = (out) => out.minutes.find((m) => m.date === dates.at(-1) && m.minute === 9 * 60 + 5);
  assert.deepEqual([at905(hnx).buy, at905(hnx).auction], [300, 0]);
  assert.deepEqual([at905(hose).buy, at905(hose).auction], [0, 400]);
  // 10 phiên đầu không có ngưỡng; phiên 11 trở đi chỉ dựa phiên trước.
  assert.equal(hnx.thresholds[dates[9]], null);
  assert.ok(hnx.thresholds[dates[10]] > 0);
  const cut = normalizeFlowMinutesByExchange(rows.filter((r) => r.date <= dates[11]), { exchangeByDate: new Map(dates.map((d) => [d, "HNX"])) });
  assert.equal(cut.thresholds[dates[11]], hnx.thresholds[dates[11]], "thêm phiên sau không đổi ngưỡng phiên trước");
  // fromDate: phút trước cửa sổ chỉ để dựng ngưỡng, không trả về.
  const win = normalizeFlowMinutesByExchange(rows, { exchangeByDate: new Map(), fromDate: dates[12] });
  assert.deepEqual([...new Set(win.minutes.map((m) => m.date))], dates.slice(12));
  // Bản cũ (giữ nguyên khi cờ tắt) coi mọi phút ≤ 9:15 là ATO, kể cả HNX: đúng lỗi mà sổ phiên sửa.
  assert.equal(normalizeFlowMinutes(rows).minutes.find((m) => m.minute === 9 * 60 + 5).buy, 0);
});

test("flowSeries: có method từng phiên chỉ khi bật sổ phiên", () => {
  const rows = [
    { symbol: "FPT", trading_date: "2026-12-18", method: "LEE_READY", features: { zEffort: 1 } },
    { symbol: "FPT", trading_date: "2026-12-17", method: "BVC", features: { zEffort: 0.5 } },
  ];
  assert.equal("method" in flowSeriesFrom(rows)[0], false);
  assert.deepEqual(flowSeriesFrom(rows, 20, { ledger: true }).map((r) => [r.date, r.method]), [["2026-12-17", "BVC"], ["2026-12-18", "LEE_READY"]]);
});

test("sàn theo phiên từ kho: dòng ngày + suy hôm nay; kho lỗi -> không gắn sàn", async () => {
  const store = createMemoryStore();
  await store.upsertMarketDaily([
    { symbol: "SHS", date: "2026-12-22", exchange: "HNX", close: 1 },
    { symbol: "SHS", date: "2026-12-23", exchange: "HNX", close: 1 },
  ]);
  const m = await loadExchangeByDate(store, "SHS", ["2026-12-23", "2026-12-28"]);
  assert.deepEqual([...m], [["2026-12-23", "HNX"], ["2026-12-28", "HOSE"]]);
  const broken = { getMarketDailyRange: async () => { throw new Error("hết hạn mức"); } };
  assert.equal((await loadExchangeByDate(broken, "SHS", ["2026-12-23"])).size, 0);
  const ss = [{ date: "2026-12-23" }, { date: "2026-12-24" }];
  assert.deepEqual(withExchange(ss, m), [{ date: "2026-12-23", exchange: "HNX" }, { date: "2026-12-24" }]);
  assert.equal(withExchange(ss, new Map()), ss);
});

test("bộ phân giải sàn hiện tại: đệm theo thời hạn, không biết -> null", async () => {
  const store = createMemoryStore();
  await store.upsertMarketDaily([{ symbol: "ABC", date: "2026-12-18", exchange: "UPCOM", close: 1 }]);
  let t = 0;
  const of = createExchangeResolver({ store, now: () => t, ttlMs: 1000 });
  assert.equal(await of("ABC", "2026-12-19"), "UPCOM");
  assert.equal(await of("XYZ", "2026-12-19"), null);
  await store.upsertMarketDaily([{ symbol: "XYZ", date: "2026-12-18", exchange: "HNX", close: 1 }]);
  assert.equal(await of("XYZ", "2026-12-19"), null, "còn trong thời hạn đệm");
  t = 2000;
  assert.equal(await of("XYZ", "2026-12-19"), "HNX");
});
