// T-342: tay cầm tham khảo và đường chữ U trên chart — chỉ hiển thị.
import { describe, expect, it } from "vitest";
import { avgVolume, referenceHandle, uCurve } from "./cupDrawV2";
import { cupHandleSceneV2Items } from "../chart/cupHandleSceneV2";
import type { CupGeometry } from "./cupGeometry";
import type { OhlcvBar } from "../types";

const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
/** Nội suy giá đóng cửa qua các mốc [phiên, giá]; cao / thấp = đóng ± 100. */
function series(legs: [number, number][]): OhlcvBar[] {
  const out: OhlcvBar[] = [];
  for (let j = 1; j < legs.length; j++) {
    const [i0, p0] = legs[j - 1], [i1, p1] = legs[j];
    for (let i = i0 + (j > 1 ? 1 : 0); i <= i1; i++) {
      const c = p0 + ((p1 - p0) * (i - i0)) / (i1 - i0);
      out.push({ date: day(i), open: c, high: c + 100, low: c - 100, close: c, volume: 1000 });
    }
  }
  return out;
}
// Đà tăng 40→66, cốc xuống 41, lên 63 (phiên 140), lùi về 56.
const BARS = series([[0, 40_000], [30, 66_000], [80, 41_000], [140, 63_000], [155, 56_000], [170, 58_000]]);
const cup = (over: Partial<CupGeometry> = {}) => ({
  engine: "cup-handle-2.1.0", status: "FORMING", statusLabel: "Cốc đang hình thành", tier: "extended", tierLabel: "Mở rộng",
  priorLow: { date: day(0), price: 39_900 }, leftLip: { date: day(30), price: 66_100 }, cupLow: { date: day(80), price: 40_900 },
  rightLip: { date: day(170), price: 58_000 }, handleLow: null, pivot: 66_200, tick: 100, baseMid: 53_500, handleMid: null,
  setupGainPct: 66, depthPct: 38, handleDepthPct: null, offLeftPct: -12, cupBars: 140, cupWeeks: 28, handleBars: null, bottomFracPct: 28,
  stages: [], curve: [], handleLines: null, volume: { v50: null, segments: [] }, checklist: [], std: 50, breakout: null, ...over,
}) as CupGeometry;

describe("T-342 — tay cầm tham khảo", () => {
  it("đỉnh sau đáy làm môi phải, đo nhịp lùi, điểm mua = đỉnh + 1 bước; quá 25 phiên thì ghi rõ", () => {
    const h = referenceHandle(cup(), BARS)!;
    expect(BARS[h.r].date).toBe(day(140));
    expect(h.peak).toBe(63_100);
    expect(h.buy).toBe(63_200);
    expect(h.trough).toBe(55_900);
    expect(h.depth).toBeCloseTo(11.4, 1);
    expect(h.bars).toBe(30);
    expect(h.tooLong).toBe(true);
    // Kênh bao trọn giá của đoạn tay cầm.
    const n = h.bars;
    BARS.slice(h.r).forEach((x, k) => {
      expect(x.high).toBeLessThanOrEqual(h.top[0] + ((h.top[1] - h.top[0]) * k) / n + 1e-6);
      expect(x.low).toBeGreaterThanOrEqual(h.bottom[0] + ((h.bottom[1] - h.bottom[0]) * k) / n - 1e-6);
    });
  });

  it("không dựng khi bộ lọc đã có trạng thái khác, lùi quá sâu, đỉnh còn thấp hoặc chưa đủ phiên", () => {
    expect(referenceHandle(cup({ status: "SETUP" }), BARS)).toBeNull();
    expect(referenceHandle(cup(), series([[0, 40_000], [30, 66_000], [80, 41_000], [140, 63_000], [155, 50_000]]))).toBeNull();
    expect(referenceHandle(cup(), series([[0, 40_000], [30, 66_000], [80, 41_000], [140, 52_000], [155, 50_000]]))).toBeNull();
    expect(referenceHandle(cup(), BARS.slice(0, 143))).toBeNull();
  });

  it("đường chữ U đi qua ba mốc, đơn điệu hai bên, phẳng nhất ở đáy", () => {
    const c = uCurve(BARS, 30, 80, 140, 66_100, 40_900, 63_100);
    expect(c).toHaveLength(111);
    expect([c[0].price, c[50].price, c[c.length - 1].price]).toEqual([66_100, 40_900, 63_100]);
    for (let k = 1; k <= 50; k++) expect(c[k].price).toBeLessThan(c[k - 1].price);
    for (let k = 51; k < c.length; k++) expect(c[k].price).toBeGreaterThan(c[k - 1].price);
    expect(c[49].price - c[50].price).toBeLessThan(c[0].price - c[1].price);
    expect(uCurve(BARS, 80, 30, 140, 1, 0, 1)).toEqual([]);
    expect(avgVolume(BARS, 0, 10)).toBe(1000);
    expect(avgVolume(BARS, 10, 5)).toBeNull();
  });

  it("scene: có điểm mua tham khảo, vẫn giữ pivot của bộ lọc; không có kế hoạch lệnh khi đang hình thành", () => {
    const items = cupHandleSceneV2Items(cup(), BARS, { stop: 60_000, target: 80_000, buyZoneTop: 69_000 });
    const labels = items.flatMap((x) => ("label" in x && x.label ? [x.label.text] : []));
    expect(labels).toEqual(expect.arrayContaining([expect.stringContaining("Điểm mua 63.200 — bộ lọc chưa nhận"), expect.stringContaining("Pivot của bộ lọc 66.200"),
      expect.stringContaining("③ Môi phải 63.100"), expect.stringContaining("(quá 25)")]));
    expect(labels.some((t) => /Cắt lỗ|Mục tiêu|Vùng mua/.test(t))).toBe(false);
    expect(items.some((x) => x.kind === "poly" && x.points.length === 111)).toBe(true);
  });

  it("điểm ngoài khung nến bị bỏ, không ném lỗi", () => {
    expect(() => cupHandleSceneV2Items(cup(), BARS.slice(100))).not.toThrow();
    expect(cupHandleSceneV2Items(cup(), [])).toEqual([]);
  });
});
