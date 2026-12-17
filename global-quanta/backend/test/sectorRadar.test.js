// Radar dẫn dắt ngành A-r1 (docs/radar-a): phân vị, tầng ngành / mã, vai trò trụ, đóng góp VN-Index, danh mục ràng buộc,
// sổ ghi tiến, ảnh chụp theo thời điểm, mô phỏng + cổng, khoá băm prereg.
import { test } from "node:test";
import assert from "node:assert/strict";
import { prepareAlpha, factorRows, normalizeRows } from "../src/market/alpha/factors.js";
import { computeRadar, impactMap, quantiles, universeAt } from "../src/market/radar/radarEngine.js";
import { forwardReturns, pickPortfolio, turnover } from "../src/market/radar/radarPortfolio.js";
import { appendRecord, emptyLedger, rebalanceDue, scoreLedger, summarizeLedger } from "../src/market/radar/radarLedger.js";
import { evaluateGates, simulate } from "../src/market/radar/radarSim.js";
import { createRadarService, updatePit } from "../src/market/radar/radarService.js";
import { RADAR_PREREG_HASH, RADAR_KV, RADAR_LEDGER_KV, RADAR_PIT_KV, ROLE, PORTFOLIO } from "../src/market/radar/radarDefs.js";

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function rng(seed) { let x = seed >>> 0; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 2 ** 32; }; }

/**
 * Universe tổng hợp: ngành S1 tăng mạnh (S1A dẫn dắt), S2 đi ngang, S3 giảm; ngành nhỏ S4 (2 mã); 1 mã thanh khoản thấp.
 * Hai "mã sinh đôi": T1 ở S1, T2 ở S3 cùng lợi suất riêng so với ngành.
 */
function fixture({ T = 340, seed = 7 } = {}) {
  const r = rng(seed), seriesOf = new Map(), sectorOf = new Map();
  const drift = { S1: 0.003, S2: 0, S3: -0.002, S4: 0.0005 };
  const add = (ticker, sector, extra = 0, value = 2e10, start = 0) => {
    let c = 20; const bars = [];
    for (let i = start; i < T; i++) {
      c *= Math.exp(drift[sector] + extra + (r() - 0.5) * 0.02);
      bars.push({ date: day(i), close: c, high: c * 1.01, low: c * 0.99, value });
    }
    seriesOf.set(ticker, bars); sectorOf.set(ticker, sector);
  };
  for (const s of ["S1", "S2", "S3"]) for (let k = 0; k < 8; k++) add(`${s}${String.fromCharCode(65 + k)}`, s, s === "S1" && k === 0 ? 0.004 : 0);
  add("S4A", "S4"); add("S4B", "S4");
  add("LOWV", "S2", 0, 1e8);
  add("NEWX", "S2", 0, 2e10, T - 100); // < 252 phiên
  const benchBars = []; let b = 1000;
  for (let i = 0; i < T; i++) { b *= Math.exp(0.0003 + (r() - 0.5) * 0.01); benchBars.push({ date: day(i), close: b }); }
  return { seriesOf, sectorOf, benchBars };
}
const dataOf = (f = fixture()) => prepareAlpha({ seriesOf: f.seriesOf, benchBars: f.benchBars, sectorOf: f.sectorOf });

test("quantiles: hạng trung bình khi bằng nhau, NaN giữ NaN", () => {
  const q = quantiles([3, 1, 2, 2, NaN]);
  assert.deepEqual([q[1], q[2], q[3], q[0]], [12.5, 50, 50, 87.5]);
  assert.ok(Number.isNaN(q[4]));
});

test("universe giống M1: bỏ mã thanh khoản thấp và mã < 252 phiên", () => {
  const data = dataOf(), ce = data.cal.dates.length - 1;
  const u = universeAt(data, ce).map((x) => x.it.ticker);
  assert.ok(!u.includes("LOWV") && !u.includes("NEWX"));
  assert.equal(u.length, 26);
  // đúng tập mã M1 dùng (factorRows cùng điều kiện)
  const m1 = factorRows(data, ce, { withOutcomes: false }).map((r) => r.ticker).sort();
  assert.deepEqual([...u].sort(), m1);
});

test("tầng ngành: S1 mạnh nhất, S3 yếu nhất, S4 (2 mã) MỎNG = 50", () => {
  const data = dataOf(), ce = data.cal.dates.length - 1, rad = computeRadar(data, ce, { withFund: false });
  const S = Object.fromEntries(rad.sectors.map((s) => [s.code, s]));
  assert.ok(S.S1.S > S.S2.S && S.S2.S > S.S3.S, JSON.stringify(rad.sectors.map((s) => [s.code, s.S])));
  assert.equal(S.S4.thin, true); assert.equal(S.S4.S, 50); assert.equal(S.S4.M, null);
  assert.ok(Number.isFinite(S.S1.gap));
});

test("tầng mã: S1A dẫn dắt ngành, hạng 1/8 nội ngành, PERSIST cao; điểm trong 0–100", () => {
  const data = dataOf(), ce = data.cal.dates.length - 1, rad = computeRadar(data, ce, { withFund: false });
  const a = rad.rows.find((x) => x.ticker === "S1A");
  assert.equal(a.rankIn, 1); assert.equal(a.nIn, 8);
  assert.ok(a.P >= 50 && a.qIn >= 75, JSON.stringify(a));
  assert.equal(a.leader, true); assert.deepEqual(a.roles.slice(0, 1), [ROLE.LEADER]);
  for (const r of rad.rows) for (const k of ["A1", "A0", "L", "P", "C", "R", "S"]) assert.ok(r[k] >= 0 && r[k] <= 100, `${r.ticker}.${k}=${r[k]}`);
  assert.deepEqual(rad.rows.map((r) => r.rank), rad.rows.map((_, i) => i + 1));
});

test("M1 mù ngành (sectorRs63 z = 0) còn Radar A1 phân biệt ngành; A0 thì không", () => {
  const data = dataOf(), ce = data.cal.dates.length - 1;
  const rows = normalizeRows(factorRows(data, ce, { withOutcomes: false }));
  // ngành ≥ 3 mã bị trừ trung bình ngành -> 0 (ngành < 3 mã như S4 không trung hoà, đúng mã gốc)
  for (const r of rows.filter((x) => x.sector !== "S4")) assert.ok(Math.abs(r.z[17]) < 1e-9, `${r.ticker} z sectorRs63 = ${r.z[17]}`);
  const rad = computeRadar(data, ce, { withFund: false });
  const mean = (s, k) => { const v = rad.rows.filter((r) => r.sector === s).map((r) => r[k]); return v.reduce((p, q) => p + q, 0) / v.length; };
  assert.ok(mean("S1", "A1") - mean("S3", "A1") > mean("S1", "A0") - mean("S3", "A0"));
  for (const r of rad.rows) assert.ok(Math.abs(0.75 * r.stock + 0.25 * r.S - r.A1) <= 0.1, r.ticker); // làm tròn 1 chữ số
});

test("impactMap: Σ đóng góp 1 phiên = I(t−1)·(vốn hoá t / vốn hoá t−1 − 1); trụ theo quyền số", () => {
  const data = dataOf(), ce = data.cal.dates.length - 1;
  const hose = new Set(["S1A", "S1B", "S2A", "S3A"]), shares = new Map([["S1A", 1e9], ["S1B", 5e8], ["S2A", 5e10], ["S3A", 1e8], ["S2B", 9e9]]);
  const m = impactMap(data, ce, { shares, hose });
  assert.deepEqual([...m.keys()].sort(), [...hose].sort()); // S2B không phải HOSE
  const it = (t) => data.items.find((x) => x.ticker === t);
  const cap = (c) => [...hose].reduce((s, t) => s + shares.get(t) * it(t).c[it(t).pos.get(c)], 0);
  const sum = [...m.values()].reduce((s, x) => s + x.i1, 0);
  assert.ok(Math.abs(sum - data.cal.closes[ce - 1] * (cap(ce) / cap(ce - 1) - 1)) < 1e-6);
  assert.ok(Math.abs([...m.values()].reduce((s, x) => s + x.weight, 0) - 1) < 1e-9);
  const ranks = [...m].sort((a, b) => a[1].rank - b[1].rank).map(([t]) => t);
  assert.equal(ranks[0], "S2A");
  const rad = computeRadar(data, ce, { impactOf: m, withFund: false });
  const s2a = rad.rows.find((r) => r.ticker === "S2A");
  assert.ok(s2a.pillar && s2a.impact.rank === 1);
  assert.ok(s2a.roles.some((x) => x === ROLE.PILLAR || x === ROLE.PILLAR_LEADER));
  if (s2a.impact.i5 < 0) assert.ok(s2a.roles.includes(ROLE.PILLAR_DRAG)); else assert.ok(!s2a.roles.includes(ROLE.PILLAR_DRAG));
  assert.equal(rad.rows.find((r) => r.ticker === "S2C").impact, null);
  // nhãn "Kéo chỉ số, ngành hẹp" chỉ cho trụ (top 10 quyền số), không cho mọi mã HOSE tăng
  for (const r of rad.rows) if (r.roles.includes(ROLE.NARROW_PULL)) assert.equal(r.pillar, true, r.ticker);
  const big = new Map([...m].map(([t, x]) => [t, { ...x, rank: t === "S3A" ? 50 : x.rank, i5: 1 }]));
  const r2 = computeRadar(data, ce, { impactOf: big, withFund: false });
  assert.ok(!r2.rows.find((r) => r.ticker === "S3A").roles.includes(ROLE.NARROW_PULL));
});

test("pickPortfolio: trần 3 mã/ngành, trần trụ, giữ mã cũ trong top 30, thiếu thì tiền mặt", () => {
  const ranked = [];
  for (let i = 0; i < 40; i++) ranked.push({ ticker: `X${i}`, sector: `G${i % 4}` });
  const a = pickPortfolio(ranked, { size: 20 });
  assert.equal(a.picks.length, 12); // 4 ngành × 3
  assert.ok(a.excluded.every((x) => x.reason === "sector"));
  const pil = new Set(["X0", "X1", "X2"]);
  const b = pickPortfolio(ranked, { size: 20, isPillar: (t) => pil.has(t), maxPillars: 1 });
  assert.equal(b.picks.filter((t) => pil.has(t)).length, 1);
  assert.ok(b.excluded.some((x) => x.ticker === "X1" && x.reason === "pillar"));
  const c = pickPortfolio(ranked, { size: 4, perSector: 5, held: ["X25", "X35"] });
  assert.deepEqual(c.picks, ["X25", "X0", "X1", "X2"]); // X25 giữ (top 30), X35 ngoài top 30 -> bỏ
  const none = pickPortfolio(ranked, { size: 4, perSector: 5, maxPillars: null, isPillar: () => true });
  assert.equal(none.picks.length, 4);
});

test("turnover theo tỷ trọng, có tiền mặt", () => {
  assert.equal(turnover(null, ["a", "b"], 4), 0.5);
  assert.equal(turnover(["a", "b", "c", "d"], ["a", "b", "c", "d"], 4), 0);
  assert.equal(turnover(["a", "b", "c", "d"], ["a", "b", "x", "y"], 4), 0.5);
  assert.equal(turnover(["a", "b"], ["a", "b", "c", "d"], 4), 0.5); // 2 mã mới thay tiền mặt
});

test("forwardReturns: null khi lịch chưa đủ; lấy giá cuối có khi mã thiếu phiên cuối", () => {
  const f = fixture(); f.seriesOf.set("S2H", f.seriesOf.get("S2H").slice(0, -5));
  const data = dataOf(f), ce = data.cal.dates.length - 1;
  assert.equal(forwardReturns(data, ce - 10, ["S1A"]), null);
  const r = forwardReturns(data, ce - 25, ["S1A", "S2H"]);
  const it = data.items.find((x) => x.ticker === "S2H");
  assert.ok(Math.abs(r.get("S2H") - Math.log(it.c[it.c.length - 1] / it.c[it.pos.get(ce - 24)])) < 1e-12);
});

test("sổ: ghi theo nhịp 20 phiên, chấm khi đủ kỳ, placebo tất định", () => {
  const data = dataOf(), cal = data.cal, ce = cal.dates.length - 1;
  let L = emptyLedger();
  const rec = (c) => {
    const rad = computeRadar(data, c, { withFund: false });
    return { date: cal.dates[c], A1: FIXED, A0: rad.rows.slice(0, 6).map((r) => r.ticker), mom: rad.rows.slice(6, 12).map((r) => r.ticker), M1: null, universe: rad.rows.map((r) => [r.ticker, r.sector]) };
  };
  const FIXED = ["S1A", "S1B", "S2A", "S2B", "S3A", "S3B"];
  const c0 = ce - 70;
  assert.equal(rebalanceDue(L, cal, c0), true);
  L = appendRecord(L, rec(c0));
  assert.equal(rebalanceDue(L, cal, c0 + 19), false);
  assert.equal(rebalanceDue(L, cal, c0 + 20), true);
  L = appendRecord(L, rec(c0 + 20)); L = appendRecord(L, rec(c0 + 40)); L = appendRecord(L, rec(c0 + 60));
  assert.equal(appendRecord(L, rec(c0 + 60)).records.length, 4);
  const s1 = scoreLedger(L, data, { placeboPaths: 20 }), s2 = scoreLedger(L, data, { placeboPaths: 20 });
  assert.equal(s1.windows.length, 3); assert.equal(s1.pending, 1); // c0+60 + 21 > ce
  assert.deepEqual(s1.windows.map((w) => w.placebo), s2.windows.map((w) => w.placebo));
  assert.equal(s1.windows[0].A1.to, 0.3); // kỳ đầu: 6/20 cổ phiếu
  assert.equal(s1.windows[1].A1.to, 0); // cùng 6 mã -> không đổi
  const sum = summarizeLedger(L, data);
  assert.equal(sum.verdict, "ĐANG GHI"); assert.equal(sum.matured, 3); assert.equal(sum.hash, RADAR_PREREG_HASH);
});

test("mô phỏng + cổng: chạy được, G1 không đạt khi ít kỳ, phase forward cần M1", () => {
  const data = dataOf(fixture({ T: 420 })), ce = data.cal.dates.length - 1;
  const ces = [ce - 140, ce - 120, ce - 100, ce - 80, ce - 60, ce - 40];
  const minNames = 100; // fixture chỉ có 26 mã -> mô phỏng bỏ qua mọi kỳ (đúng prereg G1)
  assert.equal(simulate(data, ces, { placeboPaths: 5 }).windows.length, 0, `cần ≥ ${minNames} mã/kỳ`);
  const fake = Array.from({ length: 10 }, (_, i) => ({ date: day(i * 20), n: 150, regime: "TĂNG", uni: 0.01, placebo: 0.005, icA1: 0.05, icA0: 0.04, A1: { net: 0.02 + (i % 3) * 0.001, to: 0.2 }, A0: { net: 0.015, to: 0.2 }, mom: { net: 0.012, to: 0.3 } }));
  const ev = evaluateGates(fake, { phase: "oos" });
  assert.equal(ev.gates.G1.pass, false); assert.equal(ev.verdict, "KHÔNG ĐẠT");
  assert.equal(ev.gates.G2.pass, true); assert.equal(ev.gates.G6.pass, true);
  assert.equal(ev.gates.G4.pass, true); // oos: chỉ so momentum
  assert.equal(evaluateGates(fake, { phase: "forward" }).gates.G4.pass, false); // forward: thiếu M1 -> không đạt
  assert.equal(ev.diag.byRegime["TĂNG"].conclusive, true);
});

test("updatePit: chỉ thêm, ghi thay đổi ICB từ lần thứ hai", () => {
  let p = updatePit(null, "2026-12-17", { weights: [["VCB", 0.1], ["VIC", 0.09]], sectorOf: new Map([["VCB", "8300"], ["VIC", "8600"]]) });
  assert.equal(p.days.length, 1); assert.equal(p.icbChanges.length, 0);
  p = updatePit(p, "2026-12-17", { weights: [["VCB", 0.2]], sectorOf: new Map([["VCB", "8300"]]) });
  assert.equal(p.days.length, 1); assert.equal(p.days[0].top[0][1], 0.1);
  p = updatePit(p, "2026-12-18", { weights: [["VCB", 0.1]], sectorOf: new Map([["VCB", "8300"], ["VIC", "8700"], ["NEW", "1300"]]) });
  assert.deepEqual(p.icbChanges.map((x) => [x.ticker, x.from, x.to]), [["VIC", "8600", "8700"], ["NEW", null, "1300"]]);
  assert.equal(p.icbSince, "2026-12-17");
});

test("dịch vụ: ghi radar:latest + sổ + pit; ngày không cân bằng giữ danh mục đang nắm", async () => {
  const f = fixture(), kv = new Map();
  const store = {
    getKv: async (k) => (kv.has(k) ? { value: kv.get(k) } : null), setKv: async (k, v) => { kv.set(k, structuredClone(v)); },
    getMarketDailyDates: async () => ["d"], getMarketDailyByDate: async () => [{ symbol: "S1A", exchange: "HOSE" }, { symbol: "S2A", exchange: "HOSE" }],
  };
  kv.set("matrix:shares", { fetchedAt: "x", map: { S1A: 1e9, S2A: 2e9 } });
  const svc = createRadarService({ service: { store }, now: () => 0, log: {} });
  const full = prepareAlpha({ seriesOf: f.seriesOf, benchBars: f.benchBars, sectorOf: f.sectorOf });
  const cut = (n) => { const s = new Map([...f.seriesOf].map(([t, b]) => [t, b.slice(0, b.length - n)])); return prepareAlpha({ seriesOf: s, benchBars: f.benchBars.slice(0, -n), sectorOf: f.sectorOf }); };
  const d1 = await svc.onAlphaBuilt({ data: cut(5), top20Doc: null });
  assert.equal(d1.portfolio.rebalancedToday, true);
  assert.equal(kv.get(RADAR_LEDGER_KV).records.length, 1);
  const d2 = await svc.onAlphaBuilt({ data: full, top20Doc: { dataAsOf: full.cal.dates.at(-1), top20: [{ ticker: "S1A", rank: 1 }], others: [] } });
  assert.equal(d2.portfolio.rebalancedToday, false);
  assert.deepEqual(d2.portfolio.picks, d1.portfolio.picks);
  assert.equal(d2.portfolio.nextRebalanceIn, PORTFOLIO.rebalance - 5);
  assert.equal(kv.get(RADAR_PIT_KV).days.length, 2);
  assert.equal(kv.get(RADAR_KV).dataAsOf, full.cal.dates.at(-1));
  assert.equal(d2.rows.find((r) => r.ticker === "S1A").m1Rank, 1);
  assert.equal(d2.shares.hose, 2);
  assert.equal(d2.label, "Mô tả, chưa kiểm định");
  // lớp mô tả mới: số dẫn dắt theo nhóm vốn hoá, ΔS 5 phiên, tiến triển hạng; danh mục / sổ không đổi theo lớp này
  assert.deepEqual(Object.keys(d2.context.leadersByTier), ["Lớn", "Vừa", "Nhỏ"]);
  assert.ok(d2.sectors.some((s) => typeof s.dS5 === "number"));
  assert.ok(d2.rows.some((r) => typeof r.d5 === "number" && typeof r.d20 === "number"));
});

test("khoá băm prereg A-r1 (đổi luật -> phải viết A-r2)", () => {
  assert.equal(RADAR_PREREG_HASH, "302d03341bc6719e");
});

// ---------------------------------------------------------------- R1 vốn hoá + R2 định hình (mô tả, không đổi A1)
import { sectorRead, TIER_LABEL } from "../src/market/radar/radarEngine.js";
import { describeRows, rsLineAt, sepaShape } from "../src/market/radar/radarDescribe.js";

const capFixture = () => {
  const f = fixture(), mcapOf = new Map();
  [...f.seriesOf.keys()].forEach((t, i) => mcapOf.set(t, [[day(0), (i + 1) * 1e12]]));
  return { f, data: prepareAlpha({ seriesOf: f.seriesOf, benchBars: f.benchBars, sectorOf: f.sectorOf, mcapOf }) };
};

test("vốn hoá: chia 1/3 Lớn/Vừa/Nhỏ theo thời điểm, hạng trong nhóm; A1/A0/hạng KHÔNG đổi khi có vốn hoá", () => {
  const { data } = capFixture(), plain = dataOf(), ce = data.cal.dates.length - 1;
  const a = computeRadar(data, ce, { withFund: false }), b = computeRadar(plain, ce, { withFund: false });
  assert.deepEqual(a.rows.map((r) => [r.ticker, r.A1, r.A0, r.rank]), b.rows.map((r) => [r.ticker, r.A1, r.A0, r.rank]));
  const cnt = (t) => a.rows.filter((r) => r.tier === t).length;
  assert.deepEqual([cnt("Lớn"), cnt("Vừa"), cnt("Nhỏ")], [9, 9, 8]); // 26 mã: i < 8,67 -> 9; i < 17,33 -> 9; còn lại 8
  const big = a.rows.filter((r) => r.tier === "Lớn"), small = a.rows.filter((r) => r.tier === "Nhỏ");
  assert.ok(Math.min(...big.map((r) => r.cap)) > Math.max(...small.map((r) => r.cap)));
  assert.deepEqual([...big].sort((x, y) => x.tierRank - y.tierRank).map((r) => r.tierRank), big.map((_, i) => i + 1));
  for (const r of a.rows) assert.ok(r.qTier >= 0 && r.qTier <= 100 && r.tierN === cnt(r.tier));
  assert.ok(b.rows.every((r) => r.tier === null && r.cap === null)); // không có vốn hoá -> null, không đoán
  assert.equal(TIER_LABEL.L, "Lớn");
});

test("vốn hoá: thiếu MARKETCAP thì dùng số cổ phiếu × giá", () => {
  const data = dataOf(), ce = data.cal.dates.length - 1;
  const a = computeRadar(data, ce, { withFund: false, shares: new Map([["S1A", 1e9]]) });
  const it = data.items.find((x) => x.ticker === "S1A");
  assert.equal(a.rows.find((r) => r.ticker === "S1A").cap, Math.round((1e9 * it.c.at(-1)) / 1e9));
  assert.equal(a.rows.filter((r) => r.cap != null).length, 1);
});

test("RS ngành theo vốn hoá: Σ đóng góp từng mã = RS20 theo vốn hoá; nhãn đọc 4 trường hợp", () => {
  const { data } = capFixture(), ce = data.cal.dates.length - 1, a = computeRadar(data, ce, { withFund: false });
  const s1 = a.sectors.find((s) => s.code === "S1");
  assert.ok(Number.isFinite(s1.rs20cw) && Number.isFinite(s1.rs63cw));
  const rows = a.rows.filter((r) => r.sector === "S1"), tot = rows.reduce((x, r) => x + r.cap, 0);
  const sum = rows.reduce((x, r) => x + (r.cap / tot) * (r.r20 - a.context.vni20), 0);
  assert.ok(Math.abs(sum - s1.rs20cw) < 2e-3, `${sum} vs ${s1.rs20cw}`); // r20 làm tròn 4 chữ số
  assert.ok(s1.pullUp.length <= 2 && s1.pullUp.every(([, v]) => v > 0));
  assert.equal(a.sectors.find((s) => s.code === "S4").read, null); // ngành mỏng không đọc
  assert.deepEqual([sectorRead(0.01, 0.02), sectorRead(-0.01, 0.02), sectorRead(0.01, -0.02), sectorRead(-0.01, -0.02), sectorRead(NaN, 1)],
    ["Rộng", "Trụ kéo", "Mã nhỏ dẫn, trụ đè", "Yếu", null]);
});

test("đường RS: dẫn trước giá khi RS ở đỉnh 250 phiên mà giá còn dưới đỉnh ≥ 3 %; sparkline bắt đầu 100", () => {
  const T = 300, dates = Array.from({ length: T }, (_, i) => day(i));
  // giá: đỉnh 130 ở phiên 150 rồi về 110; VN-Index giảm mạnh hơn -> RS (giá / VNI) lập đỉnh mới cuối kỳ
  const px = dates.map((_, i) => (i <= 150 ? 100 + i * 0.2 : 130 - (i - 150) * (20 / 149)));
  const vni = dates.map((_, i) => (i <= 150 ? 1000 : 1000 - (i - 150) * 3));
  const data = prepareAlpha({ seriesOf: new Map([["X", dates.map((d, i) => ({ date: d, close: px[i], high: px[i], low: px[i], value: 1e10 }))]]), benchBars: dates.map((d, i) => ({ date: d, close: vni[i] })), sectorOf: new Map() });
  const it = data.items[0], e = it.c.length - 1, L = rsLineAt(data, it, e);
  assert.equal(L.rsNewHigh, true); assert.equal(L.rsLeadsPrice, true);
  assert.ok(L.dHi < -0.03);
  assert.equal(L.spark[0], 100); assert.equal(L.spark.length, 21);
  const flat = prepareAlpha({ seriesOf: new Map([["X", dates.map((d, i) => ({ date: d, close: px[i], high: px[i], low: px[i], value: 1e10 }))]]), benchBars: dates.map((d) => ({ date: d, close: 1000 })), sectorOf: new Map() });
  assert.equal(rsLineAt(flat, flat.items[0], e).rsLeadsPrice, false); // VNI đứng yên -> RS theo giá, chưa ở đỉnh
});

test("describeRows: giai đoạn SEPA (≥ 230 phiên), tiến triển hạng dương = lên hạng; không đổi A1", () => {
  const f = fixture(), data = dataOf(f), ce = data.cal.dates.length - 1;
  const rad = computeRadar(data, ce, { withFund: false }), before = rad.rows.map((r) => [r.ticker, r.A1, r.rank]);
  const t0 = rad.rows[0].ticker;
  describeRows(data, ce, rad.rows, { seriesOf: f.seriesOf, rankAt: { d5: new Map([[t0, 4]]), d20: new Map() } });
  assert.deepEqual(rad.rows.map((r) => [r.ticker, r.A1, r.rank]), before);
  assert.equal(rad.rows[0].d5, 3); assert.equal(rad.rows[0].d20, null);
  for (const r of rad.rows) assert.ok([1, 2, 3, 4].includes(r.stage), `${r.ticker} stage ${r.stage}`);
  assert.equal(sepaShape(f.seriesOf.get("S1A").slice(0, 200)), null);
  const nofund = computeRadar(data, ce, { withFund: false });
  describeRows(data, ce, nofund.rows, {});
  assert.ok(nofund.rows.every((r) => r.stage === null && Array.isArray(r.spark)));
});
