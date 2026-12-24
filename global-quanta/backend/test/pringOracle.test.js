// T-066 PR3: bộ đối chiếu Pring bằng chuỗi giả lập CÓ ĐÁP ÁN cho hai họ thí điểm: đỉnh/đáy đôi và hình chữ nhật.
// Đáp án (neo, đường cổ, nến phá vỡ) viết TRƯỚC khi gọi engine, lấy từ ĐỊNH NGHĨA trong config.js (ngưỡng ghi trong từng ca), không lấy từ engine.
// Gồm: ca dương, ca "suýt đạt" (làm trượt ĐÚNG MỘT điều kiện), phát lại tiền tố (không nhìn trước), ca nến mơ hồ (N1).
import test from "node:test";
import assert from "node:assert/strict";
import { buildBars, flip } from "./helpers/oracleSeries.js";
import { preparePattern, scanPatterns } from "../src/market/strategies/pring/index.js";
import { setPsv2Fixes } from "../src/market/strategies/pring/fixes.js";

const scan = (bars, t) => scanPatterns(preparePattern(bars), t, { includeStale: true, maxOut: 20 });
const find = (list, type) => list.find((p) => p.type === type);
const idx = (S, d) => S.date.indexOf(d);

// ───── Đỉnh đôi: tăng 100 → 200 (i 0..150), rãnh 164 (i 175), đỉnh 2 gần 199 (i 200), phá vỡ j: close ≤ neck×0,955 (≥ 4% dưới cổ), nến j-1 vẫn trong biên ─────
const NECK = 164;
/** Đỉnh 1 ở nến 150 (giá 200); `gap` = khoảng cách ĐỈNH 1 → ĐỈNH 2 (luật config: ≥ 20 nến); rãnh ở giữa; phá vỡ sau đỉnh 2 đúng 15 nến. */
function doubleTop({ peak2 = 199, gap = 50, depthNeck = NECK, breakClose = null, hold = true, seed = 7, n = 260, lag = 15 } = {}) {
  const i1 = 150, iT = i1 + Math.floor(gap / 2), i2 = i1 + gap, j = i2 + lag, nk = depthNeck;
  breakClose ??= nk * 0.955; // phá vỡ luôn tính theo cổ CỦA CA (không theo hằng NECK)
  const next = hold ? breakClose * 0.99 : nk * 1.02;
  const anchors = [{ i: 0, p: 100 }, { i: i1, p: 200 }, { i: iT, p: nk }, { i: i2, p: peak2 }, { i: Math.max(i2 + 1, j - 2), p: nk * 1.03 }, { i: j - 1, p: nk * 1.015 }, { i: j, p: breakClose }, { i: j + 1, p: next }, { i: j + 30, p: 130 }, { i: n - 1, p: 128 }];
  return { j, i1, iT, i2, bars: buildBars(anchors, n, { seed, closeAt: { [j - 1]: nk * 1.015, [j]: breakClose, [j + 1]: next } }) };
}

test("đỉnh đôi (dương): đúng loại, hướng, neo, ngày phá vỡ và ngày xác nhận", () => {
  const { bars, i2, iT, j } = doubleTop();
  const S = preparePattern(bars);
  const p = find(scan(bars, j + 1), "DOUBLE_TOP");
  assert.ok(p, "phải thấy DOUBLE_TOP tại phiên xác nhận");
  assert.equal(p.dir, "bear"); assert.equal(p.role, "reversal"); assert.equal(p.state, "CONFIRMED");
  const pt = Object.fromEntries(p.points.map((x) => [x.name, x]));
  assert.ok(Math.abs(idx(S, pt["Đỉnh 1"].date) - 150) <= 2, "đỉnh 1 lệch ≤ 2 nến");
  assert.ok(Math.abs(idx(S, pt["Đỉnh 2"].date) - i2) <= 2, "đỉnh 2 lệch ≤ 2 nến");
  assert.ok(Math.abs(idx(S, pt["Rãnh"].date) - iT) <= 2, "rãnh lệch ≤ 2 nến");
  assert.ok(Math.abs(pt["Rãnh"].price / NECK - 1) < 0.02, "đường cổ lệch ≤ 2%");
  assert.equal(p.breakout.date, bars[j].date, "ngày phá vỡ đúng nến thiết kế");
  assert.equal(p.breakout.confirmDate, bars[j + 1].date, "xác nhận = nến giữ thứ hai");
  assert.equal(bars[j - 1].close > NECK, true);
});

test("đáy đôi (dương, lật log-giá): loại và hướng đối xứng", () => {
  const { bars, j } = doubleTop();
  const f = flip(bars);
  const p = find(scan(f, j + 1), "DOUBLE_BOTTOM");
  assert.ok(p, "phải thấy DOUBLE_BOTTOM");
  assert.equal(p.dir, "bull"); assert.equal(p.state, "CONFIRMED"); assert.equal(p.breakout.date, f[j].date); assert.equal(p.breakout.confirmDate, f[j + 1].date);
});

test("đỉnh đôi (suýt đạt): làm trượt ĐÚNG MỘT điều kiện thì không được xác nhận DOUBLE_TOP", () => {
  const cases = {
    "hai đỉnh lệch 6% (> ngưỡng 3%)": doubleTop({ peak2: 188 }),
    "hai đỉnh cách 12 nến (< 20)": doubleTop({ gap: 12 }),
    "rãnh nông 8% (< 15%)": doubleTop({ depthNeck: 184 }),
    "đóng cửa dưới cổ chỉ 0,4% (< ngưỡng dứt khoát 1%)": doubleTop({ breakClose: NECK * 0.996 }),
    "chỉ một nến ngoài biên rồi quay lại (không giữ 2 nến)": doubleTop({ hold: false }),
  };
  for (const [name, { bars, j }] of Object.entries(cases)) {
    for (const t of [j, j + 1, j + 2]) {
      const p = find(scan(bars, t), "DOUBLE_TOP");
      assert.ok(!(p && p.state === "CONFIRMED"), `không được xác nhận: ${name} (t=${t}, state=${p?.state})`);
    }
  }
});

test("phát lại tiền tố: kết quả tại t trên chuỗi cắt tại t TRÙNG kết quả trên chuỗi đầy đủ (không nhìn trước), MỌI t từ 100 đến hết chuỗi", () => {
  const { bars, i2, j } = doubleTop();
  const full = preparePattern(bars), diffs = [];
  for (let t = 100; t < bars.length; t++) {
    const a = JSON.stringify(scanPatterns(full, t, { includeStale: true, maxOut: 20 }));
    const b = JSON.stringify(scanPatterns(preparePattern(bars.slice(0, t + 1)), t, { includeStale: true, maxOut: 20 }));
    if (a !== b) diffs.push(t);
  }
  assert.deepEqual(diffs, [], `engine nhìn trước tại t = ${diffs.join(",")}`);
});

test("không xác nhận sớm: tại phiên phá vỡ mới ở BREAKOUT, trước đó chưa có phá vỡ", () => {
  const { bars, j } = doubleTop();
  assert.equal(find(scan(bars, j), "DOUBLE_TOP")?.state, "BREAKOUT");
  const before = find(scan(bars, j - 1), "DOUBLE_TOP");
  assert.ok(!before || before.breakout == null, "chưa có phá vỡ trước nến j");
});

// ───── Hình chữ nhật: hộp BẮT ĐẦU tại nến 0 (zigzag coi nến đầu chuỗi là pivot — xem ghi chú cuối tệp), dao động giữa S và R = S×ratio, phá vỡ lên ở j ─────
function rectangle({ ratio = 1.12, breakClose = null, shallow = false, seed = 11, n = 170 } = {}) {
  const S0 = 150, R = S0 * ratio, j = 122, bc = breakClose ?? R * 1.045;
  const a = [{ i: 0, p: S0 }];
  for (const [i, p] of [[17, R], [34, S0], [51, R], [68, S0], [85, R], [102, S0], [j - 2, R * 0.985], [j - 1, R * 0.99]]) a.push({ i, p });
  const after = shallow ? [bc, R * 0.99, R * 0.985] : [bc, bc * 1.01, bc * 1.06];
  a.push({ i: j, p: after[0] }, { i: j + 1, p: after[1] }, { i: j + 8, p: after[2] }, { i: n - 1, p: after[2] });
  return { j, R, S0, bars: buildBars(a, n, { seed, closeAt: { [j - 1]: R * 0.99, [j]: after[0], [j + 1]: after[1] } }) };
}
test("hình chữ nhật (dương): nhận ra, chưa phá vỡ thì HAI CHIỀU, phá vỡ lên thì xác nhận hướng tăng đúng ngày", () => {
  const { bars, j, R } = rectangle();
  const before = scan(bars, j - 1).filter((p) => p.type === "RECTANGLE");
  assert.ok(before.length >= 1, "phải thấy chữ nhật khi còn hình thành");
  assert.ok(before.every((p) => p.bidirectional === true), "chữ nhật chưa phá vỡ phải đánh dấu hai chiều");
  const after = scan(bars, j + 1).find((p) => p.type === "RECTANGLE" && p.dir === "bull");
  assert.ok(after, "phải xác nhận chữ nhật hướng tăng"); assert.equal(after.state, "CONFIRMED");
  assert.equal(after.breakout.date, bars[j].date); assert.equal(after.breakout.confirmDate, bars[j + 1].date);
  assert.ok(Math.abs(after.levelAtBreakout / R - 1) < 0.02, "đường kháng cự lệch ≤ 2%");
});
test("hình chữ nhật (suýt đạt): cao 2% (< 4%) hoặc phá vỡ nông 0,3% (các nến sau quay lại hộp) thì không xác nhận", () => {
  const cases = { "chiều cao 2%": rectangle({ ratio: 1.02 }), "phá vỡ nông 0,3%": rectangle({ breakClose: 150 * 1.12 * 1.003, shallow: true }) };
  for (const [name, { bars, j }] of Object.entries(cases)) {
    for (const t of [j, j + 1, j + 2, j + 5]) assert.ok(!scan(bars, t).some((p) => p.type === "RECTANGLE" && p.state === "CONFIRMED"), `không được xác nhận: ${name} (t=${t})`);
  }
});
test("hình chữ nhật: phát lại tiền tố quanh phá vỡ", () => {
  const { bars, j } = rectangle();
  const full = preparePattern(bars), diffs = [];
  for (let t = j - 10; t <= j + 8; t++) {
    const a = JSON.stringify(scanPatterns(full, t, { includeStale: true, maxOut: 20 }));
    const b = JSON.stringify(scanPatterns(preparePattern(bars.slice(0, t + 1)), t, { includeStale: true, maxOut: 20 }));
    if (a !== b) diffs.push(t);
  }
  assert.deepEqual(diffs, [], `engine nhìn trước tại t = ${diffs.join(",")}`);
});
// Ghi chú (phát hiện khi dựng bộ đối chiếu): `core.js` zigzag khởi tạo từ nến 0, nên nến đầu chuỗi có thể là một pivot ảo. Với chuỗi dài (750 nến, T-066 M1:
// cắt/thêm 10–150 nến đầu không đổi mô hình nào trong 80 phiên gần nhất) không ảnh hưởng; với chuỗi ngắn thì có. Bộ đối chiếu vì thế đặt hộp bắt đầu tại nến 0.

// ───── N1: nến mơ hồ — cùng một nến vừa chạm mục tiêu 1× (Low ≤ T1) vừa đóng cửa quá mức thất bại 50% ─────
// Ba nơi xét kết cục theo thứ tự KHÁC NHAU (T-066 R: insight.js:83-85 xét mục tiêu trước; lifecycle.js:50-54 và insightGeometry.targetsHitAfter xét thất bại trước).
// Test này GHI LẠI hành vi hiện tại để không ai đổi âm thầm; thống nhất là quyết định riêng (đo trên dữ liệu thật: 0/156 ca, T-066 M2).
import { pringInsightDetail } from "../src/market/strategies/pring/insightTask.js";
test("N1 (đặc tả hành vi hiện tại): nến mơ hồ cho kết cục khác nhau giữa lifecycle, chuỗi Insight và dấu ✓", () => {
  const { bars, j } = doubleTop();
  const p0 = find(scan(bars, j + 1), "DOUBLE_TOP");
  const t1 = p0.targets[0], fail = p0.failLevel;
  assert.ok(t1 < p0.levelAtBreakout && fail > p0.levelAtBreakout, "mô hình giảm: T1 dưới cổ, mức thất bại trên cổ");
  const prev = bars[j + 1].close, close = fail * 1.01;
  const wild = { date: "2099-01-01", open: prev, high: close * 1.002, low: t1 * 0.99, close, volume: 1_000_000 };
  const withBar = [...bars.slice(0, j + 2), wild];
  withBar[withBar.length - 1].date = (() => { const d = new Date(`${bars[j + 1].date}T00:00:00Z`); do d.setUTCDate(d.getUTCDate() + 1); while ([0, 6].includes(d.getUTCDay())); return d.toISOString().slice(0, 10); })();
  const t = withBar.length - 1;
  const lc = find(scan(withBar, t), "DOUBLE_TOP");
  assert.equal(lc?.state, "FAILED", "lifecycle: thất bại trước");
  assert.deepEqual(lc.targetsHit, [], "lifecycle: không ghi đạt T1");
  const doc = pringInsightDetail("ORC", { bars: withBar }, { v2: true });
  const conf = doc.geometry.patterns.find((x) => x.type === "DOUBLE_TOP" && x.kind === "confirmed");
  assert.ok(conf, "Insight giữ mô hình đã xác nhận");
  assert.equal(conf.outcome?.kind, "TARGET1", "chuỗi Insight (insight.js): xét mục tiêu trước -> TARGET1");
  assert.deepEqual(conf.targetsHitAfter, [], "dấu ✓ (targetsHitAfter): xét thất bại trước -> không ✓");
});

// ───── Kiểm đột biến: gài lỗi vào bản sao engine, bộ đối chiếu phải BẮT được ─────
import { loadMutant } from "./helpers/mutateEngine.js";
/** Mọi kiểm tra của họ đỉnh đôi, trả về danh sách thất bại (rỗng = đạt). Dùng chung cho engine thật và bản đột biến. */
function doubleTopFailures({ preparePattern: prep, scanPatterns: sp }) {
  const fails = [], run = (bars, t) => sp(prep(bars.slice(0, t + 1)), t, { includeStale: true, maxOut: 20 });
  const { bars, i2, j } = doubleTop();
  const p = run(bars, j + 1).find((x) => x.type === "DOUBLE_TOP");
  if (!p || p.state !== "CONFIRMED") fails.push("dương: không xác nhận");
  else { if (p.breakout.date !== bars[j].date) fails.push("dương: sai ngày phá vỡ"); if (p.breakout.confirmDate !== bars[j + 1].date) fails.push("dương: sai ngày xác nhận"); }
  const cases = { lechDinh: doubleTop({ peak2: 188 }), cach12: doubleTop({ gap: 12 }), ranhNong: doubleTop({ depthNeck: 184 }), nong04: doubleTop({ breakClose: NECK * 0.996 }), khongGiu: doubleTop({ hold: false }) };
  for (const [name, c] of Object.entries(cases)) for (const t of [c.j, c.j + 1, c.j + 2]) { const q = run(c.bars, t).find((x) => x.type === "DOUBLE_TOP"); if (q?.state === "CONFIRMED") fails.push(`suýt đạt bị nhận: ${name}`); }
  // phát lại tiền tố trên chuỗi đỉnh đôi VÀ chuỗi chữ nhật (nhiều pivot, đầu ra phụ thuộc pivot dày hơn)
  for (const series of [bars, rectangle().bars]) {
    const full = prep(series);
    for (let t = 60; t < series.length; t++) if (JSON.stringify(sp(full, t, { includeStale: true, maxOut: 20 })) !== JSON.stringify(run(series, t))) { fails.push("nhìn trước (phát lại tiền tố)"); break; }
  }
  return [...new Set(fails)];
}
test("bộ đối chiếu: engine thật không có thất bại nào", () => {
  assert.deepEqual(doubleTopFailures({ preparePattern, scanPatterns }), []);
});
const MUTANTS = {
  "nhìn trước 3 nến khi xác nhận pivot (core.js: p.ci > t -> p.ci > t + 3)": { file: "strategies/pring/core.js", from: "if (p.ci > t) break;", to: "if (p.ci > t + 3) break;" },
  "bỏ yêu cầu giữ 2 nến (holdBars 2 -> 1)": { file: "strategies/pring/config.js", from: "holdBars: 2,", to: "holdBars: 1," },
  "nới ngưỡng hai đỉnh lệch (3% -> 8%)": { file: "strategies/pring/config.js", from: "peakTol: 0.03, depthShort", to: "peakTol: 0.08, depthShort" },
  "bỏ ngưỡng phá vỡ dứt khoát (1% và 0,5 ATR -> ~0)": { file: "strategies/pring/config.js", from: "penMinPct: 0.01, penAtr: 0.5,", to: "penMinPct: 0.0001, penAtr: 0.0001," },
  "hạ khoảng cách tối thiểu hai đỉnh (20 -> 5 nến)": { file: "strategies/pring/config.js", from: "minSep: 20,", to: "minSep: 5," },
  "hạ độ sâu rãnh (15% -> 5%, 10% -> 3%)": { file: "strategies/pring/config.js", from: "depthShort: 0.15, depthLong: 0.1,", to: "depthShort: 0.05, depthLong: 0.03," },
  "dịch ngày xác nhận lệch 1 nến (confirmIdx = bo + holdBars)": { file: "strategies/pring/lifecycle.js", from: "out.confirmIdx = bo + PRING.holdBars - 1;", to: "out.confirmIdx = bo + PRING.holdBars;" },
};
test("kiểm đột biến: bộ đối chiếu họ đỉnh đôi bắt 100% đột biến cài sẵn", async () => {
  const missed = [];
  for (const [name, m] of Object.entries(MUTANTS)) {
    const { engine, cleanup } = await loadMutant([m]);
    try { if (doubleTopFailures(engine).length === 0) missed.push(name); } finally { cleanup(); }
  }
  assert.deepEqual(missed, [], `đột biến không bị bắt: ${missed.join(" | ")}`);
});

// ───── Đợt 2 (T-066 GĐ1): đỉnh/đáy ba, tam giác tăng / giảm; ghi lại bất đối xứng của vai-đầu-vai ─────
function tripleTop({ peak3 = 201, breakClose = null, hold = true, seed = 5, n = 275 } = {}) {
  const j = 235, nk = 164; breakClose ??= nk * 0.955;
  const next = hold ? breakClose * 0.99 : nk * 1.02;
  const a = [{ i: 0, p: 100 }, { i: 150, p: 200 }, { i: 167, p: nk }, { i: 185, p: 199 }, { i: 203, p: nk }, { i: 220, p: peak3 }, { i: j - 2, p: nk * 1.03 }, { i: j - 1, p: nk * 1.015 }, { i: j, p: breakClose }, { i: j + 1, p: next }, { i: j + 30, p: 130 }, { i: n - 1, p: 128 }];
  return { j, bars: buildBars(a, n, { seed, closeAt: { [j - 1]: nk * 1.015, [j]: breakClose, [j + 1]: next } }) };
}
/** Tam giác tăng: đỉnh phẳng R chạm 3 lần, đáy nâng dần; phá vỡ lên ở j ≤ 40 nến sau pivot cuối (luật breakoutSearchBars). `flatLows` -> đáy phẳng (thành chữ nhật, KHÔNG phải tam giác). */
function ascTriangle({ flatLows = false, shallow = false, seed = 9, n = 160 } = {}) {
  const j = 130, R = 200, bc = shallow ? R * 1.003 : R * 1.045, lows = flatLows ? [160, 160, 160] : [160, 172, 183];
  const a = [{ i: 0, p: 120 }, { i: 20, p: R }, { i: 38, p: lows[0] }, { i: 56, p: R }, { i: 72, p: lows[1] }, { i: 90, p: R }, { i: 104, p: lows[2] }, { i: 118, p: R * 0.99 }, { i: j - 1, p: R * 0.99 }];
  const after = shallow ? [bc, R * 0.99, R * 0.985] : [bc, bc * 1.01, bc * 1.08];
  a.push({ i: j, p: after[0] }, { i: j + 1, p: after[1] }, { i: j + 10, p: after[2] }, { i: n - 1, p: after[2] });
  return { j, R, bars: buildBars(a, n, { seed, closeAt: { [j - 1]: R * 0.99, [j]: after[0], [j + 1]: after[1] } }) };
}
const noConfirm = (bars, j, type, name) => { for (const t of [j, j + 1, j + 2, j + 5]) { const p = scan(bars, t).find((x) => x.type === type && x.state === "CONFIRMED" && x.breakout?.date === bars[j]?.date); assert.ok(!p, `không được xác nhận: ${name} (t=${t})`); } };
const prefixDiffs = (bars, from = 60) => { const full = preparePattern(bars), d = []; for (let t = from; t < bars.length; t++) if (JSON.stringify(scanPatterns(full, t, { includeStale: true, maxOut: 20 })) !== JSON.stringify(scanPatterns(preparePattern(bars.slice(0, t + 1)), t, { includeStale: true, maxOut: 20 }))) d.push(t); return d; };

test("đỉnh ba / đáy ba (dương): đúng loại, hướng, ngày phá vỡ và xác nhận; đáy ba là bản lật log-giá", () => {
  const { bars, j } = tripleTop();
  const top = find(scan(bars, j + 1), "TRIPLE_TOP");
  assert.ok(top && top.dir === "bear" && top.state === "CONFIRMED"); assert.equal(top.breakout.date, bars[j].date); assert.equal(top.breakout.confirmDate, bars[j + 1].date);
  const S = preparePattern(bars), idxs = top.points.map((x) => idx(S, x.date));
  for (const [got, want] of [[idxs[0], 150], [idxs[2], 185], [idxs[4], 220]]) assert.ok(Math.abs(got - want) <= 2, `đỉnh lệch ≤ 2 nến (${got} vs ${want})`);
  const f = flip(bars), bot = find(scan(f, j + 1), "TRIPLE_BOTTOM");
  assert.ok(bot && bot.dir === "bull" && bot.state === "CONFIRMED"); assert.equal(bot.breakout.date, f[j].date);
});
test("đỉnh ba (suýt đạt): đỉnh thứ ba lệch 8% (> 3%), phá vỡ nông 0,4%, chỉ một nến ngoài biên — không được xác nhận", () => {
  noConfirm(tripleTop({ peak3: 216 }).bars, tripleTop().j, "TRIPLE_TOP", "đỉnh 3 lệch 8%");
  noConfirm(tripleTop({ breakClose: 164 * 0.996 }).bars, tripleTop().j, "TRIPLE_TOP", "phá vỡ nông 0,4%");
  noConfirm(tripleTop({ hold: false }).bars, tripleTop().j, "TRIPLE_TOP", "không giữ 2 nến");
});
test("tam giác tăng / giảm (dương): đáy nâng + đỉnh phẳng -> xác nhận lên đúng ngày; tam giác giảm là bản lật", () => {
  const { bars, j, R } = ascTriangle();
  const forming = scan(bars, j - 1).find((x) => x.type === "ASC_TRIANGLE" && x.state === "FORMING");
  assert.ok(forming, "phải thấy tam giác tăng khi còn hình thành"); assert.equal(forming.bidirectional, false, "tam giác tăng chỉ có một hướng");
  const p = find(scan(bars, j + 1), "ASC_TRIANGLE");
  assert.ok(p && p.dir === "bull" && p.state === "CONFIRMED"); assert.equal(p.breakout.date, bars[j].date); assert.equal(p.breakout.confirmDate, bars[j + 1].date);
  assert.ok(Math.abs(p.levelAtBreakout / R - 1) < 0.02, "đường kháng cự lệch ≤ 2%");
  const f = flip(bars), d = find(scan(f, j + 1), "DESC_TRIANGLE");
  assert.ok(d && d.dir === "bear" && d.state === "CONFIRMED"); assert.equal(d.breakout.date, f[j].date);
});
test("tam giác tăng (suýt đạt): đáy phẳng (là chữ nhật, không phải tam giác) và phá vỡ nông 0,3% — không được xác nhận ASC_TRIANGLE", () => {
  noConfirm(ascTriangle({ flatLows: true }).bars, 130, "ASC_TRIANGLE", "đáy phẳng");
  noConfirm(ascTriangle({ shallow: true }).bars, 130, "ASC_TRIANGLE", "phá vỡ nông");
});
test("đợt 2: phát lại tiền tố mọi t cho đỉnh ba và tam giác", () => {
  assert.deepEqual(prefixDiffs(tripleTop().bars), [], "đỉnh ba nhìn trước");
  assert.deepEqual(prefixDiffs(ascTriangle().bars), [], "tam giác nhìn trước");
});
test("vai-đầu-vai (đặc tả bất đối xứng hiện tại): cùng cấu trúc, bản lật được nhận là HS_BOTTOM nhưng bản gốc bị đọc thành tam giác giảm, không có HS_TOP", () => {
  const j = 240, nk = 175, bc = nk * 0.955;
  const a = [{ i: 0, p: 100 }, { i: 150, p: 200 }, { i: 165, p: nk }, { i: 185, p: 215 }, { i: 205, p: nk }, { i: 225, p: 200 }, { i: j - 2, p: nk * 1.03 }, { i: j - 1, p: nk * 1.015 }, { i: j, p: bc }, { i: j + 1, p: bc * 0.99 }, { i: j + 30, p: 140 }, { i: 279, p: 138 }];
  const bars = buildBars(a, 280, { seed: 3, closeAt: { [j - 1]: nk * 1.015, [j]: bc, [j + 1]: bc * 0.99 } });
  const up = scan(bars, j + 1), mirror = scan(flip(bars), j + 1);
  assert.ok(find(mirror, "HS_BOTTOM")?.state === "CONFIRMED", "bản lật: HS_BOTTOM xác nhận");
  assert.equal(find(up, "HS_TOP"), undefined, "bản gốc: không có HS_TOP trong kết quả (bị che bởi cách đọc chồng lấn)");
  assert.equal(find(up, "DESC_TRIANGLE")?.state, "CONFIRMED", "bản gốc: đọc thành tam giác giảm");
  // Phát hiện T-066: hai hình đối xứng được gán họ khác nhau -> CHƯA đưa HS_TOP / HS_BOTTOM vào ORACLE_COVERAGE.
});

// ───── Danh sách độ phủ phải KHỚP các loại đã có bộ đối chiếu ở trên ─────
import { ORACLE_COVERAGE } from "../src/market/strategies/pring/oracleCoverage.js";
const ORACLE_TYPES = ["DOUBLE_TOP", "DOUBLE_BOTTOM", "RECTANGLE", "TRIPLE_TOP", "TRIPLE_BOTTOM", "ASC_TRIANGLE", "DESC_TRIANGLE"]; // khung ngày; đỉnh/đáy đôi có kiểm đột biến 7/7, đỉnh ba 1 đột biến
test("ORACLE_COVERAGE khớp đúng các loại có bộ đối chiếu (thêm loại phải kèm bộ đối chiếu của loại đó)", () => {
  assert.deepEqual([...ORACLE_COVERAGE].sort(), ORACLE_TYPES.map((t) => `${t}|D`).sort());
});

// ───── Phát hiện T-066 (dữ liệu thật CDC 15/11/2024, 1/1650 điểm kiểm): ô khối lượng NHÌN TRƯỚC 3 nến ─────
// patterns.js:48 `meanVol(S, b.i - 3, b.i + 3)` đọc 3 nến SAU đỉnh/đáy 2; khi mô hình mới xuất hiện sát t, các nến đó chưa tồn tại.
// Đã chứng minh trên dữ liệu thật: chỉ trường `checks` (vol12; tương tự vol3 của đỉnh/đáy ba) khác nhau giữa chuỗi đầy đủ và chuỗi cắt tại t;
// điểm số, thứ hạng, hình học, mức giá, trạng thái KHÔNG đổi, nên MapItemV1 (không mang `checks`) không bị ảnh hưởng.
// KHÔNG sửa engine (công thức bộ lọc đã khoá, CLAUDE.md). Test này GHI LẠI hành vi: nếu sửa engine sau này, cập nhật có chủ đích.
/** Đếm số t mà kết quả quét trên chuỗi đầy đủ khác chuỗi cắt tại t: ô `checks` và phần còn lại. */
function volLookahead() {
  const { bars, i2 } = doubleTop({ lag: 5 }); // đỉnh 2 rồi gục nhanh: pivot đỉnh 2 được xác nhận ngay sau đỉnh (ca tái hiện được: t = đỉnh 2 + 2)
  const full = preparePattern(bars);
  const strip = (list) => list.map(({ checks, ...rest }) => rest);
  let checksDiffer = 0, otherDiffer = 0;
  for (let t = i2 - 2; t <= i2 + 8; t++) {
    const a = scanPatterns(full, t, { includeStale: true, maxOut: 20 });
    const b = scanPatterns(preparePattern(bars.slice(0, t + 1)), t, { includeStale: true, maxOut: 20 });
    if (JSON.stringify(strip(a)) !== JSON.stringify(strip(b))) otherDiffer++;
    if (JSON.stringify(a.map((p) => p.checks)) !== JSON.stringify(b.map((p) => p.checks))) checksDiffer++;
  }
  return { checksDiffer, otherDiffer };
}
test("nhìn trước ở ô khối lượng (đặc tả hành vi hiện tại, FEATURE_PSV2 tắt): chỉ `checks` khác nhau, mọi trường khác trùng", () => {
  const prev = setPsv2Fixes([]);
  try {
    const { checksDiffer, otherDiffer } = volLookahead();
    assert.equal(otherDiffer, 0, "ngoài `checks`, kết quả tại t không được phụ thuộc nến sau t");
    assert.ok(checksDiffer >= 1, "ghi nhận: `checks` (ô khối lượng) có phụ thuộc nến sau t — nếu engine được sửa, đổi khẳng định này");
  } finally { setPsv2Fixes(prev); }
});
test("T-230 I10: ô khối lượng cắt ở t — `checks` không còn phụ thuộc nến sau t", () => {
  const prev = setPsv2Fixes(["I10"]);
  try { assert.deepEqual(volLookahead(), { checksDiffer: 0, otherDiffer: 0 }); } finally { setPsv2Fixes(prev); }
});

// ───── Kiểm đột biến cho đỉnh ba ─────
function tripleFailures({ preparePattern: prep, scanPatterns: sp }) {
  const fails = [], run = (bars, t) => sp(prep(bars.slice(0, t + 1)), t, { includeStale: true, maxOut: 20 });
  const ok = tripleTop(), p = run(ok.bars, ok.j + 1).find((x) => x.type === "TRIPLE_TOP");
  if (!p || p.state !== "CONFIRMED") fails.push("dương: không xác nhận");
  const bad = tripleTop({ peak3: 216 });
  for (const t of [bad.j, bad.j + 1, bad.j + 2]) if (run(bad.bars, t).find((x) => x.type === "TRIPLE_TOP")?.state === "CONFIRMED") fails.push("suýt đạt bị nhận: đỉnh 3 lệch 8%");
  const lax = tripleTop({ hold: false });
  for (const t of [lax.j, lax.j + 1, lax.j + 2]) if (run(lax.bars, t).find((x) => x.type === "TRIPLE_TOP")?.state === "CONFIRMED") fails.push("suýt đạt bị nhận: không giữ 2 nến");
  return [...new Set(fails)];
}
test("kiểm đột biến: bộ đối chiếu đỉnh ba bắt đột biến cài sẵn (ngưỡng lệch đỉnh 3% -> 20%, giữ 2 nến -> 1)", async () => {
  assert.deepEqual(tripleFailures({ preparePattern, scanPatterns }), [], "engine thật không có thất bại");
  const missed = [];
  for (const [name, m] of Object.entries({
    "nới ngưỡng lệch đỉnh ba (3% -> 20%)": { file: "strategies/pring/config.js", from: "triple: { peakTol: 0.03 }", to: "triple: { peakTol: 0.2 }" },
    "bỏ yêu cầu giữ 2 nến (holdBars 2 -> 1)": { file: "strategies/pring/config.js", from: "holdBars: 2,", to: "holdBars: 1," },
  })) {
    const { engine, cleanup } = await loadMutant([m]);
    try { if (tripleFailures(engine).length === 0) missed.push(name); } finally { cleanup(); }
  }
  assert.deepEqual(missed, [], `đột biến không bị bắt: ${missed.join(" | ")}`);
});
