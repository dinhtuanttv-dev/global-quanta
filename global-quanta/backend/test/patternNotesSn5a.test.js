// SN5-A (16/12/2026, docs/smartnote-coverage): Smart Note phải lấy ĐÚNG các mức / hình mà bảng chi tiết của bộ lọc vẽ.
// Mỗi ca dưới đây lỗi trên pattern-notes-1.0.0 (kiểm bằng cách chạy với bản cũ của patternNotes.js).
import test from "node:test";
import assert from "node:assert/strict";
import { buildPatternNotes, fromBaseBreakout, fromConvergence, fromSepa } from "../src/market/strategies/patternNotes.js";

const pr = (o) => ({ type: "DOUBLE_BOTTOM", label: "Đáy đôi", dir: "bull", state: "FORMING", stateLabel: "", score: 50, startDate: "2026-01-05", endDate: "2026-06-01",
  points: [], lines: [], targets: [], checks: [], timeframe: "D", ...o });

test("Pring: tối đa 6 mô hình (3 Ngày + 3 Tuần như bảng), xếp theo trạng thái như Pattern Scanner — không theo điểm", () => {
  const detail = {
    dataAsOf: "2026-12-15", priceBasis: "ADJUSTED_CUMULATIVE", evidence: { label: "EXPERIMENTAL" },
    daily: [pr({ type: "A", state: "FAILED", score: 95 }), pr({ type: "B", state: "FAILED", score: 90 }), pr({ type: "C", state: "BREAKOUT", score: 40, breakoutDate: "2026-12-10" })],
    weekly: [pr({ type: "D", timeframe: "W", state: "FAILED", score: 99 }), pr({ type: "E", timeframe: "W", state: "FAILED", score: 98 }), pr({ type: "F", timeframe: "W", state: "FORMING", score: 30 })],
  };
  const n = buildPatternNotes("ABC", { detail });
  assert.equal(n.models.length, 6, "đủ 6 mô hình như bảng");
  assert.equal(n.models[0].template, "C", "mô hình đang hiệu lực (BREAKOUT) đứng đầu dù điểm thấp nhất");
  assert.equal(n.models[1].template, "F", "đang hình thành đứng trước thất bại");
});

test("Base Breakout: đủ mức như PatternSketch — pivot, cắt lỗ, mục tiêu của kế hoạch, POC + VAH; kế hoạch dự phòng; ngưỡng nền 8%", () => {
  const row = { ticker: "ABC", status: "BREAKOUT", date: "2026-12-15", metrics: { score: 70, basePivot: 53100, vp: { poc: 47910, vah: 50640, val: 47700 },
    plan: { entry: 53400, stop: 51044, target: 58112, rr: 2 } }, base: { fromDate: "2026-12-01", toDate: "2026-12-14", high: 53100, low: 49850 }, checks: {} };
  const m = fromBaseBreakout(row, null);
  const lv = Object.fromEntries(m.levels.map((l) => [l.label, l.price]));
  assert.equal(lv["POC 60 phiên"], 47910);
  assert.equal(lv["VAH 60 phiên"], 50640);
  assert.equal(lv["Cắt lỗ"], 51044, "không có plan -> dùng metrics.plan như bảng");
  assert.equal(lv["Mục tiêu"], 58112);
  assert.equal(m.ratios[0].norm, "≤ 8%", "khớp baseMaxPct 0.08 của baseBreakout.cjs");
  assert.deepEqual(m.points.map((p) => [p.label, p.date]), [["Phá vỡ", "2026-12-15"]]);
  assert.equal(m.connect, false);
});

test("SEPA VCP: mỗi nhịp là một đoạn riêng, vùng mua pivot → +5%, dừng lỗ của kế hoạch (không phải stopRef), 2R + 3R, phá vỡ", () => {
  const row = { ticker: "ABC", list: "CẢNH BÁO MUA", plan: { entry: 100.5, stop: 96, stopPct: 0.045, target2r: 108, target3r: 112 },
    pattern: { name: "VCP", detected: true, status: "BREAKOUT", pivot: 100, baseStart: "2026-09-01", baseEnd: "2026-11-20", baseWeeks: 11, depth: 0.2, stopRef: 94, score: 80,
      breakout: { ngay_pha_vo: "2026-11-25", KL_pha_vo_x_TB50: 1.8 },
      details: { cac_lan_thu_hep_pct: [20, 8], thu_hep_chi_tiet: [{ ngay_dinh: "2026-09-01", dinh: 110, ngay_day: "2026-10-01", day: 88 }, { ngay_dinh: "2026-10-20", dinh: 101, ngay_day: "2026-11-05", day: 93 }] } } };
  const m = fromSepa(row, null);
  assert.equal(m.connect, false, "không nối đáy T1 với đỉnh T2");
  assert.deepEqual(m.lines.map((l) => [l.a.date, l.a.price, l.b.date, l.b.price]), [["2026-09-01", 110, "2026-10-01", 88], ["2026-10-20", 101, "2026-11-05", 93]]);
  assert.deepEqual(m.lines.map((l) => l.label), ["T1 −20%", "T2 −8%"]);
  const buy = m.zones.find((z) => z.label.startsWith("Vùng mua"));
  assert.deepEqual([buy.low, buy.high], [100, 105]);
  const stop = m.levels.find((l) => l.kind === "stop");
  assert.equal(stop.price, 96, "bảng SEPA dùng plan.stop");
  assert.deepEqual(m.levels.filter((l) => l.kind === "target").map((l) => l.price), [108, 112]);
  assert.ok(m.points.some((p) => p.label === "Phá vỡ" && p.date === "2026-11-25"));
});

test("Hợp lưu: vùng hợp lưu kéo từ ĐẦU khung Wyckoff, biên nới ±0,3% như WyckoffSketch; biên range là mức", () => {
  const row = { ticker: "ABC", side: "buy", status: "WATCH", grade: "B", date: "2026-12-15", metrics: { score: 60 },
    zone: { low: 99, high: 101, sources: ["Spring"], distancePct: 1 }, wyckoff: { phase: "spring", rangeHigh: 120, rangeLow: 98, rangeStartDate: "2026-06-01", rangeEndDate: "2026-12-10" } };
  const m = fromConvergence(row, null);
  const z = m.zones.find((x) => x.label.startsWith("Vùng hợp lưu"));
  assert.equal(z.from, "2026-06-01");
  assert.deepEqual([z.low, z.high], [98.7, 101.3]);
  assert.deepEqual(m.levels.filter((l) => l.kind === "ref").map((l) => l.price), [120, 98]);
});

test("Dữ liệu KV hỏng ở một nguồn không làm hỏng cả tài liệu; mỗi mô hình mang ngày quét + cơ sở giá riêng, cờ cũ", () => {
  const docs = {
    camslim: { results: [{ ticker: "ABC", status: "SETUP", metrics: {}, pattern: { leftLipDate: "2026-01-01", cup: {} } }] },
    sepa: { dataAsOf: "2026-12-12", results: [{ ticker: "ABC", date: "2026-12-12", priceBasis: "NOMINAL_UNADJUSTED", list: "THEO DÕI", plan: {},
      pattern: { name: "Nền phẳng", detected: true, pivot: 50, baseStart: "2026-11-01", baseEnd: "2026-12-01", depth: 0.1 } }] },
  };
  const n = buildPatternNotes("ABC", { detail: { dataAsOf: "2026-12-15", priceBasis: "ADJUSTED_CUMULATIVE", daily: [], weekly: [] }, docs });
  assert.deepEqual(n.models.map((m) => m.source), ["sepa"]);
  assert.equal(n.warnings.length, 1);
  assert.match(n.warnings[0], /CAMSLIM/);
  const s = n.models[0];
  assert.deepEqual([s.asOf, s.priceBasis, s.stale], ["2026-12-12", "NOMINAL_UNADJUSTED", true]);
});

test("ID duy nhất: hai Pring cùng khung + loại + ngày đầu không ghi đè nhau; mô hình đầu giữ khoá cũ", () => {
  const detail = { dataAsOf: "2026-12-15", daily: [pr({ endDate: "2026-06-01" }), pr({ endDate: "2026-07-01" })], weekly: [] };
  const ids = buildPatternNotes("ABC", { detail }).models.map((m) => m.id);
  assert.equal(new Set(ids).size, 2);
  assert.ok(ids.includes("patterns:D:DOUBLE_BOTTOM:2026-01-05"));
});
