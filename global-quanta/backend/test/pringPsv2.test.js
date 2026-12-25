// T-230 Pattern Scanner v2 tinh chỉnh: công tắc FEATURE_PSV2 / PSV2_FIXES (pring/fixes.js) và từng bản sửa trên chuỗi tổng hợp có
// đáp án biết trước. Mỗi ca kiểm cả hai phía: TẮT = lỗi cũ còn nguyên (y như main), BẬT = đã sửa.
import test from "node:test";
import assert from "node:assert/strict";
import { PATTERN_ENGINE, pickBidir, preparePattern, scanPatterns } from "../src/market/strategies/pring/index.js";
import { lifecycle } from "../src/market/strategies/pring/lifecycle.js";
import { parseFixes, patternEngineVersion, PSV2_DEFAULT, setPsv2Fixes } from "../src/market/strategies/pring/fixes.js";
import { summarizePattern } from "../src/market/strategies/patternScan.js";
import { FEATURE_DEFAULTS, readFeatureFlags } from "../src/market/featureFlags.js";

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function series(legs) {
  const n = legs[legs.length - 1][0] + 1, out = [];
  for (let i = 0; i < n; i++) {
    let j = 1; while (legs[j][0] < i) j++;
    const [i0, p0] = legs[j - 1], [i1, p1] = legs[j];
    const c = p0 + ((p1 - p0) * (i - i0)) / (i1 - i0 || 1);
    const o = i ? out[i - 1].close : c;
    out.push({ date: day(i), open: o, high: Math.max(o, c) * 1.006, low: Math.min(o, c) * 0.994, close: c, volume: 1_000_000 });
  }
  return out;
}
/** Chạy fn với tập bản sửa cho trước rồi khôi phục. */
const withFixes = (list, fn) => { const prev = setPsv2Fixes(list); try { return fn(); } finally { setPsv2Fixes(prev); } };

test("công tắc: mặc định tắt, PATTERN_ENGINE = pring/P4; bật = bộ mặc định (không gồm I03); PSV2_FIXES chọn tập con", () => {
  assert.equal(FEATURE_DEFAULTS.psv2, false);
  assert.equal(readFeatureFlags({}).psv2, false);
  assert.equal(readFeatureFlags({ FEATURE_PSV2: "1" }).psv2, true);
  assert.equal(PATTERN_ENGINE, "pring/P4");
  assert.deepEqual([...parseFixes({})], []);
  assert.deepEqual([...parseFixes({ PSV2_FIXES: "I01" })], [], "không bật FEATURE_PSV2 thì PSV2_FIXES vô hiệu");
  const def = parseFixes({ FEATURE_PSV2: "1" });
  assert.deepEqual([...def].sort(), [...PSV2_DEFAULT].sort());
  assert.equal(def.has("I03"), false);
  assert.deepEqual([...parseFixes({ FEATURE_PSV2: "on", PSV2_FIXES: "i03, I01;xx" })].sort(), ["I01", "I03"]);
  withFixes([], () => assert.equal(patternEngineVersion(), "pring/P4"));
  withFixes(["I05", "I01"], () => assert.equal(patternEngineVersion(), "pring/P5:I01,I05"));
});

test("I01: tam giác phá vỡ sau đỉnh (hai biên đã cắt nhau) — tắt: vẫn XÁC NHẬN; bật: HẾT HẠN", () => {
  // đường phá 100 ngang, đỉnh tam giác ở phiên 66; giá nằm dưới tới phiên 72 rồi vượt 104 và giữ
  const S = preparePattern(series([[0, 95], [60, 98], [72, 98.5], [74, 104], [80, 105]]));
  const g = { dir: 1, family: "triangle", startIdx: 20, endIdx: 60, apexIdx: 66, level: () => 100, opposite: () => 97, height: Math.log(100 / 90), invalidation: null };
  const off = withFixes([], () => lifecycle(S, 80, g));
  assert.equal(off.state, "CONFIRMED");
  assert.ok(off.breakoutIdx > g.apexIdx, "lỗi cũ: phá vỡ được nhận sau đỉnh");
  const on = withFixes(["I01"], () => lifecycle(S, 80, g));
  assert.equal(on.state, "EXPIRED");
  assert.equal(on.breakoutIdx, null);
});

test("I03: đạt mục tiêu 1× rồi quay lại > 50% thân — tắt: THẤT BẠI; bật: giữ ĐẠT MỤC TIÊU 1×", () => {
  const S = preparePattern(series([[0, 95], [60, 99], [61, 99], [62, 103], [63, 104], [75, 115], [90, 112], [110, 93]]));
  const g = { dir: 1, startIdx: 30, endIdx: 61, level: () => 100, opposite: () => 90, height: Math.log(100 / 90), invalidation: null };
  const off = withFixes([], () => lifecycle(S, 110, g));
  assert.equal(off.state, "FAILED");
  assert.ok(off.targetsHit.length >= 1, "lỗi cũ: đã đạt T1 trước khi bị gán thất bại");
  const on = withFixes(["I03"], () => lifecycle(S, 110, g));
  assert.equal(on.state, "TARGET1");
  assert.equal(on.failIdx, null);
});

test("I05: tam giác tăng đóng cửa thủng biên dưới trước khi phá lên — tắt: XÁC NHẬN; bật: THẤT BẠI trước phá vỡ", () => {
  const S = preparePattern(series([[0, 95], [60, 97], [61, 96], [64, 86], [70, 88], [78, 103], [85, 106]]));
  const g = { dir: 1, startIdx: 20, endIdx: 60, level: () => 100, opposite: (i) => 90 + 0.05 * (i - 20), height: Math.log(100 / 90), invalidation: null, oppositeFail: true };
  const off = withFixes([], () => lifecycle(S, 85, g));
  assert.equal(off.state, "CONFIRMED");
  const on = withFixes(["I05"], () => lifecycle(S, 85, g));
  assert.equal(on.state, "FAILED");
  assert.equal(on.breakoutIdx, null);
  assert.match(on.failReason, /biên đối diện/);
});

test("I04: hai chiều — lên giả rồi thủng xuống thật: tắt giữ hướng LÊN đã thất bại; bật chọn hướng XUỐNG còn hiệu lực", () => {
  const S = preparePattern(series([[0, 95], [60, 96], [61, 102], [62, 98], [66, 96], [68, 88], [75, 84]]));
  const base = { startIdx: 20, endIdx: 60, height: Math.log(100 / 90), invalidation: null, bidirectional: true, trendUp: true };
  const up = { ...base, dir: 1, level: () => 100, opposite: () => 90 }, dn = { ...base, dir: -1, level: () => 90, opposite: () => 100 };
  const arr = [{ g: up, lc: lifecycle(S, 75, up) }, { g: dn, lc: lifecycle(S, 75, dn) }];
  assert.equal(arr[0].lc.state, "FAILED");
  assert.notEqual(arr[1].lc.state, "FAILED");
  assert.ok(arr[1].lc.breakoutIdx != null);
  assert.equal(withFixes([], () => pickBidir(arr)).g.dir, 1);
  assert.equal(withFixes(["I04"], () => pickBidir(arr)).g.dir, -1);
});

test("tóm tắt (WARN, M5): tiêu chí chưa biết (ok = null) không đếm là đạt", () => {
  const p = { checks: [{ key: "a", ok: true }, { key: "hold", ok: null }, { key: "trend", ok: null }, { key: "div", ok: null }, { key: "vol", ok: false }], targets: [], targetsHit: [] };
  const off = withFixes([], () => summarizePattern(p));
  assert.deepEqual([off.checksOk, off.checksTotal], [4, 5]);
  const on = withFixes(["WARN"], () => summarizePattern(p));
  assert.deepEqual([on.checksOk, on.checksTotal], [1, 2]);
  assert.equal("warnings" in off, false);
});

test("I16 (T-231 S5): thị trường tăng · tam giác giảm phá LÊN (ảnh mẫu Elliott) — tắt: không nhận; bật: Tam giác giảm hướng lên, xác nhận", () => {
  // xu hướng tăng tới 100, rồi đáy ngang 80 + đỉnh thấp dần (96, 92, 88), cuối cùng vượt biên trên và giữ
  const legs = [[0, 60], [30, 100], [45, 80], [60, 96], [75, 80], [90, 92], [105, 80.3], [115, 88], [120, 97], [124, 99]];
  const S = preparePattern(series(legs));
  const found = (fx) => withFixes(fx, () => scanPatterns(S, 124)).filter((p) => p.type === "DESC_TRIANGLE" && p.dir === "bull");
  assert.equal(found([]).length, 0, "lỗi cũ: tam giác giảm luôn hướng xuống");
  const on = found(["I16"]);
  assert.equal(on.length, 1);
  assert.equal(on[0].state, "CONFIRMED");
  assert.equal(on[0].role, "continuation");
  // I16 không nằm trong bộ mặc định (FEATURE_PSV2 đã bật trên production)
  assert.equal(PSV2_DEFAULT.includes("I16"), false);
  assert.equal(PSV2_DEFAULT.includes("I16W"), false);
});

test("I16WU (T-232): chỉ nêm tăng được xét thêm hướng LÊN; nêm giảm phá xuống vẫn cần I16W; không vào bộ mặc định", () => {
  // nêm tăng (hai biên đi lên, hội tụ) rồi vượt biên trên
  const up = [[0, 50], [20, 80], [35, 92], [50, 85], [65, 96], [80, 90], [95, 99], [105, 94], [112, 101.5], [118, 104], [124, 105]];
  const dn = up.map(([t, p]) => [t, 200 - p]); // lật dọc: nêm giảm phá xuống
  const at = (legs, fx) => { const S = preparePattern(series(legs)); return withFixes(fx, () => scanPatterns(S, S.n - 1)); };
  const rwBull = (ps) => ps.filter((p) => p.type === "RISING_WEDGE" && p.dir === "bull");
  const fwBear = (ps) => ps.filter((p) => p.type === "FALLING_WEDGE" && p.dir === "bear");
  assert.equal(rwBull(at(up, [])).length, 0, "lỗi cũ: nêm tăng chỉ phá xuống");
  assert.equal(rwBull(at(up, ["I16WU"])).length, 1);
  assert.equal(fwBear(at(dn, ["I16WU"])).length, 0, "I16WU không mở hướng xuống cho nêm giảm");
  assert.equal(fwBear(at(dn, ["I16W"])).length, 1, "I16W (hai chiều) vẫn như cũ");
  assert.equal(PSV2_DEFAULT.includes("I16WU"), false);
});
