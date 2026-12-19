// T-066 GĐ2: bộ đối chiếu HÌNH HỌC cho CAN SLIM (cốc tay cầm v2), IHS, Base Breakout, SEPA (VCP) bằng chuỗi giả lập CÓ ĐÁP ÁN.
// Đáp án (ngày và giá của điểm neo) viết TRƯỚC khi gọi engine, từ cách dựng chuỗi; mỗi họ có ca dương, ca suýt đạt (làm trượt ĐÚNG MỘT điều kiện),
// phát lại tiền tố và kiểm đột biến cấu hình. Mô tả, chưa kiểm định.
import test from "node:test";
import assert from "node:assert/strict";
import { loadMutant } from "./helpers/mutateEngine.js";
import * as cupReal from "../src/market/strategies/cupHandleV2.js";
import { prepareCs } from "../src/market/strategies/canSlimV2.js";
import * as ihsReal from "../src/market/strategies/ihsV1.js";
import * as baseReal from "../src/market/strategies/baseBreakoutV2.js";
import * as sepaReal from "../src/market/strategies/sepa/index.js";

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
const near = (got, want, tolBars, what, fails) => { if (Math.abs(got - want) > tolBars) fails.push(`${what}: ${got} lệch ${want} quá ${tolBars} nến`); };
const within = (got, want, tolPct, what, fails) => { if (!(Math.abs(got / want - 1) <= tolPct)) fails.push(`${what}: ${got} lệch ${want} quá ${tolPct * 100}%`); };
const idxOf = (S, d) => S.date.indexOf(d);

// ═════════ CAN SLIM — cốc tay cầm v2 ═════════
function cupBars({ depth = 35000, start = 100000, handleBars = 10, handleDepth = 8000, rightEnd = 140000, tailVol = 3_000_000, shape = "u" } = {}) {
  const closes = [];
  for (let i = 0; i < 100; i++) closes.push(start + ((140_000 - start) * i) / 99);
  for (let i = 1; i <= 120; i++) { const x = i / 120, dip = shape === "u" ? Math.sin(Math.PI * x) : 1 - Math.abs(2 * x - 1); closes.push(140_000 + (rightEnd - 140_000) * x - depth * dip - (i === 120 ? 1_000 : 0)); }
  const ref = closes.at(-1);
  for (let i = 1; i <= handleBars; i++) closes.push(ref - handleDepth * Math.sin((Math.PI * i) / (handleBars + 1)));
  const nBase = closes.length; closes.push(ref * 1.0144);
  return closes.map((c, i) => ({ date: day(i), open: c, high: c * 1.002, low: c * 0.998, close: c, volume: i >= nBase ? tailVol : i > nBase - 11 ? 600_000 : 1_000_000 }));
}
function cupFailures(E) {
  const f = [], at = (b) => { const S = prepareCs(b); return [S, E.detectCupHandleV2(S, S.n - 1)]; };
  const [S, g0] = at(cupBars()), g = g0 ? { ...g0.cup, status: g0.status } : null;
  if (g?.status !== "BREAKOUT") f.push(`dương: trạng thái ${g?.status}`);
  else {
    near(idxOf(S, g.leftLip.date), 99, 2, "môi trái", f); within(g.leftLip.price, 140_000, 0.01, "giá môi trái", f);
    near(idxOf(S, g.cupLow.date), 159, 3, "đáy cốc", f); within(g.cupLow.price, 105_000, 0.015, "giá đáy cốc", f);
    near(idxOf(S, g.rightLip.date), 219, 3, "môi phải", f);
    near(idxOf(S, g.handleLow.date), 225, 3, "đáy tay cầm", f); within(g.handleLow.price, 131_000, 0.015, "giá đáy tay cầm", f);
    within(g.pivot, 139_450, 0.006, "pivot", f); if (Math.abs(g.depthPct - 25) > 1.5) f.push(`độ sâu ${g.depthPct}`);
  }
  const miss = { "cốc nông 8%": { depth: 12_000 }, "cốc sâu 46%": { depth: 65_000 }, "đà tăng trước chỉ 12%": { start: 125_000 }, "môi phải 80% môi trái": { rightEnd: 112_000 },
    "tay cầm sâu 18%": { handleDepth: 25_000 }, "tay cầm 3 phiên": { handleBars: 3 }, "phá vỡ KL thấp": { tailVol: 1_200_000 }, "đáy chữ V": { shape: "v" } };
  for (const [name, o] of Object.entries(miss)) { const [, x] = at(cupBars(o)); if (x?.status === "BREAKOUT") f.push(`suýt đạt bị nhận BREAKOUT: ${name}`); }
  return [...new Set(f)];
}
test("CAN SLIM cốc v2: neo (môi, đáy cốc, đáy tay cầm, pivot) đúng đáp án; ca suýt đạt không thành BREAKOUT", () => { assert.deepEqual(cupFailures(cupReal), []); });
test("CAN SLIM cốc v2: phát lại tiền tố mọi t", () => {
  const bars = cupBars(), full = prepareCs(bars), d = [];
  for (let t = 130; t < bars.length; t++) if (JSON.stringify(cupReal.scanCupHandleV2(full, t)) !== JSON.stringify(cupReal.scanCupHandleV2(prepareCs(bars.slice(0, t + 1)), t))) d.push(t);
  assert.deepEqual(d, []);
});

// ═════════ IHS — vai đầu vai ngược ═════════
const legs = (start, pts) => { const o = [start]; for (const [to, n] of pts) { const f = o.at(-1); for (let k = 1; k <= n; k++) o.push(f + ((to - f) * k) / n); } return o; };
function ihsBars({ head = 80, rsLen = 15, last = 103.5, down = false } = {}) {
  const s0 = down ? 160 : 40; // xu hướng TRƯỚC mô hình: tăng (IHS tiếp diễn) hoặc giảm (IHS đáy)
  const closes = [...legs(s0, [[s0, 150], [100, 150], [88, 15], [100, 15], [head, 20], [100, 20], [88, rsLen], [100, 12]]), last];
  return closes.map((c, i) => { const p = i ? closes[i - 1] : c; return { date: day(i), open: p, high: Math.max(c, p) * 1.003, low: Math.min(c, p) * 0.997, close: c, volume: 1e6 }; });
}
function ihsFailures(E) {
  const f = [], run = (b) => { const S = E.prepareIhs(b); return [S, E.scanIhs(S, S.n - 1)]; };
  for (const [down, kind] of [[false, "CONTINUATION"], [true, "BOTTOM"]]) {
  const [S, r] = run(ihsBars({ down }));
  if (r?.status !== "BREAKOUT") f.push(`dương (${kind}): trạng thái ${r?.status}`);
  else {
    const g = r.ihs;
    if (g.kind !== kind) f.push(`phân loại ${g.kind}, đáp án ${kind}`);
    near(idxOf(S, g.leftShoulder.date), 315, 3, "vai trái", f); near(idxOf(S, g.head.date), 350, 3, "đầu", f); near(idxOf(S, g.rightShoulder.date), 385, 3, "vai phải", f);
    near(idxOf(S, g.neckA.date), 330, 3, "đỉnh cổ A", f); near(idxOf(S, g.neckB.date), 370, 3, "đỉnh cổ B", f);
    within(g.neckA.price, 100, 0.015, "giá cổ", f); within(g.head.price, 80, 0.01, "giá đầu", f); within(g.trigger, 103, 0.012, "mức phá vỡ (cổ × 1,03)", f);
  }
  }
  const miss = { "đầu nông 5% (< 8%)": { head: 95 }, "phá vỡ chưa đủ cổ × 1,03": { last: 101.5 }, "vai phải kéo dài 120 phiên (tỷ lệ thời gian đầu→vai phải / vai trái→đầu ≈ 4 > 3)": { rsLen: 120 } };
  for (const [name, o] of Object.entries(miss)) { const [, x] = run(ihsBars(o)); if (x?.status === "BREAKOUT") f.push(`suýt đạt bị nhận BREAKOUT: ${name}`); }
  return [...new Set(f)];
}
test("IHS: neo (vai, đầu, đỉnh cổ), đường cổ và mức phá vỡ đúng đáp án; ca suýt đạt không thành BREAKOUT", () => { assert.deepEqual(ihsFailures(ihsReal), []); });
test("IHS: phát lại tiền tố mọi t", () => {
  const bars = ihsBars(), full = ihsReal.prepareIhs(bars), d = [];
  for (let t = 150; t < bars.length; t++) if (JSON.stringify(ihsReal.scanIhs(full, t)) !== JSON.stringify(ihsReal.scanIhs(ihsReal.prepareIhs(bars.slice(0, t + 1)), t))) d.push(t);
  assert.deepEqual(d, []);
});

// ═════════ Base Breakout v2 ═════════
function baseBars({ amp = 0.004, boGain = 1.045, boVol = 2.5e6, trend = true } = {}) {
  const T = 280, bars = [];
  for (let i = 0; i <= T; i++) { const k = trend ? Math.min(i, 260) : i < 200 ? i : 400 - i; const c = 10000 * 1.002 ** k; bars.push({ date: day(i), open: c * 0.999, high: c * 1.003, low: c * 0.997, close: c, volume: 1e6 }); }
  const lvl = bars[260].close;
  for (let i = 261; i < T; i++) { const c = lvl * (1 + amp * Math.sin(i)); bars[i] = { date: day(i), open: c, high: c * (1 + amp), low: c * (1 - amp), close: c, volume: 8e5 }; }
  const c = lvl * boGain, o = Math.min(lvl * 1.01, c); bars[T] = { date: day(T), open: o, high: Math.max(o, c) * 1.003, low: Math.min(o, c) * 0.997, close: c, volume: boVol };
  return { T, bars, lvl };
}
function baseFailures(E) {
  const f = [], run = ({ T, bars }) => { const S = E.prepareV2(bars); return [S, E.evaluateV2(S, T)]; };
  const k = baseBars(), [S, r] = run(k);
  if (r.status !== "BREAKOUT") f.push(`dương: trạng thái ${r.status}`);
  else {
    near(idxOf(S, r.base.fromDate), k.T - 10, 0, "đầu hộp nền (t − 10)", f); near(idxOf(S, r.base.toDate), k.T - 1, 0, "cuối hộp nền (t − 1)", f);
    const hi = Math.max(...k.bars.slice(k.T - 10, k.T).map((b) => b.high)), lo = Math.min(...k.bars.slice(k.T - 10, k.T).map((b) => b.low)), mc = Math.max(...k.bars.slice(k.T - 10, k.T).map((b) => b.close));
    if (!(r.base.high >= mc * 0.999 && r.base.high <= hi * 1.001)) f.push(`đỉnh hộp ${r.base.high} ngoài [${mc}, ${hi}]`);
    if (!(r.base.low >= lo * 0.999 && r.base.low <= lo * 1.02)) f.push(`đáy hộp ${r.base.low} so với ${lo}`);
  }
  const miss = { "nền rộng ~16%": { amp: 0.08, boGain: 1.045 * 1.08 }, "đóng cửa chưa vượt pivot (−0,1%)": { boGain: 0.999 }, "đã chạy xa +20%": { boGain: 1.2 }, "không có xu hướng tăng": { trend: false } };
  for (const [name, o] of Object.entries(miss)) { const [, x] = run(baseBars(o)); if (x.status === "BREAKOUT") f.push(`suýt đạt bị nhận BREAKOUT: ${name}`); }
  // Cách ly luật: nền rộng thì LUẬT tightBase phải là luật bắn (riskOK cũng bắn nên không đủ nhìn trạng thái cuối) — bắt đột biến baseMaxPct.
  const [, wide] = run(baseBars({ amp: 0.08, boGain: 1.045 * 1.08 })); if (!wide.hardFailed?.includes("tightBase")) f.push("nền rộng: luật tightBase không bắn");
  return [...new Set(f)];
}
test("Base Breakout v2: hộp nền [t−10, t−1], đỉnh và đáy hộp đúng đáp án; ca suýt đạt không thành BREAKOUT", () => { assert.deepEqual(baseFailures(baseReal), []); });
test("Base Breakout v2: phát lại tiền tố mọi t", () => {
  const { bars } = baseBars(), full = baseReal.prepareV2(bars), d = [];
  for (let t = 262; t < bars.length; t++) if (JSON.stringify(baseReal.evaluateV2(full, t)) !== JSON.stringify(baseReal.evaluateV2(baseReal.prepareV2(bars.slice(0, t + 1)), t))) d.push(t);
  assert.deepEqual(d, []);
});

// ═════════ SEPA — VCP ═════════
function vcpBars({ t2 = 170, t3 = 177, bo = 192, boVol = 3e6 } = {}) {
  const closes = legs(100, [[200, 200], [156, 15], [192, 13], [t2, 10], [186, 9], [t3, 6], [187, 6]]);
  for (let i = 0; i < 3; i++) closes.push(186 + i * 0.3);
  closes.push(bo);
  return closes.map((c, i) => ({ date: day(i), open: c, high: c * 1.004, low: c * 0.996, close: c, volume: i >= closes.length - 1 ? boVol : i > 215 ? 6e5 : 1e6 }));
}
function vcpFailures(E) {
  const f = [], run = (b) => { const S = E.prepareSepa(b); return [S, E.scanVcp(S, S.n - 1)]; };
  const [S, r] = run(vcpBars());
  if (r.status !== "BREAKOUT") f.push(`dương: trạng thái ${r.status}`);
  else {
    const c = r.details.thu_hep_chi_tiet, want = [[200, 215], [228, 238], [247, 253]], depth = [22.6, 12.2, 5.6];
    if (c.length !== 3) f.push(`số lần thu hẹp ${c.length}`);
    c.slice(0, 3).forEach((x, k) => { near(idxOf(S, x.ngay_dinh), want[k][0], 1, `đỉnh T${k + 1}`, f); near(idxOf(S, x.ngay_day), want[k][1], 1, `đáy T${k + 1}`, f); if (Math.abs(r.details.cac_lan_thu_hep_pct[k] - depth[k]) > 1.5) f.push(`độ sâu T${k + 1} ${r.details.cac_lan_thu_hep_pct[k]}`); });
    within(r.pivot, 186.7, 0.01, "pivot", f);
  }
  const miss = { "đuổi giá +8% trên pivot (> 5%)": { bo: 202 } };
  for (const [name, o] of Object.entries(miss)) { const [, x] = run(vcpBars(o)); if (x.status === "BREAKOUT") f.push(`suýt đạt bị nhận BREAKOUT: ${name}`); }
  // Thu hẹp cuối 17% (> 10%): KHÔNG được coi là VCP (detected = false) — nhìn trạng thái BREAKOUT là chưa đủ (đột biến chuyển sang NEAR_PIVOT).
  const [, wide] = run(vcpBars({ t3: 160 })); if (wide.detected) f.push("thu hẹp cuối 17% bị nhận là VCP");
  return [...new Set(f)];
}
test("SEPA VCP: ngày và giá các đỉnh / đáy thu hẹp, độ sâu, pivot đúng đáp án; ca suýt đạt không thành BREAKOUT", () => { assert.deepEqual(vcpFailures(sepaReal), []); });
test("SEPA VCP: phát lại tiền tố mọi t", () => {
  const bars = vcpBars(), full = sepaReal.prepareSepa(bars), d = [];
  const norm = (x) => JSON.stringify(x, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? String(v) : v));
  for (let t = 150; t < bars.length; t++) if (norm(sepaReal.scanVcp(full, t)) !== norm(sepaReal.scanVcp(sepaReal.prepareSepa(bars.slice(0, t + 1)), t))) d.push(t);
  assert.deepEqual(d, []);
});

// ═════════ Kiểm đột biến: gài lỗi vào bản sao engine, bộ đối chiếu hình học phải BẮT được ═════════
const MUTANTS = {
  cup: { entry: "strategies/cupHandleV2.js", run: cupFailures, mut: {
    // Đột biến TƯƠNG ĐƯƠNG (đã thử: nới depthMin 12%->2%, rightLipMin 85%->10%, handleDepthMax 15%->90% vẫn cho kết quả y hệt trên MỌI chuỗi dựng được,
    // vì các luật khác — vị trí đáy, nửa trên của cốc, độ tròn — che luật này): không đưa vào danh sách bắt buộc. Xem KET_QUA_GD0-GD1.md.
    "bỏ giới hạn độ sâu tối đa (40% -> 90%)": ["depthMax: 0.4,", "depthMax: 0.9,"],
    "bỏ yêu cầu đà tăng trước (30% -> 1%)": ["priorRise: 0.3,", "priorRise: 0.01,"], "bỏ tay cầm tối thiểu (5 -> 1 phiên)": ["handleMin: 5,", "handleMin: 1,"],
    "bỏ yêu cầu KL phá vỡ (1,5× -> 0,1×)": ["breakoutVol: 1.5,", "breakoutVol: 0.1,"] } },
  ihs: { entry: "strategies/ihsV1.js", run: ihsFailures, mut: {
    // headDepthMin 8% -> 0,01% là đột biến tương đương (luật "đầu thấp hơn vai ≥ 3%" che luật này trên mọi chuỗi thử).
    "nới tỷ lệ thời gian (3 -> 30)": ["timeRatioMax: 3,", "timeRatioMax: 30,"],
    "đổi mức phá vỡ (cổ × 1,03 -> × 1,00)": ["trigger: 1.03,", "trigger: 1.0,"] } },
  base: { entry: "strategies/baseBreakoutV2.js", run: baseFailures, mut: {
    "nới độ rộng nền (8% -> 50%)": ["strategies/baseBreakout.cjs", "baseBars: 10, baseMaxPct: 0.08,", "baseBars: 10, baseMaxPct: 0.5,"],
    "bỏ kiểm tra chạy xa": ["strategies/baseBreakout.cjs", "notExtended: !o.maxExtend || ext <= o.maxExtend,", "notExtended: true,"],
    "bỏ kiểm tra xu hướng": ["strategies/baseBreakout.cjs", "trend: !o.useTrend || (c > S.maTrend[t] && S.maTrend[t] > at(S.maTrend, t - o.trendRise)),", "trend: true,"] } },
  vcp: { entry: "strategies/sepa/index.js", run: vcpFailures, mut: {
    "nới thu hẹp cuối (10% -> 90%)": ["strategies/sepa/config.js", "finalDepthMax: 0.1,", "finalDepthMax: 0.9,"], /* maxChasePct 5% -> 90%: tương đương (trạng thái EXTENDED do luật khác quyết định) */ } },
};
const FILES = { cup: "strategies/cupHandleV2.js", ihs: "strategies/ihsV1.js" };
for (const [key, spec] of Object.entries(MUTANTS)) {
  test(`kiểm đột biến ${key}: bộ đối chiếu hình học bắt 100% đột biến cài sẵn`, async () => {
    const missed = [];
    for (const [name, m] of Object.entries(spec.mut)) {
      const [file, from, to] = m.length === 3 ? m : [FILES[key], m[0], m[1]];
      const { engine, cleanup } = await loadMutant([{ file, from, to }], spec.entry);
      try { if (spec.run(engine).length === 0) missed.push(name); } finally { cleanup(); }
    }
    assert.deepEqual(missed, [], `đột biến không bị bắt: ${missed.join(" | ")}`);
  });
}

// ═════════ Danh sách độ phủ phải KHỚP các họ có bộ đối chiếu hình học ở trên ═════════
import { ORACLE_NOTE_COVERAGE } from "../src/market/strategies/pring/oracleCoverage.js";
test("ORACLE_NOTE_COVERAGE khớp đúng các loại có bộ đối chiếu hình học (thêm loại phải kèm bộ đối chiếu của loại đó)", () => {
  assert.deepEqual([...ORACLE_NOTE_COVERAGE].sort(), ["base-breakout|BASE_BOX", "camslim|CUP_HANDLE", "ihs|IHS_BOTTOM", "ihs|IHS_CONT", "sepa|VCP"]);
});
