// T-236 PR C (FEATURE_TA_BRIEF_LEVELS): mức Pring đầy đủ cho Bản tin + lọc AI chặt hơn. Cờ tắt: y như main.
import test from "node:test";
import assert from "node:assert/strict";
import { fromPring, pringExtra } from "../src/market/strategies/patternNotes.js";
import { explainKey, explainPrompt, vetSentences } from "../src/market/strategies/patternExplain.js";
import { FEATURE_DEFAULTS } from "../src/market/featureFlags.js";

const withFlag = (on, fn) => {
  const prev = process.env.FEATURE_TA_BRIEF_LEVELS;
  try { if (on) process.env.FEATURE_TA_BRIEF_LEVELS = "1"; else delete process.env.FEATURE_TA_BRIEF_LEVELS; return fn(); }
  finally { if (prev == null) delete process.env.FEATURE_TA_BRIEF_LEVELS; else process.env.FEATURE_TA_BRIEF_LEVELS = prev; }
};

// Tam giác đối xứng SAB 25/12 (đo trên Gateway): phá vỡ đóng 44.900, ngưỡng đường ≈ 44.320, mục tiêu 1 = 61.342,87, pullback.
const sab = {
  timeframe: "D", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", familyLabel: "Tam giác", dir: "bull", state: "PULLBACK", stateLabel: "Pullback về điểm phá vỡ",
  score: 91, startDate: "2026-01-15", endDate: "2026-11-20", points: [], lines: [], checks: [],
  levelNow: 42_800, levelAtBreakout: 44_320.4, distancePct: (43_900 / 42_800 - 1) * 100, invalidation: null, failLevel: 43_160.71,
  breakout: { date: "2026-11-24", price: 44_900, volRatio: 1.8 }, pullbackDate: "2026-12-02",
  targets: [61_342.87, 84_902], plan: { entry: 44_500, stop: 43_160.71, target: 61_342.87, rr: 3.2 },
};

test("mặc định tắt; cờ tắt thì fromPring không có trường pring (Smart Note y như main)", () => {
  assert.equal(FEATURE_DEFAULTS.taBriefLevels, false);
  withFlag(false, () => assert.equal("pring" in fromPring(sab, null), false));
});

test("cờ bật: pring mang ngưỡng phá vỡ thật, failLevel, ngày pullback; levels giữ nguyên", () => {
  const off = withFlag(false, () => fromPring(sab, null));
  const on = withFlag(true, () => fromPring(sab, null));
  assert.deepEqual(on.levels, off.levels, "levels không đổi → Smart Note không đổi");
  assert.equal(on.levels.find((l) => l.kind === "pivot").price, 44_900, "levels vẫn là giá đóng phiên phá vỡ (L4 chỉ sửa ở Bản tin)");
  assert.deepEqual(on.pring, {
    levelAtBreakout: 44_320.4, levelNow: 42_800, breakoutDate: "2026-11-24", breakoutClose: 44_900,
    failLevel: 43_160.71, invalidation: null, pullbackDate: "2026-12-02", pctFromBreakout: -0.95,
  });
});

test("pringExtra: thiếu dữ liệu → null, không ra NaN", () => {
  assert.deepEqual(pringExtra({ breakout: null }), { levelAtBreakout: null, levelNow: null, breakoutDate: null, breakoutClose: null, failLevel: null, invalidation: null, pullbackDate: null, pctFromBreakout: null });
});

test("S7: cờ bật thì lời nhắc không còn nhãn 'Dừng lỗ'; cờ tắt giữ như cũ", () => {
  const m = withFlag(false, () => fromPring(sab, null));
  assert.match(withFlag(false, () => explainPrompt("SAB", [m])), /Dừng lỗ 43\.161/);
  const p = withFlag(true, () => explainPrompt("SAB", [m]));
  assert.doesNotMatch(p, /Dừng lỗ/);
  assert.match(p, /Vô hiệu theo kế hoạch 43\.161/);
});

test("N1: cờ bật thì bỏ câu có 'tin cậy', '% thắng', 'dừng lỗ'; cờ tắt để lọt như cũ", () => {
  const src = [{ levels: [43_160.71], ratios: [], plan: [], checks: [10, 12], title: "x" }];
  const s = ["Mô hình có độ tin cậy cao với 10/12 tiêu chí.", "Đặt dừng lỗ ở 43.161.", "Tỷ lệ 60% thắng.", "Giá nằm trên mức 43.161."];
  assert.equal(withFlag(false, () => vetSentences(s, src, "SAB")).dropped.banned, 0);
  const on = withFlag(true, () => vetSentences(s, src, "SAB"));
  assert.equal(on.dropped.banned, 3);
  assert.deepEqual(on.kept, ["Giá nằm trên mức 43.161."]);
});

test("đổi cờ thì đổi khoá đệm (không trả câu đã đệm theo luật cũ)", () => {
  const ms = [{ id: "a", status: "PULLBACK" }];
  assert.notEqual(withFlag(false, () => explainKey("SAB", "2026-12-25", ms)), withFlag(true, () => explainKey("SAB", "2026-12-25", ms)));
});
