// T-065 ĐĐ PR 7: thử ghi nền chia theo sàn + báo cáo sau ~10 phiên.
import test from "node:test";
import assert from "node:assert/strict";
import { createTickRecorder, parseRecorderMix, pickBackgroundSymbols } from "../src/market/scanner/tickFlowService.js";
import { trialReport } from "../src/market/research/flowTrial.js";

const universe = [
  { ticker: "H1", exchange: "HOSE", avgValue20: 900 }, { ticker: "H2", exchange: "HOSE", avgValue20: 800 }, { ticker: "H3", exchange: "HOSE", avgValue20: 700 },
  { ticker: "N1", exchange: "HNX", avgValue20: 50 }, { ticker: "N2", exchange: "HNX", avgValue20: 60 }, { ticker: "U1", exchange: "UPCOM", avgValue20: 30 },
];

test("MIX: đọc 'HOSE:15,HNX:6,UPCOM:4', bỏ phần sai, chặn tổng ở 50", () => {
  assert.deepEqual(parseRecorderMix("HOSE:15,HNX:6,UPCOM:4"), [["HOSE", 15], ["HNX", 6], ["UPCOM", 4]]);
  assert.deepEqual(parseRecorderMix(" hose : 2 , ABC:3, HNX:0, UPCOM:x"), [["HOSE", 2]]);
  assert.deepEqual(parseRecorderMix("HOSE:40,HNX:40"), [["HOSE", 40], ["HNX", 10]]);
  assert.deepEqual(parseRecorderMix(undefined), []);
});

test("chọn mã: có MIX thì top mỗi sàn; không có thì top toàn thị trường như main", () => {
  assert.deepEqual(pickBackgroundSymbols(universe, { mix: [["HOSE", 2], ["HNX", 1], ["UPCOM", 5]] }), ["H1", "H2", "N2", "U1"]);
  assert.deepEqual(pickBackgroundSymbols(universe, { count: 2 }), ["H1", "H2"]);
  assert.deepEqual(pickBackgroundSymbols(universe, {}), []);
});

test("bộ ghi tick: MIX đăng ký đúng mã trong giờ giao dịch, trạng thái có danh sách", async () => {
  const subs = [];
  const hub = { drainTickFlow: () => [], markTickFlowDirty() {}, subscribe: (s) => { subs.push(s); return () => {}; } };
  const store = { upsertTickFlow: async () => {}, getKv: async () => ({ value: { tickers: universe } }) };
  const rec = createTickRecorder({ hub, store, backgroundSymbols: 0, backgroundMix: [["HOSE", 1], ["HNX", 2]], now: () => new Date(Date.UTC(2026, 9, 1, 3, 0)) });
  await rec.tick();
  assert.deepEqual(subs[0].symbols, ["H1", "N2", "N1"]);
  assert.deepEqual(rec.status().backgroundMix, { HOSE: 1, HNX: 2 });
  assert.equal(rec.status().watching, 3);
  // Không có MIX, SYMBOLS = 0: không đăng ký gì (như main).
  const subs2 = [];
  const rec2 = createTickRecorder({ hub: { ...hub, subscribe: (s) => { subs2.push(s); return () => {}; } }, store, backgroundSymbols: 0, backgroundMix: [], now: () => new Date(Date.UTC(2026, 9, 1, 3, 0)) });
  await rec2.tick();
  assert.equal(subs2.length, 0);
  assert.equal("backgroundMix" in rec2.status(), false);
});

test("báo cáo thử: độ phủ, đủ mẫu mỗi sàn, cỡ dòng sổ lệnh, dung lượng", () => {
  const dates = Array.from({ length: 10 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
  const symbols = ["H1", "H2", "H3", "N1"];
  const flowRows = [], bookRows = [], tickByKey = new Map();
  for (const s of symbols) for (const d of dates) {
    flowRows.push({ symbol: s, trading_date: d, continuous_volume: 1000, method: "LEE_READY" });
    tickByKey.set(`${s}|${d}`, s === "N1" ? 500 : 950);
    bookRows.push({ symbol: s, trading_date: d, minutes: { m: Array.from({ length: 250 }, (_, k) => 540 + k), b: Array(250).fill(123456) }, summary: { maxGapSec: s === "H3" ? 45 : 5, gaps: s === "H3" ? 2 : 0 } });
  }
  const r = trialReport({ symbols, dates, exchangeOf: (s) => (s.startsWith("H") ? "HOSE" : "HNX"), flowRows, tickByKey, bookRows });
  assert.equal(r.rows.length, 40);
  assert.equal(r.summary.medianCoverage, 0.95);
  assert.deepEqual(r.summary.byExchange.HOSE, { sessions: 30, covered90: 30, covered60: 30 });
  assert.deepEqual(r.summary.byExchange.HNX, { sessions: 10, covered90: 0, covered60: 0 });
  assert.equal(r.summary.sessionsWithGaps, 10);
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c.ok]));
  assert.deepEqual(by, { coverage: true, "cell:HOSE": true, "cell:HNX": false, bookRow: true, bookStorage: true });
  assert.equal(r.pass, false);
  // Thiếu dữ liệu: không coi là đạt.
  const empty = trialReport({ symbols: ["X"], dates, exchangeOf: () => "HOSE", flowRows: [], tickByKey: new Map(), bookRows: [] });
  assert.equal(empty.checks.find((c) => c.id === "coverage").ok, false);
  assert.equal(empty.checks.find((c) => c.id === "bookRow").ok, false);
});
