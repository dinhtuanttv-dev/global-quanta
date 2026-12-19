// Pring Insight v2 PI-3a (T-060): hình mô hình cho "Hiện trên chart" — cờ mặc định tắt, tắt = y như PI-1, point-in-time, kịch bản đúng chiều.
import test from "node:test";
import assert from "node:assert/strict";
import { preparePattern } from "../src/market/strategies/pring/index.js";
import { buildPringInsight } from "../src/market/strategies/pring/insight.js";
import { GEOMETRY, insightGeometry, scenarioOf, shapeOf, targetsHitAfter } from "../src/market/strategies/pring/insightGeometry.js";
import { pringInsightDetail } from "../src/market/strategies/pring/insightTask.js";
import { featureGate, readFeatureFlags } from "../src/market/featureFlags.js";

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function series(legs, { vol = () => 1_000_000, noise = 0.004 } = {}) {
  const n = legs[legs.length - 1][0] + 1, out = [];
  for (let i = 0; i < n; i++) {
    let j = 1; while (legs[j][0] < i) j++;
    const [i0, p0] = legs[j - 1], [i1, p1] = legs[j];
    const c = (p0 + ((p1 - p0) * (i - i0)) / (i1 - i0 || 1)) * (1 + noise * Math.sin(i * 1.7)) * 1000;
    const o = i ? out[i - 1].close : c;
    out.push({ date: day(i), open: o, high: Math.max(o, c) * 1.006, low: Math.min(o, c) * 0.994, close: c, volume: vol(i) });
  }
  return out;
}
// Cùng đáy đôi với pringInsight.test.js (engine đã biết xác nhận); thêm đoạn rơi sâu -> bẫy tăng.
const DB = [[0, 100], [40, 120], [100, 80], [115, 92], [130, 80.5], [140, 91], [143, 95], [150, 99]];
const vol = (i) => (i === 141 || i === 142 ? 3_000_000 : i > 120 && i < 140 ? 700_000 : 1_000_000);
const dbBars = (extra = []) => series([...DB, ...extra], { vol });
const geoOf = (bars) => buildPringInsight(preparePattern(bars), { geometry: insightGeometry }).geometry;

test("cờ FEATURE_PRING_INSIGHT_V2 mặc định tắt; bật bằng biến môi trường", () => {
  assert.equal(readFeatureFlags({}).pringInsightV2, false);
  assert.equal(readFeatureFlags({ FEATURE_PRING_INSIGHT_V2: "1" }).pringInsightV2, true);
  assert.equal(featureGate(readFeatureFlags({}), "pringInsightV2").status, 404);
});

test("tắt v2: không có trường geometry; bật: mọi trường khác giữ nguyên từng byte", () => {
  const bars = dbBars([[156, 84], [160, 83]]);
  const off = pringInsightDetail("TST", { bars });
  const on = pringInsightDetail("TST", { bars }, { v2: true });
  assert.ok(off && on);
  assert.equal("geometry" in off, false);
  assert.ok(Array.isArray(on.geometry.patterns));
  const { geometry, ...rest } = on;
  assert.deepEqual(JSON.parse(JSON.stringify(rest)), JSON.parse(JSON.stringify(off)));
  // buildPringInsight không truyền geometry -> không có trường (đường PI-1 y như cũ).
  assert.equal("geometry" in buildPringInsight(preparePattern(bars)), false);
});

test("mô hình đã xác nhận: hình tại phiên xác nhận, vai trò, đầu mút không vượt ngày xác nhận", () => {
  const g = geoOf(dbBars());
  const db = g.patterns.find((p) => p.type === "DOUBLE_BOTTOM" && p.kind === "confirmed");
  assert.ok(db, JSON.stringify(g.patterns.map((p) => [p.kind, p.type])));
  assert.equal(db.dir, "bull");
  assert.equal(db.role, "reversal");
  assert.ok(db.lines.length >= 1 && db.points.length >= 2);
  for (const l of db.lines) assert.ok(l.d0 <= db.confirmDate && l.d1 <= db.confirmDate, `đường vượt ngày xác nhận: ${JSON.stringify(l)}`);
  for (const p of db.points) assert.ok(p.date <= db.confirmDate);
  assert.ok(db.targets[0] > db.breakout.price && db.failLevel < db.breakout.price);
  assert.ok(g.patterns.length <= GEOMETRY.confirmedMax + GEOMETRY.formingMax);
});

test("point-in-time: thêm nến tương lai không đổi hình của mô hình đã xác nhận, chỉ thêm kết cục", () => {
  const a = geoOf(dbBars()).patterns.find((p) => p.type === "DOUBLE_BOTTOM" && p.kind === "confirmed");
  const b = geoOf(dbBars([[156, 84], [160, 83]])).patterns.find((p) => p.key === a.key);
  assert.ok(a && b);
  const strip = ({ outcome, targetsHitAfter, ...x }) => x; // T-063: targetsHitAfter cũng là kết cục phụ thuộc t (test riêng bên dưới)
  assert.deepEqual(strip(b), strip(a));
  assert.equal(b.outcome?.kind, "BULL_TRAP");
  assert.ok(b.outcome.date > b.confirmDate);
});

test("mô hình đang hình thành: có trước trong danh sách, kịch bản đúng chiều (mua: vô hiệu < phá vỡ < mục tiêu)", () => {
  const g = geoOf(series(DB.slice(0, 6), { vol }));
  const f = g.patterns.find((p) => p.kind === "forming" && p.dir === "bull");
  assert.ok(f, JSON.stringify(g.patterns.map((p) => [p.kind, p.type, p.distancePct])));
  assert.equal(g.patterns[0].kind, "forming");
  assert.equal(g.mainKey, g.patterns[0].key);
  assert.equal(f.scenario.trigger, f.levelNow);
  assert.ok(f.scenario.invalidation < f.scenario.trigger && f.scenario.trigger < f.scenario.target, JSON.stringify(f.scenario));
  assert.ok(Math.abs(f.distancePct) <= 8);
  for (const l of f.lines) assert.ok(l.d1 <= g.dataAsOf);
});

test("kịch bản sai chiều (backtest T-060 A3: tam giác quá điểm hội tụ, VD CTR 13/12/2022) -> null, không in câu vô nghĩa", () => {
  // Số thật từ backtest: mua, phá vỡ 42.889, vô hiệu 44.934 (nằm TRÊN phá vỡ).
  assert.equal(scenarioOf({ dir: "bull", levelNow: 42889.25, targets: [103199.27], invalidation: 44934 }), null);
  // Bán: vô hiệu nằm DƯỚI phá vỡ (PLC 09/08/2022).
  assert.equal(scenarioOf({ dir: "bear", levelNow: 24942, targets: [17049.46], invalidation: 24522.57 }), null);
  assert.equal(scenarioOf({ dir: "bull", levelNow: 10, targets: [null], invalidation: 9 }), null);
  assert.deepEqual(scenarioOf({ dir: "bull", levelNow: 10, targets: [12], invalidation: 9 }), { trigger: 10, target: 12, invalidation: 9 });
  assert.deepEqual(scenarioOf({ dir: "bear", levelNow: 10, targets: [8], invalidation: 11 }), { trigger: 10, target: 8, invalidation: 11 });
});

test("mô hình lồng nhau cùng một lần phá vỡ (MBB 23/11/2026: hai Tam giác giảm cùng ngày xác nhận) -> chỉ giữ mô hình rộng nhất", () => {
  const sh = (start) => ({ type: "DESC_TRIANGLE", label: "Tam giác giảm (góc vuông)", dir: "bear", role: "continuation", startDate: start, endDate: "2026-11-05", points: [], lines: [{ name: "x", p0: 1, p1: 1, d0: start, d1: "2026-11-05" }], targets: [1] });
  const hist = { derived: [], confirmed: [
    { key: "DESC_TRIANGLE|2026-05-22|2026-10-09|bear", type: "DESC_TRIANGLE", dir: "bear", date: "2026-11-23", shape: sh("2026-05-22") },
    { key: "DESC_TRIANGLE|2026-09-18|2026-11-05|bear", type: "DESC_TRIANGLE", dir: "bear", date: "2026-11-23", shape: sh("2026-09-18") },
    { key: "SYM_TRIANGLE|2026-07-08|2026-08-27|bear", type: "SYM_TRIANGLE", dir: "bear", date: "2026-09-08", shape: { ...sh("2026-07-08"), type: "SYM_TRIANGLE" } },
  ] };
  const g = insightGeometry({ date: ["2026-12-18"] }, 0, hist, []);
  const desc = g.patterns.filter((p) => p.type === "DESC_TRIANGLE");
  assert.equal(desc.length, 1);
  assert.equal(desc[0].startDate, "2026-05-22");
  assert.equal(g.patterns.length, 2);
});

test("T-063 targetsHitAfter: đạt theo thứ tự, chỉ nến sau phá vỡ và ≤ t, dừng khi đóng cửa qua mức thất bại; point-in-time", () => {
  const date = ["d0", "d1", "d2", "d3", "d4", "d5", "d6"].map((x, i) => `2026-01-0${i + 1}`);
  // phá vỡ ở nến 1; H nến 2 chạm T1 (110), nến 4 chạm T2 và T3 cùng lúc
  const S = { date, H: [100, 105, 111, 108, 135, 140, 150], L: [95, 99, 104, 103, 120, 130, 140], C: [98, 104, 108, 106, 130, 138, 148] };
  const shape = { dir: "bull", breakout: { date: date[1], price: 104 }, targets: [110, 120, 130], failLevel: 97 };
  assert.deepEqual(targetsHitAfter(S, 1, shape), []); // nến phá vỡ không tính
  assert.deepEqual(targetsHitAfter(S, 3, shape), [{ k: 1, date: date[2] }]);
  assert.deepEqual(targetsHitAfter(S, 6, shape), [{ k: 1, date: date[2] }, { k: 2, date: date[4] }, { k: 3, date: date[4] }]);
  // point-in-time: thêm nến tương lai không đổi kết quả tại t cũ
  const S2 = { date: [...date, "2026-01-08"], H: [...S.H, 999], L: [...S.L, 1], C: [...S.C, 500] };
  assert.deepEqual(targetsHitAfter(S2, 3, shape), targetsHitAfter(S, 3, shape));
  // thất bại trước khi chạm: đóng cửa < mức thất bại ở nến 2 -> không tính mục tiêu sau đó
  const F = { ...S, C: [98, 104, 96, 106, 130, 138, 148] };
  assert.deepEqual(targetsHitAfter(F, 6, shape), []);
  // bán: L ≤ mục tiêu
  const B = { date, H: [100, 99, 95, 93, 90, 88, 85], L: [98, 94, 89, 88, 79, 70, 60], C: [99, 95, 90, 89, 80, 72, 62] };
  assert.deepEqual(targetsHitAfter(B, 6, { dir: "bear", breakout: { date: date[1], price: 95 }, targets: [90, 80, 70], failLevel: 101 }).map((x) => x.k), [1, 2, 3]);
  assert.deepEqual(targetsHitAfter(S, 6, { dir: "bull", breakout: null, targets: [1] }), []);
});

test("T-063 shapeOf: mục tiêu tối đa 3, ngày xác nhận, đỉnh tam giác, đường cong", () => {
  const sh = shapeOf({ type: "X", label: "x", dir: "bull", points: [], lines: [], targets: [1, 2, 3, 4], breakout: { date: "2026-01-02", price: 5, confirmDate: "2026-01-03" },
    apexDate: "2026-01-09", curve: { a: 3, N: 10, c0: 1, b1: 2, q: 3, startDate: "2026-01-01" } });
  assert.deepEqual(sh.targets, [1, 2, 3]);
  assert.equal(sh.breakout.confirmDate, "2026-01-03");
  assert.equal(sh.apexDate, "2026-01-09");
  assert.deepEqual(sh.curve, { startDate: "2026-01-01", N: 10, c0: 1, b1: 2, q: 3 });
  const bare = shapeOf({ type: "X", label: "x", dir: "bull" });
  assert.equal(bare.apexDate, null); assert.equal(bare.curve, null); assert.equal(bare.breakout, null);
});
