
import { describe, expect, it } from "vitest";
import { analyze3 } from "../quant-core/mtf3/frame";
import type { Stage4 } from "../quant-core/mtf3/structure";
import { stagesMa30 } from "../quant-core/phaseCore/weinstein";
import { pathBars } from "../quant-core/cycle3d/structure/__fixtures__/synth";
import { buildTimeContext } from "./timeContext";
import {
  MTF_MIN_BARS,
  W30_MIN_BARS,
  stageReading,
  stageTime,
} from "./stageTime";

function fixture(n: number) {
  const bars = pathBars([[n, 0.001, 0.015, 1]]);

  const ctx = buildTimeContext({
    ticker: "TEST",
    bars,
    priceBasis: "Giá giả lập",
    observedAt: Date.parse(`${bars[n - 1].date}T16:00:00+07:00`),
    calendar: {
      version: "test",
      knownAt: 0,
      from: "2015-01-01",
      to: "2040-12-31",
      holidays: new Set(),
    },
  });

  const a = analyze3(bars);
  return { ctx, a, result: stageTime(ctx, a) };
}

describe("Stage MTF3 và Weinstein W30", () => {
  it("ngưỡng đúng theo cấu hình nguồn", () => {
    expect(MTF_MIN_BARS).toBe(220);
    expect(W30_MIN_BARS).toBe(34);
  });

  it("219 D chưa có Stage", () => {
    const { result } = fixture(219);

    expect(result.D.stage.quality).toBe("na");
    expect(result.D.age.value).toBeNull();
  });

  it("220 D cho phép đọc Stage và tuổi gốc", () => {
    const { result, a } = fixture(220);

    expect(result.D.stage.value).toBe(a.D.stage.stage[219]);
    expect(result.D.age.value).toBe(a.D.stage.stageAge[219]);
    expect(result.D.age.value).toBe(1);
    expect(result.M.stage.value).toBeNull();
  });

  it("33 W chưa có Weinstein MA30", () => {
    const { ctx, result } = fixture(170);

    expect(ctx.closedWeekly).toHaveLength(33);
    expect(result.W30.stage.value).toBeNull();
  });

  it("34 W có Weinstein MA30 và chưa có MTF MA200 tuần", () => {
    const { ctx, result } = fixture(171);
    const oracle = stagesMa30(ctx.closedWeekly.map(b => ({ ...b })));

    expect(ctx.closedWeekly).toHaveLength(34);
    expect(result.W30.stage.value).toBe(oracle.stage[33]);
    expect(result.W30.age.value).toBe(oracle.age[33]);
    expect(result.W.stage.value).toBeNull();
    expect(result.W30.knownAt.value).toBe(ctx.dataThrough);
  });

  it("219/220 W đóng không lệch một nến", () => {
    const before = fixture(1100);
    const after = fixture(1101);

    expect(before.ctx.closedWeekly).toHaveLength(219);
    expect(before.result.W.stage.value).toBeNull();

    expect(after.ctx.closedWeekly).toHaveLength(220);
    expect(after.result.W.stage.value).toBe(after.a.W.stage.stage[219]);
    expect(after.result.W.age.value).toBe(after.a.W.stage.stageAge[219]);
  });

  it("750 D không suy ra Stage W/M khi thiếu lịch sử", () => {
    const { result } = fixture(750);

    expect(result.D.stage.value).not.toBeNull();
    expect(result.W.stage.value).toBeNull();
    expect(result.M.stage.value).toBeNull();
    expect(result.W30.stage.value).not.toBeNull();
  });

  it("giữ tuổi W30 dù ngày hình thành sớm hơn ngày xác nhận", () => {
    const { ctx } = fixture(201);
    const n = ctx.closedWeekly.length;

    const states: Stage4[] = Array<Stage4>(n).fill("NA");
    const ages = Array<number>(n).fill(0);

    for (let i = 33; i < n - 1; i++) {
      states[i] = "S1";
      ages[i] = i - 32;
    }

    states[n - 1] = "S2";
    ages[n - 1] = 2;

    const r = stageReading(ctx, "W", "WEINSTEIN_MA30", states, ages);

    expect(r.age.value).toBe(2);
    expect(r.knownAge.value).toBe(0);
    expect(r.start.value).toBe(ctx.closedWeekly[n - 2].date);
    expect(r.knownAt.value).toBe(ctx.dataThrough);
    expect(r.start.value! < r.knownAt.value!).toBe(true);
  });

  it("không tính Stage đầu và Stage hiện tại vào mẫu", () => {
    const { ctx } = fixture(450);
    const states: Stage4[] = [];
    const ages: number[] = [];

    for (let i = 0; i < 450; i++) {
      if (i < 219) {
        states.push("NA");
        ages.push(0);
      } else {
        const j = i - 219;
        states.push(Math.floor(j / 5) % 2 === 0 ? "S1" : "S2");
        ages.push(j % 5 + 1);
      }
    }

    const r = stageReading(ctx, "D", "MTF3_MA200", states, ages);

    expect(r.stage.value).toBe("S1");
    expect(r.age.value).toBe(1);
    expect(r.history.n.value).toBe(22);
    expect(r.history.median.value).toBe(5);
    expect(r.history.percentile.value).toBe(0);
  });
});
