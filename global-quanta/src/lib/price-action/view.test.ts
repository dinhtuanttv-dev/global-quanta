// @vitest-environment node
// PA2: dữ liệu tab Price Action — đọc kết quả engine, không tính lại; F1 (nến chưa đóng) tính đúng số phiên.
import { describe, expect, it } from "vitest";
import { analyzeMarketPriceAction, isWeeklyBarClosed, isBarClosed, sessionsSinceTrigger } from "./market.ts";
import { buildPaView, PA_PATTERN_WINDOW, PA_STUDY_HORIZONS } from "./view.ts";
import { paParityBars } from "./paParityFixture.ts";
import { eventStudy } from "./backtest.ts";

const bars = paParityBars(7, 24_000);
const run = (closed: boolean) => analyzeMarketPriceAction({ bars, ticker: "NAF", priceBasis: "ADJUSTED_CUMULATIVE", venue: "HOSE", closed })!;

describe("nến tuần đã đóng / số phiên từ kích hoạt", () => {
  it("tuần (ngày thứ Hai) đóng khi thứ Sáu của tuần đã qua 15:15", () => {
    expect(isWeeklyBarClosed("2026-12-14", "2026-12-18T08:14:00Z")).toBe(false); // thứ Sáu 15:14
    expect(isWeeklyBarClosed("2026-12-14", "2026-12-18T08:15:00Z")).toBe(true);
    expect(isWeeklyBarClosed("2026-12-14", "2026-12-16T10:00:00Z")).toBe(false); // giữa tuần
    expect(isWeeklyBarClosed("2026-12-07", "2026-12-16T10:00:00Z")).toBe(true);
    expect(isWeeklyBarClosed("x", "2026-12-16T10:00:00Z")).toBe(false);
    expect([isBarClosed("D", "2026-12-15", "2026-12-16T01:00:00Z"), isBarClosed("1H", "2026-12-15", "2026-12-16T01:00:00Z")]).toEqual([true, false]);
  });
  it("nến chưa đóng cộng 1 phiên", () => {
    expect([sessionsSinceTrigger(10, 10, true), sessionsSinceTrigger(10, 10, false), sessionsSinceTrigger(8, 10, false)]).toEqual([0, 1, 3]);
  });
});

describe("buildPaView", () => {
  it("null khi chưa có kết quả sẵn sàng", () => {
    expect(buildPaView(null, bars, true)).toBeNull();
    const short = analyzeMarketPriceAction({ bars: bars.slice(0, 3), ticker: "NAF", priceBasis: null, venue: "HOSE", closed: true });
    expect(buildPaView(short, bars.slice(0, 3), true)).toBeNull();
  });
  it("vùng đang hiệu lực xếp theo khoảng cách tới giá, biên = biên đã biết tại nến cuối", () => {
    const r = run(true), v = buildPaView(r, bars, true)!;
    expect(v.zones.length).toBeGreaterThan(0);
    const d = v.zones.map((z) => Math.abs(z.distance));
    expect(d).toEqual([...d].sort((a, b) => a - b));
    for (const z of v.zones) {
      expect(z.low).toBeLessThanOrEqual(z.high);
      expect(z.strength).toBeGreaterThanOrEqual(0); expect(z.strength).toBeLessThanOrEqual(1);
      expect(z.distance).toBeCloseTo((z.mid - v.lastClose!) / v.lastClose!, 12);
    }
    expect(v.zones.some((z) => z.role === "support")).toBe(true);
  });
  it("mẫu nến trong 20 phiên, mới nhất trước; đỉnh/đáy mới nhất trước, tối đa 8", () => {
    const r = run(true), v = buildPaView(r, bars, true)!, i = r.trend.asOfIndex;
    expect(v.patterns.length).toBeGreaterThan(0);
    for (const p of v.patterns) expect(i - p.pattern.confirmedIndex).toBeLessThan(PA_PATTERN_WINDOW);
    const idx = v.patterns.map((p) => p.pattern.confirmedIndex);
    expect(idx).toEqual([...idx].sort((a, b) => b - a));
    expect(v.swings.length).toBeLessThanOrEqual(8);
    expect(v.swings.map((s) => s.originIndex)).toEqual([...v.swings.map((s) => s.originIndex)].sort((a, b) => b - a));
  });
  it("thống kê quá khứ = eventStudy trên các setup MUA đã kích hoạt, phí 22,5 bps/chiều", () => {
    const r = run(true), v = buildPaView(r, bars, true, 0.07)!;
    const bull = r.setups.filter((s) => s.direction === "bullish" && s.state === "triggered");
    expect(v.study?.triggered).toBe(bull.length);
    expect(v.study?.summary).toEqual(eventStudy(bars, bull, { horizons: PA_STUDY_HORIZONS, feeBpsPerSide: 22.5, slippageBpsPerSide: 0, limitPct: 0.07 }).summary);
  });
  it("F1: nến chưa đóng -> setup kích hoạt ở phiên cuối của engine là '1 phiên trước'", () => {
    const r = run(false), v = buildPaView(r, bars, false)!;
    const trig = r.setups.filter((s) => s.state === "triggered").sort((a, b) => b.stateIndex - a.stateIndex)[0];
    expect(trig).toBeTruthy();
    const side = trig.direction === "bullish" ? v.buy : v.sell;
    const ago = r.trend.asOfIndex - trig.stateIndex + 1;
    expect(ago).toBeLessThan(5); // mẫu cố định: setup mới nhất nằm trong cửa sổ "vừa kích hoạt"
    expect(side.recent?.setup.id).toBe(trig.id);
    expect(side.recent?.sessionsAgo).toBe(ago);
    expect(buildPaView(run(true), bars, true)!.patterns[0].sessionsAgo).toBe(0);
    expect(v.closed).toBe(false);
  });
});

describe("lớp bảo vệ hiển thị: setup có mức không nhất quán bị ẩn (F4 đã sửa trong engine 2.0.1, xem setupsF4.test.ts)", () => {
  const b = paParityBars(7, 20_000);
  const r = analyzeMarketPriceAction({ bars: b, ticker: "X", priceBasis: "A", venue: "HOSE", closed: true })!;
  it("engine 2.0.1: không còn setup ngược mức; setup bán inside bar đang chờ hiện bình thường", () => {
    const v = buildPaView(r, b, true)!;
    expect(v.sell.hiddenInconsistent).toBe(0);
    expect(v.buy.hiddenInconsistent).toBe(0);
    expect(v.sell.pending?.setup.patternId).toBe("INSIDE_BAR");
  });
  it("nếu engine trả setup ngược mức (giả lập), tab ẩn nó và đếm", async () => {
    const { setupLevelsConsistent } = await import("./view.ts");
    const pend = r.setups.find((s) => s.direction === "bearish" && s.state === "forming")!;
    const flipped = { ...pend, entryReference: pend.invalidationLevel! + 100 };
    expect(setupLevelsConsistent(flipped)).toBe(false);
    const v = buildPaView({ ...r, setups: r.setups.map((s) => (s.id === pend.id ? flipped : s)) }, b, true)!;
    expect(v.sell.pending?.setup.id).not.toBe(pend.id);
    expect(v.sell.hiddenInconsistent).toBe(1);
  });
});
