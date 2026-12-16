import test from "node:test";
import assert from "node:assert/strict";
import { CH, CUP_STATUS_LABEL, detectCupHandleV2, detectFormingCup, scanCupHandleV2 } from "../src/market/strategies/cupHandleV2.js";
import { detectCupHandleV1, prepareCs } from "../src/market/strategies/canSlimV2.js";

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const bar = (i, c, volume) => ({ date: day(i), open: c, high: c * 1.002, low: c * 0.998, close: c, volume });

/** Đà tăng 100 phiên (100k→140k), cốc 120 phiên sâu 25% (`shape`), tay cầm 10 phiên, rồi các giá `tail`. */
function cupBars({ tail = [141_000], tailVolume = 3_000_000, shape = "u", handle = "down", start = 100_000, pre = [] } = {}) {
  const closes = [...pre];
  for (let i = 0; i < 100; i++) closes.push(start + ((140_000 - start) * i) / 99);
  for (let i = 1; i <= 120; i++) {
    const x = i / 120;
    // "flat": cạnh trái rơi nhanh (1/6 thời gian), đáy phẳng dài, đáy thấp nhất ở giữa, cạnh phải lên chậm (1/3) — dạng VPL 12/2026.
    const dip = shape === "u" ? Math.sin(Math.PI * x) : shape === "flat" ? (x < 1 / 6 ? x * 6 : x > 2 / 3 ? (1 - x) * 3 : 1) : 1 - Math.abs(2 * x - 1);
    closes.push(140_000 - 35_000 * dip - (i === 120 ? 1_000 : 0) - (shape === "flat" && i === 60 ? 500 : 0));
  }
  for (let i = 1; i <= 10; i++) closes.push(handle === "down" ? 139_000 - 8_000 * Math.sin((Math.PI * i) / 11) : 132_000 + 600 * i);
  const nBase = closes.length;
  closes.push(...tail);
  return closes.map((c, i) => bar(i, c, i >= nBase ? tailVolume : i > nBase - 11 ? 600_000 : 1_000_000));
}
const last = (bars) => bars.length - 1;

test("phá vỡ bắt buộc KL ≥ 1,5× TB50: đủ KL -> BREAKOUT, thiếu KL -> WEAK_BREAKOUT (backtest bỏ qua)", () => {
  const ok = prepareCs(cupBars());
  assert.equal(detectCupHandleV2(ok, ok.n - 1)?.status, "BREAKOUT");
  const weak = prepareCs(cupBars({ tailVolume: 1_200_000 }));
  assert.equal(detectCupHandleV2(weak, weak.n - 1)?.status, "WEAK_BREAKOUT");
  assert.equal(detectCupHandleV2(weak, weak.n - 1, { breakoutOnly: true }), null);
  assert.equal(detectCupHandleV2(ok, ok.n - 1, { breakoutOnly: true })?.status, "BREAKOUT");
});

test("đáy chữ V bị loại (v1 vẫn nhận) — điều kiện đáy tròn", () => {
  const S = prepareCs(cupBars({ shape: "v" }));
  assert.ok(detectCupHandleV1(S, S.n - 1), "v1 nhận cốc chữ V");
  assert.equal(detectCupHandleV2(S, S.n - 1), null);
});

test("tay cầm dốc lên (nêm lên) bị loại", () => {
  const S = prepareCs(cupBars({ handle: "up", tail: [139_500] }));
  assert.equal(detectCupHandleV2(S, S.n - 1), null);
});

test("đà tăng trước < 30% bị loại", () => {
  const S = prepareCs(cupBars({ start: 115_000 })); // 115k → 140k = +21,7%
  assert.equal(detectCupHandleV2(S, S.n - 1), null);
});

test("môi trái: bỏ đỉnh cũ quá xa / quá sâu, chọn đỉnh gần hơn hợp lệ (v1 không nhận)", () => {
  const pre = Array.from({ length: 60 }, (_, i) => 200_000 - (100_000 * i) / 59); // đỉnh 200k rồi rơi về 100k
  const S = prepareCs(cupBars({ pre }));
  assert.equal(detectCupHandleV1(S, S.n - 1), null, "v1 chọn đỉnh 200k → cốc sâu 47% → loại");
  const p = detectCupHandleV2(S, S.n - 1);
  assert.equal(p?.status, "BREAKOUT");
  assert.ok(p.leftLip < 141_000 && p.depthPct > 20 && p.depthPct < 30, `môi trái ${p.leftLip}, sâu ${p.depthPct}`);
});

test("hình học đủ để vẽ: 4 giai đoạn, đường cốc qua 3 điểm, kênh tay cầm, pivot + 1 bước giá, KL từng đoạn, độ chuẩn mẫu", () => {
  const S = prepareCs(cupBars());
  const p = detectCupHandleV2(S, S.n - 1), g = p.cup;
  assert.equal(g.engine, "cup-handle-2.1.0");
  assert.deepEqual(g.stages.map((s) => s.n), [1, 2, 3, 4]);
  assert.ok(Math.abs(g.setupGainPct - 40.4) < 1.5, `đà tăng trước ${g.setupGainPct}`);
  assert.equal(g.curve[0].date, g.leftLip.date);
  assert.equal(g.curve.at(-1).date, g.rightLip.date);
  assert.ok(g.curve.some((x) => x.date === g.cupLow.date && x.price === g.cupLow.price), "đường cốc đi qua đáy");
  assert.ok(g.handleLines.top.a.date === g.rightLip.date && g.handleLines.bottom.b.date === g.handleLow.date);
  assert.equal(g.pivot, Math.round((p.rightLip + g.tick) * 100) / 100);
  assert.ok(g.tick > 0 && g.tick <= 100);
  assert.ok(g.baseMid > g.cupLow.price && g.baseMid < g.leftLip.price);
  assert.ok(g.handleMid > g.handleLow.price && g.handleMid < g.rightLip.price);
  assert.equal(g.breakout.date, day(S.n - 1));
  assert.ok(g.breakout.volRatio >= CH.breakoutVol);
  assert.deepEqual(g.volume.segments.map((s) => s.key), ["prior", "left", "bottom", "right", "handle"]);
  assert.ok(g.checklist.length === 10 && g.checklist.every((x) => x.label && x.norm));
  assert.equal(g.checklist.find((x) => x.key === "handleDry").ok, true);
  assert.equal(g.checklist.find((x) => x.key === "marketDepth").ok, null, "không có VN-Index -> không đo");
  assert.ok(g.std >= 50 && g.std <= 100);
  assert.equal(g.statusLabel, CUP_STATUS_LABEL.BREAKOUT);
});

test("tiêu chí mềm so với VN-Index: cốc sâu 25% khi thị trường chỉ giảm 5% -> không đạt", () => {
  const bars = cupBars();
  const index = bars.map((b, i) => ({ date: b.date, close: 1_000 - (i > 100 && i < 220 ? 50 * Math.sin((Math.PI * (i - 100)) / 120) : 0) }));
  const g = detectCupHandleV2(prepareCs(bars, index), bars.length - 1).cup;
  const m = g.checklist.find((x) => x.key === "marketDepth");
  assert.equal(m.ok, false);
  assert.ok(Math.abs(m.value - 5) < 0.5, `VN-Index sụt ${m.value}%`);
});

test("cốc đang hình thành: đã hồi ≥ 2/3 chiều sâu, chưa có tay cầm, pivot dự kiến = môi trái + 1 bước giá", () => {
  const closes = [];
  for (let i = 0; i < 100; i++) closes.push(100_000 + (40_000 * i) / 99);
  for (let i = 1; i <= 110; i++) closes.push(140_000 - 35_000 * Math.sin((Math.PI * i) / 120)); // cạnh phải đang lên, ~131k (hồi ~74%)
  const S = prepareCs(closes.map((c, i) => bar(i, c, 1_000_000)));
  const f = detectFormingCup(S, S.n - 1);
  assert.equal(f?.status, "FORMING");
  assert.equal(f.cup.handleLow, null);
  assert.ok(f.cup.recoveryPct >= 66 && f.cup.recoveryPct < 100, `đã hồi ${f.cup.recoveryPct}%`);
  assert.ok(f.cup.pivotPlanned && f.pivot > f.leftLip);
  assert.equal(scanCupHandleV2(S, S.n - 1)?.status, "FORMING");
});

test("sau phá vỡ (≤ 10 phiên): trong vùng mua / quá vùng mua / chạm mục tiêu / thất bại", () => {
  const st = (tail) => { const S = prepareCs(cupBars({ tail })); return scanCupHandleV2(S, S.n - 1); };
  const a = st([141_000, 141_500, 142_000]);
  assert.equal(a.status, "POST_BREAKOUT");
  assert.equal(a.cup.daysSinceBreakout, 2);
  assert.equal(st([141_000, 146_000, 148_000]).status, "EXTENDED");
  assert.equal(st([141_000, 150_000, 170_000]).status, "TARGET");
  assert.equal(st([141_000, 135_000, 128_000]).status, "FAILED");
});

test("không nhìn trước: scanCupHandleV2 trên bars[0..t] = trên toàn chuỗi tại t", () => {
  const bars = cupBars({ tail: [141_000, 141_500, 142_000, 143_000, 141_000, 139_000] });
  const full = prepareCs(bars);
  for (let t = bars.length - 8; t < bars.length; t++) {
    const a = scanCupHandleV2(full, t), b = scanCupHandleV2(prepareCs(bars.slice(0, t + 1)), t);
    assert.deepEqual(a && { s: a.status, std: a.cup.std, piv: a.pivot }, b && { s: b.status, std: b.cup.std, piv: b.pivot }, `t=${t}`);
  }
});

// ---------------------------------------------------------------- CH-r2: hai bậc "Chuẩn O'Neil" / "Mở rộng"
import { CUP_TIERS, isCupSignal } from "../src/market/strategies/cupHandleV2.js";
import { evaluateCs } from "../src/market/strategies/canSlimV2.js";

test("CH-r2: cốc chữ U chuẩn -> bậc Chuẩn O'Neil (bậc chuẩn được thử trước)", () => {
  const S = prepareCs(cupBars());
  const p = detectCupHandleV2(S, S.n - 1);
  assert.equal(p.cup.tier, "oneil");
  assert.equal(p.cup.tierLabel, "Chuẩn O'Neil");
  assert.ok(p.cup.midFracPct > 50);
  assert.deepEqual(CUP_TIERS, ["oneil", "extended"]);
});

test("CH-r2: chữ V thẳng bị loại ở CẢ HAI bậc (50% phiên dưới giữa nền < ngưỡng 55%)", () => {
  const S = prepareCs(cupBars({ shape: "v" }));
  assert.equal(detectCupHandleV2(S, S.n - 1, { tiers: ["oneil"] }), null);
  assert.equal(detectCupHandleV2(S, S.n - 1), null);
  assert.equal(CH.extMidFrac, 0.55);
});

test("CH-r2: đáy nhọn (sập nhanh, hồi nhanh, phần lớn thời gian ở trên) bị loại ở cả hai bậc", () => {
  // cốc 120 phiên: 100 phiên đi ngang sát môi trái, 20 phiên sập 25% rồi hồi -> < 50% phiên dưới giữa nền
  const closes = [];
  for (let i = 0; i < 100; i++) closes.push(100_000 + (40_000 * i) / 99);
  for (let i = 1; i <= 120; i++) {
    const k = i - 90, dip = k > 0 && k < 20 ? 1 - Math.abs(k - 10) / 10 : 0;
    closes.push(140_000 - 2_000 * Math.sin((Math.PI * i) / 120) - 33_000 * dip - (i === 120 ? 1_000 : 0));
  }
  for (let i = 1; i <= 10; i++) closes.push(139_000 - 8_000 * Math.sin((Math.PI * i) / 11));
  const nBase = closes.length; closes.push(141_000);
  const S = prepareCs(closes.map((c, i) => bar(i, c, i >= nBase ? 3_000_000 : i > nBase - 11 ? 600_000 : 1_000_000)));
  assert.equal(detectCupHandleV2(S, S.n - 1), null);
});

test("CH-r2: chỉ bậc Chuẩn vào sổ / nhãn ngành (isCupSignal); backtest CH-r1 chỉ thấy bậc Chuẩn", () => {
  assert.equal(isCupSignal({ status: "BREAKOUT", pattern: { cup: { tier: "oneil" } } }), true);
  assert.equal(isCupSignal({ status: "SETUP", pattern: { cup: { tier: "oneil" } } }), true);
  assert.equal(isCupSignal({ status: "BREAKOUT", pattern: { cup: { tier: "extended" } } }), false);
  assert.equal(isCupSignal({ status: "FORMING", pattern: { cup: { tier: "oneil" } } }), false);
  assert.equal(isCupSignal({ status: "BREAKOUT" }), true, "dòng cũ không có bậc = chuẩn");
  const S = prepareCs(cupBars());
  assert.equal(evaluateCs(S, S.n - 1, { breakoutOnly: true, cupTier: "oneil" }).status, "BREAKOUT");
  assert.equal(evaluateCs(S, S.n - 1, { breakoutOnly: true, cupTier: "extended" }).status, null, "cốc chuẩn không lọt vào mẫu CH-r2");
});

test("SN5-A: đường cốc bám giá thật — cạnh trái rơi nhanh + đáy phẳng: lệch giá đóng cửa ≤ 15% chiều cao, dáng chữ U, qua 3 mốc", () => {
  const S = prepareCs(cupBars({ shape: "flat" }));
  const g = detectCupHandleV2(S, S.n - 1)?.cup;
  assert.ok(g, "phải nhận ra cốc");
  const close = new Map(S.date.map((d, i) => [d, S.C[i]]));
  const h = g.leftLip.price - g.cupLow.price;
  const devs = g.curve.map((x) => Math.abs(x.price - close.get(x.date)));
  const worst = Math.max(...devs), at = g.curve[devs.indexOf(worst)];
  assert.ok(worst <= 0.15 * h, `lệch ${Math.round(worst)} > 15% chiều cao ${Math.round(h)} tại ${at.date} (đường ${at.price}, đóng cửa ${close.get(at.date)})`);
  const bi = g.curve.findIndex((x) => x.date === g.cupLow.date);
  assert.ok(bi > 0, "đường cốc đi qua đáy");
  for (let k = 0; k < g.curve.length - 1; k++) {
    if (k < bi) assert.ok(g.curve[k + 1].price <= g.curve[k].price, `cạnh trái phải đi xuống: ${g.curve[k].date} → ${g.curve[k + 1].date}`);
    else assert.ok(g.curve[k + 1].price >= g.curve[k].price, `cạnh phải phải đi lên: ${g.curve[k].date} → ${g.curve[k + 1].date}`);
  }
  assert.deepEqual([g.curve[0], g.curve[bi], g.curve.at(-1)].map((x) => x.price), [g.leftLip.price, g.cupLow.price, g.rightLip.price]);
});
