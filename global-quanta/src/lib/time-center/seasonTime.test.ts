
import { describe, expect, it } from "vitest";
import { monthlyReturns } from "../../../backend/src/market/seasonality/monthly.js";
import { buildTimeContext } from "./timeContext";
import { seasonBucket, seasonTime } from "./seasonTime";
import type { InputBar } from "./types";

function bar(date: string, close: number): InputBar {
  return {
    date,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 1000,
  };
}

function context(bars: InputBar[]) {
  return buildTimeContext({
    ticker: "TEST",
    priceBasis: "Giá giả lập",
    observedAt: Date.parse("2024-04-19T16:00:00+07:00"),
    bars,
  });
}

describe("Mùa vụ tháng và thứ", () => {
  it("giữ đúng 12 tháng và 5 thứ kể cả khi rỗng", () => {
    const r = seasonTime(context([]));

    expect(r.months).toHaveLength(12);
    expect(r.weekdays).toHaveLength(5);
    expect(r.months.every(b => b.n.value === 0)).toBe(true);
    expect(r.months.every(b => b.mean.value === null)).toBe(true);
  });

  it("loại MTD và khớp oracle monthlyReturns", () => {
    const ctx = context([
      bar("2024-01-31", 100),
      bar("2024-02-29", 110),
      bar("2024-03-29", 120),
      bar("2024-04-01", 160),
      bar("2024-04-19", 170),
    ]);

    const r = seasonTime(ctx);
    const oracle = monthlyReturns(ctx.closedDaily, { asOf: "2024-04-19" });

    expect(r.completedMonths.value).toBe(oracle.returns.size);
    expect(r.completedMonths.value).toBe(2);
    expect(r.months[1].n.value).toBe(1);
    expect(r.months[2].n.value).toBe(1);
    expect(r.months[3].n.value).toBe(0);
    expect(r.excludedMTD.value).toBe("2024-04");
  });

  it("không nối lợi suất qua tháng bị thiếu", () => {
    const r = seasonTime(context([
      bar("2024-01-31", 100),
      bar("2024-03-29", 200),
      bar("2024-04-19", 210),
    ]));

    expect(r.completedMonths.value).toBe(0);
  });

  it("không dùng cuối tháng trước ngày 20", () => {
    const r = seasonTime(context([
      bar("2024-01-31", 100),
      bar("2024-02-16", 110),
      bar("2024-03-29", 120),
      bar("2024-04-19", 125),
    ]));

    expect(r.completedMonths.value).toBe(0);
  });

  it("thứ tính theo phiên kết thúc, bỏ khoảng thiếu phiên", () => {
    const r = seasonTime(context([
      bar("2024-03-22", 100),
      bar("2024-03-25", 110),
      bar("2024-03-27", 120),
      bar("2024-04-19", 125),
    ]));

    expect(r.weekdays[0].n.value).toBe(1);
    expect(r.weekdays[2].n.value).toBe(0);
    expect(r.eligibleDailyReturns.value).toBe(1);
  });

  it("n nhỏ không hiện con số có vẻ chính xác", () => {
    const small = seasonBucket(1, "Tháng 1", Array<number>(9).fill(0.1));
    const mid = seasonBucket(1, "Tháng 1", Array<number>(10).fill(0.1));
    const large = seasonBucket(1, "Tháng 1", Array<number>(20).fill(0.1));

    expect(small.mean.value).toBeNull();
    expect(small.distribution.median.value).toBeNull();

    expect(mid.mean.value).toBeNull();
    expect(mid.distribution.median.value).toBeCloseTo(0.1);
    expect(mid.distribution.p25.value).toBeNull();

    expect(large.mean.value).toBeCloseTo(0.1);
    expect(large.positiveShare.value).toBe(1);
    expect(large.distribution.p25.value).toBeCloseTo(0.1);
  });

  it("không mở phân vị cho mã dưới 30 D", () => {
    const r = seasonBucket(
      1,
      "Thứ Hai",
      Array<number>(25).fill(0.02),
      undefined,
      false,
    );

    expect(r.n.value).toBe(25);
    expect(r.distribution.median.value).toBeNull();
    expect(r.distribution.p75.value).toBeNull();
    expect(r.mean.value).toBeNull();
  });
});
