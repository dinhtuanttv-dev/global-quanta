// Smart Note v2 N1 — gom mô hình của 5 bộ lọc về một dạng chung (chỉ đọc kết quả, không đổi bộ lọc).
import test from "node:test";
import assert from "node:assert/strict";
import { buildPatternNotes, fromCamslim, fromSepa, narratePrompt, noteFacts, sanitizeClientFacts, sepaTemplate } from "../src/market/strategies/patternNotes.js";

const camslimRow = {
  ticker: "NAB", status: "SETUP", metrics: { score: 80 },
  pattern: { status: "SETUP", leftLipDate: "2025-08-25", cupLowDate: "2026-03-20", rightLipDate: "2026-11-16", handleLowDate: "2026-11-18",
    leftLip: 14416.67, cupLow: 10083.33, rightLip: 13200, handleLow: 12350, pivot: 13250, depthPct: 30.06, handleDepthPct: 6.44, cupBars: 305, handleBars: 7, uShape: true, handleVolDry: false, belowPivotPct: 4.9 },
  plan: { entry: 12600, stop: 12222, target: 15120, riskPct: 3, rr: 6.67, buyZoneTop: 13912.5 },
};
const sepaRow = {
  ticker: "VIC", list: "CẢNH BÁO MUA", plan: { target2r: 290000 },
  pattern: { name: "VCP", detected: true, status: "FORMING", pivot: 251000, baseStart: "2026-09-07", baseEnd: "2026-11-27", baseWeeks: 11.6, depth: 0.223, footprint: "12W 22/8 2T", stopRef: 230000, score: 87.5,
    details: { cac_lan_thu_hep_pct: [22.3, 8.4], KL_giam_dan: true, thu_hep_chi_tiet: [{ ngay_dinh: "2026-09-07", dinh: 265000, ngay_day: "2026-10-20", day: 205800 }, { ngay_dinh: "2026-11-16", dinh: 251000, ngay_day: "2026-11-26", day: 230000 }] }, reasonsFailed: [] },
};
const pring = {
  timeframe: "W", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", familyLabel: "Tam giác", dir: "bull", state: "forming", stateLabel: "Đang hình thành", score: 70,
  startDate: "2025-08-29", endDate: "2026-09-18", width: 54, heightPct: 58.5, levelNow: 13083, invalidation: null, breakout: null, targets: [20736, 32865],
  points: [{ name: "Đỉnh 1", date: "2025-08-29", price: 14400 }, { name: "Đáy 1", date: "2026-03-20", price: 10083 }],
  lines: [{ name: "Biên trên", p0: 14400, p1: 13200, d0: "2025-08-29", d1: "2026-07-10" }], checks: [{ key: "a", label: "Đủ 4 điểm chạm", ok: true }], plan: { entry: 13100, stop: 12218, target: 20736, rr: 2.1 },
};

test("CAN SLIM: 4 điểm cốc tay cầm + pivot + vùng mua; tỷ lệ so với chuẩn O'Neil", () => {
  const m = fromCamslim(camslimRow, "B");
  assert.equal(m.template, "CUP_HANDLE");
  assert.deepEqual(m.points.map((p) => p.label), ["Môi trái", "Đáy cốc", "Môi phải", "Đáy tay cầm"]);
  assert.equal(m.levels.find((l) => l.kind === "pivot").price, 13250);
  assert.deepEqual(m.zones[0], { label: "Vùng mua", from: "2026-11-18", to: null, low: 13250, high: 13912.5 });
  assert.deepEqual(m.ratios.filter((r) => r.ok !== null).map((r) => [r.label, r.ok]), [["Độ sâu cốc", true], ["Độ sâu tay cầm", true], ["Độ dài cốc", true], ["Độ dài tay cầm", true]]);
  assert.equal(m.evidence, "B");
});

test("SEPA VCP: đỉnh / đáy từng lần thu hẹp, biên độ nhỏ dần, hộp nền; dòng LOẠI bị bỏ; tên mô hình -> khuôn mẫu", () => {
  const m = fromSepa(sepaRow, null);
  assert.equal(m.template, "VCP");
  assert.deepEqual(m.points.map((p) => p.label), ["Đỉnh T1", "Đáy T1", "Đỉnh T2", "Đáy T2"]);
  assert.deepEqual(m.zones[0], { label: "Nền giá", from: "2026-09-07", to: "2026-11-27", low: 205800, high: 265000 });
  assert.equal(m.checks.find((c) => c.label === "Biên độ thu hẹp dần").ok, true);
  assert.equal(fromSepa({ ...sepaRow, list: "LOẠI" }), null);
  assert.deepEqual(["VCP", "Nền phẳng", "Cốc–tay cầm", "3-C", "Low cheat", "Tấn công tổng lực (cờ cao)", "Nền giá đầu tiên (mới niêm yết)"].map(sepaTemplate),
    ["VCP", "FLAT_BASE", "CUP_HANDLE", "THREE_C", "THREE_C", "HIGH_TIGHT_FLAG", "BASE_BOX"]);
});

test("gom theo mã: Pring trước (điểm cao), rồi CAN SLIM / SEPA / Base / Hợp lưu; danh sách bộ lọc đang phát hiện", () => {
  const docs = {
    camslim: { evidence: { label: "B" }, results: [camslimRow] }, sepa: { results: [sepaRow] },
    "base-breakout": { results: [{ ticker: "NAB", status: "BREAKOUT", base: { fromDate: "2026-11-12", toDate: "2026-11-26", high: 13300, low: 12900 }, checks: { tightBase: true, breakout: true }, plan: { entry: 13350, stop: 12900, target: 14600, rr: 3 } }] },
    convergence: { results: [{ ticker: "NAB", side: "buy", status: "WATCH", grade: "A", date: "2026-11-27", metrics: { score: 70 }, zone: { low: 12550, high: 12625, sources: ["Creek", "POC 60 phiên"], distancePct: 0.12 },
      wyckoff: { phase: "markup", rangeHigh: 13100, rangeLow: 11000, rangeStartDate: "2026-07-14", rangeEndDate: "2026-10-26" }, components: [{ key: "k", label: "Wyckoff", ok: true, value: "Creek" }], plan: { entry: 12600, stop: 10890, target: 16020, rr: 2 } }] },
  };
  const detail = { dataAsOf: "2026-11-27", priceBasis: "ADJUSTED", evidence: { label: "EXPERIMENTAL" }, daily: [{ ...pring, timeframe: "D", score: 40 }], weekly: [pring], bars: { daily: [["2026-11-27", 1, 1, 1, 1, 1]], weekly: [] } };
  const n = buildPatternNotes("nab", { detail, docs });
  assert.equal(n.symbol, "NAB");
  assert.deepEqual(n.models.map((m) => `${m.source}:${m.template}:${m.timeframe}`), ["patterns:SYM_TRIANGLE:W", "patterns:SYM_TRIANGLE:D", "camslim:CUP_HANDLE:D", "base-breakout:BASE_BOX:D", "convergence:WYCKOFF_ACC:D"]);
  assert.deepEqual(n.hits.map((h) => [h.source, h.count]), [["patterns", 2], ["camslim", 1], ["base-breakout", 1], ["convergence", 1]]);
  const conv = n.models.at(-1);
  assert.equal(conv.zones.length, 2); assert.equal(conv.checks[0].label, "Wyckoff: Creek");
  assert.equal(n.models[0].evidence, "EXPERIMENTAL");
  assert.equal(buildPatternNotes("XYZ", { docs }).models.length, 0);
});

test("tóm tắt AI: dữ kiện chỉ từ số đã tính; dữ kiện giao diện làm sạch (≤ 12 dòng, ≤ 240 ký tự, bỏ ký tự điều khiển)", () => {
  const n = buildPatternNotes("NAB", { docs: { camslim: { evidence: { label: "B" }, results: [camslimRow] } } });
  const facts = noteFacts(n);
  assert.match(facts[0], /CAMSLIM Cup & Handle \(B\): Cốc tay cầm, khung ngày.*Pivot \(điểm mua\) 13\.250/);
  const clean = sanitizeClientFacts(["RSI 35\u0007", 5, "x".repeat(500), ...Array(20).fill("a")]);
  assert.equal(clean.length, 12); assert.equal(clean[0], "RSI 35"); assert.equal(clean[1].length, 240);
  assert.match(narratePrompt("NAB", facts, clean.slice(0, 1)), /đúng 3 câu[\s\S]*KHÔNG khuyến nghị/);
});

test("CH0: CAN SLIM v2 -> Smart Note đủ 6 điểm, kênh tay cầm, mức thất bại, chuẩn khớp engine, checklist + hình học cup", async () => {
  const { prepareCs, scanCanSlimV2 } = await import("../src/market/strategies/canSlimV2.js");
  const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
  const closes = [];
  for (let i = 0; i < 160; i++) closes.push(100_000 + (40_000 * i) / 159);
  for (let i = 1; i <= 120; i++) closes.push(140_000 - 35_000 * Math.sin((Math.PI * i) / 120) - (i === 120 ? 1_000 : 0));
  for (let i = 1; i <= 10; i++) closes.push(139_000 - 8_000 * Math.sin((Math.PI * i) / 11));
  closes.push(141_000);
  const bars = closes.map((c, i) => ({ date: day(i), open: c, high: c * 1.002, low: c * 0.998, close: c, volume: i === closes.length - 1 ? 3e6 : i > 280 ? 6e5 : 1e6 }));
  assert.ok(prepareCs(bars).n >= 260);
  const r = scanCanSlimV2(bars, {});
  assert.equal(r.status, "BREAKOUT");
  const m = fromCamslim({ ticker: "XYZ", ...r }, "EXPERIMENTAL");
  assert.deepEqual(m.points.map((p) => p.label), ["Đáy trước đà tăng", "Môi trái", "Đáy cốc", "Môi phải", "Đáy tay cầm", "Phá vỡ"]);
  assert.equal(m.lines.length, 2);
  assert.ok(m.levels.some((l) => l.kind === "invalid" && /tay cầm/.test(l.label)));
  assert.equal(m.ratios.find((x) => x.label === "Độ sâu cốc").norm, "12–40% (chuẩn 15–35%)");
  assert.equal(m.ratios.find((x) => x.label === "Độ sâu tay cầm").norm, "≤ 15% (chuẩn ≤ 12%)");
  assert.equal(m.checks.length, 10);
  assert.equal(m.cup.engine, "cup-handle-2.1.0");
  assert.equal(m.statusLabel, "Phá vỡ pivot kèm KL ≥ 1,5× TB50");
  assert.equal(m.window.from, m.cup.priorLow.date);
  assert.equal(r.v1Status, "BREAKOUT");
});

test("T-231 S3: fromPring chỉ thêm `role` khi FEATURE_PSV2_EW bật (tắt: y như main)", async () => {
  const { fromPring } = await import("../src/market/strategies/patternNotes.js");
  const p = { timeframe: "D", type: "RISING_WEDGE", label: "Nêm tăng", familyLabel: "Nêm", dir: "bear", role: "reversal", state: "FORMING", stateLabel: "Đang hình thành", score: 50, startDate: "2020-01-01", endDate: "2020-02-01", points: [], lines: [], targets: [], checks: [] };
  const prev = process.env.FEATURE_PSV2_EW;
  try {
    delete process.env.FEATURE_PSV2_EW;
    assert.equal("role" in fromPring(p, null), false);
    process.env.FEATURE_PSV2_EW = "1";
    assert.equal(fromPring(p, null).role, "reversal");
  } finally {
    if (prev == null) delete process.env.FEATURE_PSV2_EW; else process.env.FEATURE_PSV2_EW = prev;
  }
});
