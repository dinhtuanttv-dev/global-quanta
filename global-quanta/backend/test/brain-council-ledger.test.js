// Hội đồng phương pháp M5 (FEATURE_BRAIN_COUNCIL): sổ chấm MÔ TẢ, gồm cả ca sai. Không gọi AI.
import test from "node:test";
import assert from "node:assert/strict";
import { createVault } from "../src/market/brain/vault.js";
import { buildCouncil } from "../src/market/brain/council/council.js";
import { reading } from "../src/market/brain/council/methods.js";
import { consensusOf, createCouncilLedger, COUNCIL_LEDGER } from "../src/market/brain/council/ledger.js";

const quiet = { warn() {}, info() {}, log() {} };
const days = (n, start = Date.UTC(2026, 10, 2)) => Array.from({ length: n }, (_, i) => new Date(start + i * 864e5).toISOString().slice(0, 10));
const D = days(30);
const bars = (f) => D.map((date, i) => ({ date, close: f(i) }));
const SERIES = { HPG: bars((i) => 100 + i), FPT: bars((i) => 100 - i), VNINDEX: bars(() => 1000) };
const series = async (t) => ({ bars: SERIES[t] ?? [] });
const board = (ticker, asOf, states) => buildCouncil({ ticker, asOf, readings: Object.entries(states).map(([m, s]) => reading(m, { frame: "W", state: s, labelVi: "x" })) });

test("consensusOf: đúng các nhóm của prereg nháp", () => {
  assert.equal(consensusOf(null), "khong-du");
  assert.equal(consensusOf({ W: { up: 3, down: 0 } }), "dong-thuan-len");
  assert.equal(consensusOf({ W: { up: 0, down: 4 } }), "dong-thuan-xuong");
  assert.equal(consensusOf({ W: { up: 3, down: 1 } }), "mau-thuan");
  assert.equal(consensusOf({ W: { up: 2, down: 0 } }), "khac");
});

test("Sổ: tắt → không ghi; một dòng / (phiên, mã); chấm 5 và 20 phiên, ghi cả ca sai hướng", async () => {
  const vault = createVault();
  let on = false;
  const L = createCouncilLedger({ enabled: () => on, getVault: () => vault, series, log: quiet });
  const up = board("HPG", D[0], { wyckoff: "TICH_LUY", elliott: "TANG", weinstein: "TANG" });
  assert.equal(await L.record("HPG", up), null);
  assert.equal(await vault.readJson(COUNCIL_LEDGER, null), null);
  on = true;
  const e = await L.record("HPG", up);
  assert.equal(e.consensus, "dong-thuan-len");
  assert.equal(e.close0, 100);
  assert.equal(await L.record("HPG", up), null, "trùng phiên, mã → bỏ");
  await L.record("FPT", board("FPT", D[0], { wyckoff: "TICH_LUY", elliott: "TANG", weinstein: "TANG" }));
  assert.equal(await L.record("XYZ", board("XYZ", D[0], { wyckoff: "TANG" })), null, "không có giá → bỏ");
  assert.deepEqual(await L.score(), { scored: 4 });
  assert.deepEqual(await L.score(), { scored: 0 }, "mỗi kỳ hạn chấm một lần");
  const s = await L.summary();
  assert.equal(s.entries, 2);
  assert.match(s.label, /Mô tả, không phải kiểm định/);
  const w = s.byMethod.find((m) => m.method === "wyckoff").groups.find((g) => g.state === "TICH_LUY");
  assert.deepEqual(w.h[5], { scored: 2, rightWay: 1, wrongWay: 1, meanExcess: 0 });
  assert.deepEqual(w.h[20], { scored: 2, rightWay: 1, wrongWay: 1, meanExcess: 0 });
  const g = s.byConsensus.find((x) => x.consensus === "dong-thuan-len");
  assert.equal(g.n, 2);
  assert.equal(g.h[5].scored, 2);
});

test("Sổ: chưa đủ 20 phiên → chỉ chấm kỳ 5", async () => {
  const vault = createVault();
  const L = createCouncilLedger({ enabled: () => true, getVault: () => vault, series, log: quiet });
  await L.record("HPG", board("HPG", D[20], { wyckoff: "PHAN_PHOI" }));
  assert.deepEqual(await L.score(), { scored: 1 });
  const x = (await vault.readJson(COUNCIL_LEDGER)).entries[0];
  assert.deepEqual(Object.keys(x.scores), ["5"]);
  assert.equal(x.scores[5].ret, 0.0417);
});

test("Dịch vụ Hội đồng theo lịch: ghi sổ từng mã rồi chấm sau lượt; sổ lỗi không làm hỏng lượt", async () => {
  const { createCouncilService } = await import("../src/market/brain/council/council.js");
  const vault = createVault();
  const calls = [];
  const ledger = { record: async (t, c) => { calls.push(["record", t, c.ticker]); throw new Error("hỏng"); }, score: async () => { calls.push(["score"]); return { scored: 0 }; } };
  const t = Date.UTC(2026, 11, 22, 16 - 7, 25);
  const svc = createCouncilService({ enabled: () => true, getVault: () => vault, now: () => t, owners: () => ["u1"], log: quiet, ledger,
    sources: { watchlists: async () => ({ state: { lists: [{ tickers: ["HPG"] }] } }), decision: async () => ({ portfolio: [] }),
      cycle3d: async () => ({ views: { W: [{ school: "wyckoff", nativeLabel: "acc-C", state: "TICH_LUY", barDate: "2026-12-18", invalidation: null }] } }) } });
  const out = await svc.tick();
  assert.equal(out[0].uid, "u1");
  assert.deepEqual(calls, [["record", "HPG", "HPG"], ["score"]]);
});
