
import { describe, expect, it } from "vitest";
import { analyze3 } from "../quant-core/mtf3/frame";
import { baseAt } from "../quant-core/mtf3/bases";
import type { Swing3 } from "../quant-core/mtf3/structure";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeContext } from "./timeContext";
import { structureTime, swingTime } from "./structureTime";

function fixture(n: number) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]);

  const ctx = buildTimeContext({
    ticker: "TEST",
    bars,
    observedAt: Date.parse(`${bars[n - 1].date}T16:00:00+07:00`),
    priceBasis: "Giá giả lập",
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2030-12-31",
      holidays: new Set(),
    },
  });

  return { ctx, bars, a: analyze3(bars) };
}

describe("Tuổi cấu trúc MTF3", () => {
  it("mã dưới 30 D không công bố tuổi nhịp", () => {
    const { ctx, a } = fixture(29);
    const result = structureTime(ctx, a);

    expect(result.D.minor.age.quality).toBe("na");
    expect(result.D.base.bars.quality).toBe("na");
    expect(result.D.dow.age.quality).toBe("na");
  });

  it("không sử dụng pivot chưa xác nhận", () => {
    const { ctx } = fixture(40);

    const swings: Swing3[] = [
      { kind: "L", index: 10, confirmedIndex: 14, price: 80 },
      { kind: "H", index: 25, confirmedIndex: 29, price: 120 },
      { kind: "L", index: 37, confirmedIndex: 42, price: 90 },
    ];

    const r = swingTime(ctx, "D", swings);

    expect(r.direction.value).toBe("DOWN");
    expect(r.age.value).toBe(14);
    expect(r.knownAge.value).toBe(10);
    expect(r.previousDuration.value).toBe(15);
    expect(r.durationRatio.value).toBeCloseTo(14 / 15);
    expect(r.completed.value).toHaveLength(1);
    expect(r.history.n.value).toBe(0);
  });

  it("tuổi nhịp bằng chỉ số hiện tại trừ chỉ số pivot", () => {
    const { ctx, a } = fixture(150);
    const swing = a.D.minor[a.D.minor.length - 1];
    const result = structureTime(ctx, a);

    expect(result.D.minor.age.value).toBe(149 - swing.index);
    expect(result.D.minor.knownAge.value).toBe(149 - swing.confirmedIndex);
  });

  it("nền giữ nguyên số nến và số tuần của engine", () => {
    const { ctx, a } = fixture(150);
    const base = baseAt(a.D, 149);
    const result = structureTime(ctx, a).D.base;

    expect(base).not.toBeNull();
    expect(result.bars.value).toBe(base?.bars);
    expect(result.engineWeeks.value).toBe(base?.weeks);
    expect(result.start.value).toBe(a.D.r.bars[base!.start].date);
    expect(result.calendarWeeks.value).toBeGreaterThan(0);
  });

  it("chỉ dùng nhịp hoàn tất cùng hướng, bỏ nhịp đầu bị cắt", () => {
    const { ctx } = fixture(300);

    const swings: Swing3[] = Array.from({ length: 46 }, (_, i) => ({
      kind: i % 2 === 0 ? "L" : "H",
      index: 15 + i * 5,
      confirmedIndex: 17 + i * 5,
      price: i % 2 === 0 ? 90 : 110,
    }));

    const r = swingTime(ctx, "D", swings);

    expect(r.direction.value).toBe("DOWN");
    expect(r.history.n.value).toBe(22);
    expect(r.history.percentile.value).toBe(100);
    expect(r.completed.value).toHaveLength(8);
  });

  it("kết quả W không sử dụng pivot của tuần chưa đóng", () => {
    const { ctx, a } = fixture(300);
    const w = structureTime(ctx, a).W.minor;
    const t = ctx.closedWeekly.length - 1;

    const confirmed = a.W.minor.filter(s => s.confirmedIndex <= t);
    const pivot = confirmed[confirmed.length - 1];

    if (pivot) {
      expect(w.age.value).toBe(t - pivot.index);
      expect(w.confirmedDate.value! <= ctx.asOfSession).toBe(true);
    } else {
      expect(w.age.value).toBeNull();
    }
  });
});
