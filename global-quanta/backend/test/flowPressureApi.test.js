// T-065 ĐĐ PR 3: API áp lực + hồ sơ 20 phiên trước + nhãn; không nhìn trước, payload nhỏ, thiếu để trống.
import test from "node:test";
import assert from "node:assert/strict";
import { slotFootprint, slotRecon, encodeSlots, decodeSlots, computeStates } from "../src/market/flowPressure.js";
import { buildPressureView, createFlowPressureService, sessionRatio, cumulativeShares, LANE_SESSIONS } from "../src/market/flowPressureService.js";
import { featureGate } from "../src/market/featureFlags.js";
import { createMemoryStore } from "../src/market/store/memoryStore.js";
import { tradingDatesBack } from "../src/market/scanner/scannerJobs.js";

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const range = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
function bars(r, date, exchange) {
  const out = [];
  let p = 20_000;
  const add = (m, v) => { p += (r() < 0.5 ? -1 : 1) * 50; out.push({ date: `${date}T${hhmm(m)}:00+07:00`, open: p, high: p + 50, low: p - 50, close: p, volume: v }); };
  if (exchange === "HOSE") add(9 * 60 + 15, 8_000 + Math.round(r() * 4_000));
  for (const m of [...range(exchange === "HOSE" ? 9 * 60 + 16 : 9 * 60, 11 * 60 + 30), ...range(13 * 60, exchange === "UPCOM" ? 15 * 60 + 1 : 14 * 60 + 30)]) add(m, 500 + Math.round(r() * 2_000));
  if (exchange !== "UPCOM") add(14 * 60 + 45, 15_000 + Math.round(r() * 10_000));
  return out;
}
function history(exchange, n, seed = 1, { mismatchAt = null } = {}) {
  const r = rng(seed);
  return tradingDatesBack("2026-12-18", n).map((date) => {
    const b = bars(r, date, exchange);
    const fp = slotFootprint({ date, exchange, bars: b, refPrice: 20_000 });
    const match = date === mismatchAt ? fp.total * 1.05 : fp.total;
    return decodeSlots(date, JSON.parse(JSON.stringify(encodeSlots(fp, slotRecon(fp, match)))));
  });
}

test("không nhìn trước: thêm phiên sau không đổi làn và chi tiết của phiên t", () => {
  const all = history("HOSE", 90, 2);
  const t = all[70].date;
  const a = buildPressureView({ symbol: "FPT", fps: all.slice(0, 71) });
  const b = buildPressureView({ symbol: "FPT", fps: all, date: t });
  assert.deepEqual(b.detail, a.detail);
  assert.deepEqual(b.sessions.find((s) => s.date === t), a.sessions.find((s) => s.date === t));
  // computeStates bỏ mọi phiên không trước phiên đang xét, kể cả khi truyền nhầm.
  assert.deepEqual(computeStates(all[70], all), computeStates(all[70], all.slice(0, 70)));
});

test("làn tối đa 60 phiên, payload ≤ 40 KB, dựng < 300 ms", () => {
  const all = history("HOSE", 120, 3);
  const t0 = performance.now();
  const v = buildPressureView({ symbol: "FPT", fps: all });
  const ms = performance.now() - t0;
  assert.equal(v.sessions.length, LANE_SESSIONS);
  const kb = Buffer.byteLength(JSON.stringify(v)) / 1024;
  assert.ok(kb <= 40, `payload ${kb.toFixed(1)} KB`);
  assert.ok(ms < 300, `${ms.toFixed(0)} ms`);
  assert.equal(v.detail.profileSessions, 20);
  assert.equal(v.note, "Mô tả, chưa kiểm định");
  for (const k of ["volume", "ratio", "state", "profile", "normal"]) assert.ok(v.labels[k], k);
});

test("hồ sơ p10 ≤ p50 ≤ p90 từ 20 phiên trước; đường luỹ kế kết thúc ở 1; ATC có tỷ trọng và mức thường", () => {
  const v = buildPressureView({ symbol: "FPT", fps: history("HOSE", 40, 4) });
  const d = v.detail;
  for (const p of d.profile.filter(Boolean)) assert.ok(p.p10 <= p.p50 && p.p50 <= p.p90);
  assert.equal(d.profile[17], null);
  assert.equal(d.cumToday[16], 1);
  assert.equal(d.normalSource, "OWN_20");
  assert.ok(d.atc.share > 0 && d.atc.p50 > 0 && d.atc.p90 >= d.atc.p50);
  assert.ok(Number.isInteger(d.flips));
  assert.equal(d.slots[0].state, "AUCTION");
  assert.equal(d.slots[16].state, "AUCTION");
});

test("UPCoM: không có ô khớp định kỳ, không có tỷ trọng ATC; đường cong của sàn dùng khi có", () => {
  const curves = { UPCOM: { exchange: "UPCOM", f: Array.from({ length: 55 }, (_, i) => Math.min(1, i / 54)) } };
  const v = buildPressureView({ symbol: "ABC", fps: history("UPCOM", 30, 5), curves });
  assert.equal(v.detail.atc, null);
  assert.equal(v.detail.slots.some((s) => s?.state === "AUCTION"), false);
  assert.equal(v.detail.normalSource, "EXCHANGE_F");
  assert.equal(v.detail.normal[17], 1);
});

test("thiếu dữ liệu để trống: lệch số sàn > 1% thì không vẽ tỷ lệ; chưa đủ 10 phiên thì không có hồ sơ", () => {
  const all = history("HOSE", 30, 6, { mismatchAt: tradingDatesBack("2026-12-18", 30)[25] });
  const v = buildPressureView({ symbol: "FPT", fps: all });
  const bad = v.sessions[25];
  assert.deepEqual([bad.recon, bad.ratio, bad.buyPress], ["MISMATCH", null, null]);
  assert.ok(v.sessions[24].ratio !== null);
  const few = buildPressureView({ symbol: "FPT", fps: history("HOSE", 8, 7) });
  assert.ok(few.detail.profile.every((p) => p === null));
  assert.equal(few.detail.normal, null);
  assert.ok(few.detail.slots.filter((s) => s && s.state !== "AUCTION").every((s) => s.state === "NA"), "chưa đủ 20 phiên trước");
  const none = buildPressureView({ symbol: "FPT", fps: [] });
  assert.deepEqual([none.detail, none.sessions.length, none.asOf], [null, 0, null]);
});

test("tỷ lệ phiên và tỷ phần luỹ kế", () => {
  const fp = { v: [10, 100, 100, null], d: [null, 50, -10, null], l: [0, 0, 0, 0], total: 210 };
  assert.equal(sessionRatio(fp), 40 / 200);
  assert.deepEqual(cumulativeShares(fp), [0.0476, 0.5238, 1, null]);
  assert.equal(sessionRatio({ v: [10], d: [null], l: [0] }), null);
});

test("dịch vụ: đọc kho, kiểm mã và ngày; cờ tắt route trả 404", async () => {
  const store = createMemoryStore();
  const fps = history("HNX", 25, 8);
  await store.upsertRows("market_flow_daily", fps.map((fp) => ({ symbol: "SHS", trading_date: fp.date, method: fp.method, slots: { s: "fs-1", x: fp.exchange, m: fp.method, t: fp.tick, v: fp.v, d: fp.d, c: fp.c, r: fp.reconRatio } })), "symbol,trading_date");
  const svc = createFlowPressureService({ store });
  const v = await svc.get({ symbol: "shs" });
  assert.equal(v.sessions.length, 25);
  assert.equal(v.detail.layout[0].label, "09:00");
  assert.equal(v.detail.layout[17].phase, "PLO");
  await assert.rejects(svc.get({ symbol: "VNINDEX" }));
  await assert.rejects(svc.get({ symbol: "SHS", date: "18/12" }));
  assert.deepEqual(featureGate({ flowPressure: false }, "flowPressure").status, 404);
  assert.equal(featureGate({ flowPressure: true }, "flowPressure"), null);
  assert.equal(featureGate(undefined, "flowPressure").status, 404, "mặc định tắt");
});
