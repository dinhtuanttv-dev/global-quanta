// Vùng giá ngành SZ-v1 (T-262): khớp bản kiểm Python từng phiên, không nhìn trước, công tắc tắt thì không ghi gì.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { breadthSeries, buildSectorZones, buildZonesDoc, evidenceLevel, forwardCounts, SECTOR_ZONES_KV, zoneMachine, zSeries } from "../src/market/sectors/zones.js";
import { createSectorJobs } from "../src/market/sectors/sectorJobs.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";

const G = JSON.parse(fs.readFileSync(new URL("./fixtures/sector-zones-golden.json", import.meta.url), "utf8"));
const day = (i) => new Date(Date.UTC(2020, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);

test("khớp bản kiểm Python: z, trạng thái từng phiên và mọi lần mở vùng", () => {
  const z = zSeries(G.close);
  G.z.forEach((v, t) => (v == null ? assert.equal(z[t], null, `t=${t}`) : assert.ok(Math.abs(z[t] - v) < 1e-5, `t=${t}: ${z[t]} vs ${v}`)));
  const { states, opens } = zoneMachine(z, G.b);
  assert.deepEqual(states.map((s) => s ?? 9), G.states);
  assert.deepEqual(opens.map((o) => [o.t, o.kind]), G.opens);
  assert.ok(new Set(G.states).size === 4, "bộ mẫu phải có đủ mua, tránh, ngoài vùng, thiếu dữ liệu");
});

test("luật đóng: vùng mua đóng khi z < 0 hoặc đủ 40 phiên; vùng tránh đóng khi độ rộng > 60%", () => {
  const n = 60, flat = new Array(n).fill(0.5);
  const z = [1, 1.6, ...new Array(n - 2).fill(1)];
  const a = zoneMachine(z, flat).states;
  assert.equal(a[1], 1); assert.equal(a[40], 1); assert.equal(a[41], 0, "hết hạn sau 40 phiên");
  assert.deepEqual(zoneMachine([1, 1.6, 0.5, -0.1], [0.5, 0.5, 0.5, 0.5]).states, [null, 1, 1, 0]);
  assert.deepEqual(zoneMachine([-1, -1, -1, -1], [0.4, 0.3, 0.6, 0.61]).states, [null, -1, -1, 0]);
  assert.deepEqual(zoneMachine([0.5, 0.5, 0.5], [0.4, 0.2, 0.2]).states, [null, 0, 0], "độ rộng rơi mà z ≥ 0 thì không mở vùng tránh");
});

const mk = (n, k) => ({ ticker: `M${k}`, bars: Array.from({ length: n }, (_, i) => ({ date: day(i), close: 50 + 10 * Math.sin(i / 25 + k * 0.2) + i * 0.01, volume: 1e5, value: 5e9 })) });

test("độ rộng: < 3 mã đủ thanh khoản thì trống, không tự điền; không nhìn trước", () => {
  const dates = Array.from({ length: 300 }, (_, i) => day(i));
  const M = [0, 1, 2].map((k) => mk(300, k));
  assert.ok(breadthSeries(M.slice(0, 2), dates).every((x) => x === null));
  const thin = { ...M[2], bars: M[2].bars.map((b) => ({ ...b, value: 1e7 })) };
  assert.ok(breadthSeries([M[0], M[1], thin], dates).every((x) => x === null), "mã dưới 300 triệu không được đếm");
  const b = breadthSeries(M, dates);
  assert.equal(b[58], null); assert.ok(b[59] >= 0 && b[59] <= 1);
  const ma = (m, i) => m.bars.slice(i - 49, i + 1).reduce((a, x) => a + x.close, 0) / 50;
  assert.equal(b[200], M.filter((m) => m.bars[200].close > ma(m, 200)).length / 3);
  const later = M.map((m) => ({ ...m, bars: m.bars.map((x, i) => (i > 200 ? { ...x, close: x.close * 3 } : x)) }));
  assert.deepEqual(breadthSeries(later, dates).slice(0, 201), b.slice(0, 201));
  const series = M[0].bars.map(({ date, close }) => ({ date, close })), cut = buildSectorZones({ series: series.slice(0, 201), members: M }), full = buildSectorZones({ series, members: M });
  assert.deepEqual(full.zones.filter((x) => x.from <= day(200)).map((x) => [x.kind, x.from]), cut.zones.map((x) => [x.kind, x.from]), "vùng đã mở không đổi khi có thêm phiên");
});

test("tỷ lệ của rổ dự án: vào ở phiên kế tiếp, 20 phiên sau; lần mở chưa đủ 20 phiên không được đếm", () => {
  const closes = Array.from({ length: 30 }, (_, i) => 100 + i), z = closes.map(() => 1);
  assert.deepEqual(forwardCounts(closes, z, [2, 25]), { buy: { n: 1, up: 1 }, all: { n: 9, up: 9 } });
  assert.deepEqual(forwardCounts(closes.map((x) => -x + 200), z, [2]).buy, { n: 1, up: 0 });
});

test("mức bằng chứng: rổ < 3 mã, Viễn thông, Truyền thông không in tỷ lệ; Bán lẻ, Du lịch, Bảo hiểm ít dữ liệu", () => {
  assert.equal(evidenceLevel("8300", 20), "pooled"); assert.equal(evidenceLevel("8300", 2), "none");
  for (const c of ["6500", "5500"]) assert.equal(evidenceLevel(c, 9), "none");
  for (const c of ["5300", "5700", "8500"]) assert.equal(evidenceLevel(c, 9), "low");
});

test("tài liệu KV chỉ có ngành cấp 2 đủ mã; số gộp ghi rõ là rổ dự án và khoảng ngày", () => {
  const M = [0, 1, 2].map((k) => mk(700, k)), universe = M.map((m) => ({ ticker: m.ticker })), seriesOf = new Map(M.map((m) => [m.ticker, m.bars]));
  const icb = { symbols: Object.fromEntries(M.map((m) => [m.ticker, { l2: "8300", l3: "8350" }])) };
  const index = M[0].bars.slice(60).map((b) => [b.date, b.close, 3]);
  const doc = buildZonesDoc({ universe, icb, seriesOf, now: () => 0, history: { dataAsOf: day(699), sectors: { 8300: { code: "8300", level: 2, name: "Ngân hàng", index }, 8350: { code: "8350", level: 3, name: "Ngân hàng", index }, 6500: { code: "6500", level: 2, name: "Viễn thông", index } } } });
  assert.deepEqual(Object.keys(doc.sectors), ["8300"]);
  const s = doc.sectors["8300"];
  assert.equal(s.series.length, index.length); assert.ok(s.zones.some((x) => x.kind === "buy")); assert.equal(s.stats, undefined);
  assert.ok(s.zones.filter((x) => x.to === null).length <= 1);
  assert.deepEqual([doc.own.basket, doc.own.from, doc.own.to, doc.own.sectors], ["project", day(60), day(699), 1]);
  assert.ok(doc.own.n > 0 && doc.own.up >= 0 && doc.own.up <= 1);
});

test("FEATURE_SECTOR_ZONES: mặc định tắt, route báo 404; job chỉ nhận zones khi bật", () => {
  assert.equal(readFeatureFlags({}).sectorZones, false);
  assert.equal(readFeatureFlags({ FEATURE_SECTOR_ZONES: "1" }).sectorZones, true);
  assert.equal(featureGate(readFeatureFlags({}), "sectorZones").status, 404);
  const rt = fs.readFileSync(new URL("../src/market/runtime.js", import.meta.url), "utf8"), mk2 = fs.readFileSync(new URL("../src/routes/market.js", import.meta.url), "utf8");
  assert.match(rt, /createSectorJobs\(\{[^}]*zones: features\.sectorZones/);
  assert.equal((mk2.match(/gated\(res, rt, "sectorZones"\)/g) ?? []).length, 1);
});

test("job buildSectorRotation: tắt thì ghi đúng 3 KV như main; bật thì thêm sectors:zones", async () => {
  // lịch phiên thứ Hai đến thứ Sáu, giá điều chỉnh qua taSeries giả
  const D = []; for (let i = 0; D.length < 700; i++) { const w = new Date(`${day(i)}T00:00:00Z`).getUTCDay(); if (w && w < 6) D.push(day(i)); }
  const bars = (k) => D.map((date, i) => ({ date, open: 50, high: 60, low: 40, close: 50 + 10 * Math.sin(i / 25 + k * 0.2) + i * 0.01, volume: 1e5, value: 5e9 }));
  const universe = { universe: ["VAA", "VAB", "VAC"].map((ticker) => ({ ticker })), seriesOf: new Map(["VAA", "VAB", "VAC"].map((t, k) => [t, bars(k)])), benchBars: bars(9), skipped: [], viaTaSeries: 0 };
  const icb = { updatedAt: new Date(0).toISOString(), symbols: Object.fromEntries(["VAA", "VAB", "VAC"].map((t) => [t, { l1: "8000", l2: "8300" }])), levels: { 1: [], 2: [{ code: "8300", name: "Ngân hàng", parent: "8000", count: 3 }], 3: [] } };
  for (const zones of [false, true]) {
    const kv = new Map([["sectors:icb", { value: icb }]]), wrote = [];
    const store = { getKv: async (k) => kv.get(k) ?? (/icb/i.test(k) ? { value: icb } : null), setKv: async (k, v) => { wrote.push(k); kv.set(k, { value: v }); } };
    const jobs = createSectorJobs({ service: { store }, corporateActions: null, zones, now: () => 0, loadUniverse: async () => universe });
    await jobs.buildSectorRotation();
    assert.deepEqual(wrote, ["sectors:rrg", "sectors:rrg:history", "sectors:ladder", ...(zones ? [SECTOR_ZONES_KV] : [])]);
    if (zones) assert.ok(kv.get(SECTOR_ZONES_KV).value.sectors["8300"].zones.length > 0);
  }
});
