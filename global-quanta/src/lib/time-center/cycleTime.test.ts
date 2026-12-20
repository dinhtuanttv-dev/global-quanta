
import { describe, expect, it } from "vitest";
import { CYCLE3D_CONFIG } from "../quant-core/cycle3d/core/config";
import { timeCycleLast } from "../quant-core/cycle3d/schools/timeCycleCore";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeContext } from "./timeContext";
import { cycleMinBars, cycleReading, cycleTime } from "./cycleTime";

function fixture(n: number, flat = false) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]).map((b, i) => {
    const c = flat ? 100 : 100 + 9 * Math.sin(i / 4) + i / 100;

    return {
      ...b,
      open: c,
      high: c + 1,
      low: c - 1,
      close: c,
    };
  });

  return buildTimeContext({
    ticker: "TEST",
    bars,
    priceBasis: "Giá giả lập",
    observedAt: Date.parse(`${bars[n - 1].date}T16:00:00+07:00`),
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set(),
    },
  });
}

describe("Chu kỳ Cycle3D v1.3", () => {
  it("dùng đúng cấu hình hoạt động", () => {
    expect(cycleMinBars(CYCLE3D_CONFIG.timeCycle.D)).toBe(151);
    expect(cycleMinBars(CYCLE3D_CONFIG.timeCycle.W)).toBe(101);
  });

  it("150 D không có P", () => {
    const r = cycleReading(fixture(150), "D");

    expect(r.period.quality).toBe("na");
    expect(r.phaseDeg.value).toBeNull();
  });

  it("151 D có P trùng lõi Cycle3D", () => {
    const ctx = fixture(151);
    const r = cycleReading(ctx, "D");

    const oracle = timeCycleLast(
      ctx.closedDaily.map(b => b.close),
      CYCLE3D_CONFIG.timeCycle.D,
    );

    expect(r.period.value).not.toBeNull();
    expect(r.period.value).toBe(oracle?.period);
    expect(r.phaseDeg.value).toBeCloseTo(oracle!.phaseDeg!, 8);
    expect(r.strength.value).toBeCloseTo(oracle!.strength, 8);
  });

  it("100 W chưa có chu kỳ tuần", () => {
    const ctx = fixture(505);

    expect(ctx.closedWeekly).toHaveLength(100);
    expect(cycleReading(ctx, "W").period.value).toBeNull();
  });

  it("101 W có chu kỳ tuần và giữ trạng thái không rõ nếu yếu", () => {
    const ctx = fixture(506);
    const r = cycleReading(ctx, "W");

    const oracle = timeCycleLast(
      ctx.closedWeekly.map(b => b.close),
      CYCLE3D_CONFIG.timeCycle.W,
    );

    expect(ctx.closedWeekly).toHaveLength(101);
    expect(r.period.value).toBe(oracle?.period);
    expect(r.state.value).toBe(oracle?.state);
    expect(r.period.value).not.toBeNull();

    if (oracle?.state === "KHONG_RO") {
      expect(r.period.quality).toBe("partial");
    }
  });

  it("không có cửa sổ dù lõi nội bộ nhận ra chu kỳ mạnh", () => {
    const ctx = fixture(750);
    const result = cycleTime(ctx);

    expect(result.D.window.value).toBeNull();
    expect(result.W.window.value).toBeNull();
    expect(result.W.window.quality).toBe("na");

    const json = JSON.stringify(result);

    expect(json).not.toContain("nextTrough");
    expect(json).not.toContain("fromIndex");
    expect(json).not.toContain("toIndex");
  });

  it("chuỗi phẳng không sinh chu kỳ giả", () => {
    const r = cycleReading(fixture(300, true), "D");

    expect(r.period.value).toBeNull();
    expect(r.phaseDeg.value).toBeNull();
    expect(r.stability.value).toBeNull();
  });

  it("độ ổn định không cộng P hiện tại vào mẫu", () => {
    const r = cycleReading(fixture(171), "D");

    expect(r.periodHistory.n.value).toBe(20);
    expect(r.periodHistory.p25.value).not.toBeNull();
    expect(r.periodHistory.p75.value).not.toBeNull();
    expect(r.stability.value).toBeGreaterThanOrEqual(0);
    expect(r.stability.value).toBeLessThanOrEqual(1);
  });

  it("mã mới không có chu kỳ", () => {
    const r = cycleTime(fixture(29));

    expect(r.D.period.value).toBeNull();
    expect(r.W.period.value).toBeNull();
  });
});
