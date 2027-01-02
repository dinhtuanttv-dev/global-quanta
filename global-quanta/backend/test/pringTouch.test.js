// T-333 (FEATURE_PATTERN_TOUCH): điểm mô hình nằm trong hình không được coi là điểm chạm biên; cờ tắt thì kết quả y như cũ.
import test from "node:test";
import assert from "node:assert/strict";
import { preparePattern, scanPatterns } from "../src/market/strategies/pring/index.js";
import { fromPring } from "../src/market/strategies/patternNotes.js";

const day = (i) => new Date(Date.UTC(2024, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
function series(legs) {
  const n = legs[legs.length - 1][0] + 1, out = [];
  for (let i = 0; i < n; i++) {
    let j = 1; while (legs[j][0] < i) j++;
    const [i0, p0] = legs[j - 1], [i1, p1] = legs[j];
    const c = (p0 + ((p1 - p0) * (i - i0)) / (i1 - i0 || 1)) * (1 + 0.004 * Math.sin(i * 1.7));
    const o = i ? out[i - 1].close : c;
    out.push({ date: day(i), open: o, high: Math.max(o, c) * 1.006, low: Math.min(o, c) * 0.994, close: c, volume: 1_000_000 });
  }
  return out;
}
// Tam giác đối xứng: đáy 80 → (đáy cao 103, nằm trong hình) → 86 → 91; đỉnh 120 → 114 → 108.
const LEGS = [[0, 140], [40, 80], [60, 120], [72, 103], [82, 116], [100, 86], [118, 111], [136, 92], [150, 102], [156, 100]];
const scan = (on) => {
  const old = process.env.FEATURE_PATTERN_TOUCH;
  if (on) process.env.FEATURE_PATTERN_TOUCH = "1"; else delete process.env.FEATURE_PATTERN_TOUCH;
  try { const S = preparePattern(series(LEGS)); return scanPatterns(S, S.n - 1); }
  finally { if (old === undefined) delete process.env.FEATURE_PATTERN_TOUCH; else process.env.FEATURE_PATTERN_TOUCH = old; }
};
const inner = (p) => Math.abs(p.price / 103 - 1) < 0.02;
const pick = (r) => r.find((x) => x.type === "SYM_TRIANGLE" && x.points.some(inner));

test("cờ bật: đáy nằm trong hình có touch=false, điểm neo biên có touch=true; đi tiếp sang Smart Note", () => {
  const p = pick(scan(true));
  assert.ok(p, "phải có tam giác đối xứng chứa đáy trong hình");
  assert.equal(p.points.find(inner).touch, false);
  assert.ok(p.points.filter((x) => x.name.startsWith("Đáy") && x.touch === true).length >= 2);
  assert.ok(p.points.filter((x) => x.name.startsWith("Đỉnh") && x.touch === true).length >= 2);
  assert.equal(fromPring(p).points.find(inner).touch, false);
});

test("cờ tắt: không có trường touch; ngoài trường đó kết quả hai chế độ giống hệt", () => {
  const off = scan(false), on = scan(true);
  assert.ok(off.every((p) => p.points.every((x) => !("touch" in x))));
  const strip = (r) => r.map((p) => ({ ...p, points: p.points.map(({ touch, ...x }) => x) }));
  assert.deepEqual(strip(on), off);
});

test("vai-đầu-vai ngược: viền cổ đi lên phải ghi 'dốc lên' (trước đây ghi ngược 'dốc xuống')", () => {
  const S = preparePattern(series([[0, 140], [60, 100], [75, 112], [95, 90], [110, 114], [125, 101], [140, 116], [143, 121], [150, 126]]));
  const p = scanPatterns(S, S.n - 1).find((x) => x.family === "hs" && x.dir === "bull");
  assert.ok(p, "phải có vai-đầu-vai ngược");
  const [, t1, , t2] = p.points;
  assert.ok(t2.price > t1.price, "viền cổ của dữ liệu đi lên");
  assert.match(p.checks.find((c) => c.key === "neckSlope").label, /^Viền cổ dốc lên — phá vỡ ở điểm cao nhất/);
});
