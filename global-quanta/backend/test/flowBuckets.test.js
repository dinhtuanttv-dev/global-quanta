import test from "node:test";
import assert from "node:assert/strict";
import { bucketLayout, slotOfMinute, sessionSlots, tickSize, SLOT_COUNT } from "../src/market/flowBuckets.js";
import { BUCKETS, bucketIndexOfMinute, sessionToBuckets } from "../src/market/scanner/intradayModel.js";
import { sessionExchange } from "../src/market/flowDefs.js";

const hm = (h, m) => h * 60 + m;
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

test("lưới 18 ô cho cả ba sàn", () => {
  for (const ex of ["HOSE", "HNX", "UPCOM"]) assert.equal(bucketLayout(ex).length, SLOT_COUNT);
});

test("mã HOSE: ô 0–16 trùng đúng 17 khung cũ ở mọi phút trong ngày, ô 17 không có", () => {
  const L = bucketLayout("HOSE", "2026-12-18");
  assert.equal(L[17], null);
  for (let m = 0; m < 24 * 60; m++) assert.equal(slotOfMinute(L, m), bucketIndexOfMinute(m), `phút ${m}`);
  assert.deepEqual(L.slice(0, 17).map((s) => s.label), BUCKETS.map((b) => b.label));
  assert.deepEqual(L.slice(0, 17).map((s) => [s.start, s.end]), BUCKETS.map((b) => [b.start, b.end]));
  // Gom nến: HOSE giống sessionToBuckets cũ.
  const bars = [555, 600, 700, 800, 875, 885].map((m, i) => ({ date: `2026-12-18T${hhmm(m)}:00+07:00`, open: 10, high: 11, low: 9, close: 10 + i, volume: 100 * (i + 1) }));
  const neu = sessionSlots(bars, L).slice(0, 17).map((x) => x && [x.close, x.volume]);
  const old = sessionToBuckets(bars).map((x) => x && [x.close, x.volume]);
  assert.deepEqual(neu, old);
});

test("HNX ngày 23/12: có khung 9:00–9:15 khớp liên tục; ATC 14:30–14:45; PLO tách riêng", () => {
  const L = bucketLayout("HNX", "2026-12-23");
  assert.deepEqual([L[0].label, L[0].phase, L[0].start, L[0].end], ["09:00", "LO", hm(9, 0), hm(9, 15)]);
  assert.equal(slotOfMinute(L, hm(9, 5)), 0);
  assert.equal(slotOfMinute(L, hm(9, 15)), 1);
  assert.deepEqual([L[16].label, L[16].phase], ["ATC", "ATC"]);
  assert.equal(slotOfMinute(L, hm(14, 45)), 16);
  assert.deepEqual([L[17].label, L[17].phase, L[17].auction], ["PLO", "PLO", true]);
  assert.equal(slotOfMinute(L, hm(14, 50)), 17);
});

test("UPCoM: không có khung ATO / ATC, khớp liên tục tới hết nến 15:00", () => {
  const L = bucketLayout("UPCOM");
  assert.equal(L.some((s) => s && s.auction), false);
  assert.deepEqual(L.slice(16).map((s) => [s.label, s.start, s.end]), [["14:30", hm(14, 30), hm(14, 45)], ["14:45", hm(14, 45), hm(15, 1)]]);
  assert.equal(slotOfMinute(L, hm(15, 0)), 17);
  assert.equal(slotOfMinute(L, hm(15, 5)), -1);
  assert.equal(slotOfMinute(L, hm(8, 59)), -1);
});

test("mã chuyển từ HNX sang HOSE: phiên 23/12 theo lưới HNX, phiên 28/12 theo lưới HOSE (có ATO)", () => {
  const moved = new Map([["SHS", { from: "HNX", to: "HOSE", effective: "2026-12-28" }]]);
  const a = bucketLayout(sessionExchange({ symbol: "SHS", date: "2026-12-23", current: "HOSE", moved }), "2026-12-23");
  const b = bucketLayout(sessionExchange({ symbol: "SHS", date: "2026-12-28", current: "HOSE", moved }), "2026-12-28");
  assert.equal(a[0].phase, "LO");
  assert.equal(b[0].phase, "ATO");
});

test("bước giá theo sàn và mức giá", () => {
  assert.equal(tickSize("HOSE", 9_990), 10);
  assert.equal(tickSize("HOSE", 10_000), 50);
  assert.equal(tickSize("HOSE", 49_950), 50);
  assert.equal(tickSize("HOSE", 50_000), 100);
  assert.equal(tickSize("HNX", 5_000), 100);
  assert.equal(tickSize("UPCOM", 120_000), 100);
  assert.equal(tickSize("HOSE", 0), null);
});
