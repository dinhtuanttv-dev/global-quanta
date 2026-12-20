
import { describe, expect, it } from "vitest";
import {
  benjaminiHochberg,
  buildTimeContext,
  closeTimestamp,
  distributionV2,
  resampleFamily,
  seasonBucketV2,
  seasonTimeV2,
  wilson90,
  type InputBar,
  type SeasonObservation,
} from "./index";

function bar(date: string, close: number): InputBar {
  return {
    date,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 100,
  };
}

function weekdayRows(weeks: number): SeasonObservation[] {
  const rows: SeasonObservation[] = [];

  for (let block = 0; block < weeks; block++) {
    for (let g = 0; g < 5; g++) {
      rows.push({
        g,
        block,
        x: Math.sin(block * 0.7 + g) / 100 + (g === 0 ? 0.003 : 0),
      });
    }
  }

  return rows;
}

describe("Mùa vụ v2", () => {
  it.each([9, 10, 19, 20])("ngưỡng n=%i", n => {
    const xs = Array.from({ length: n }, (_, i) => i + 1);
    const b = seasonBucketV2(1, "Tháng 1", xs, "ok", true);

    expect(b.n.value).toBe(n);
    expect(b.distribution.median.value)
      .toBe(n >= 10 ? (n + 1) / 2 : null);
    expect(b.distribution.min.value).toBe(n >= 10 ? 1 : null);
    expect(b.distribution.max.value).toBe(n >= 10 ? n : null);

    if (n >= 20) {
      expect(b.distribution.p25.value).not.toBeNull();
      expect(b.distribution.p75.value).not.toBeNull();
      expect(b.positiveShare.value).toBe(1);
      expect(b.inference?.wilson90.value).not.toBeNull();
    } else {
      expect(b.distribution.p25.value).toBeNull();
      expect(b.distribution.p75.value).toBeNull();
      expect(b.positiveShare.value).toBeNull();
      expect(b.inference?.wilson90.value).toBeNull();
    }

    expect(b.distribution.median.detail?.validationStatus).toBe("mo-ta");
    expect(b.distribution.median.detail?.dataQuality).toBe("ok");
    expect(b.distribution.median.detail?.sampleQuality)
      .toBe(n < 10 ? "na" : n < 20 ? "partial" : "ok");
  });

  it("đồng hạng sử dụng giữa hạng", () => {
    const d = distributionV2([
      ...Array<number>(8).fill(1),
      ...Array<number>(4).fill(2),
      ...Array<number>(8).fill(3),
    ], 2);

    expect(d.percentile.value).toBe(50);
  });

  it("Wilson 90% đúng ví dụ tay và giới hạn xác suất", () => {
    expect(wilson90(0, 0)).toBeNull();
    expect(wilson90(11, 10)).toBeNull();

    const half = wilson90(5, 10)!;

    expect(half[0]).toBeCloseTo(0.26927, 4);
    expect(half[1]).toBeCloseTo(0.73073, 4);
    expect(wilson90(0, 20)![0]).toBeCloseTo(0);
    expect(wilson90(20, 20)![1]).toBeCloseTo(1);
  });

  it("BH đúng ví dụ tay, trả kết quả theo thứ tự ban đầu", () => {
    const q = benjaminiHochberg([0.01, 0.04, 0.03, 0.002]);

    expect(q[0]).toBeCloseTo(0.02);
    expect(q[1]).toBeCloseTo(0.04);
    expect(q[2]).toBeCloseTo(0.04);
    expect(q[3]).toBeCloseTo(0.008);
  });

  it("BH giữ kích thước họ khi một ô chưa đủ mẫu", () => {
    const q = benjaminiHochberg([0.01, null, 0.03, 0.2, null]);

    expect(q[0]).toBeCloseTo(0.05);
    expect(q[1]).toBeNull();
    expect(q[2]).toBeCloseTo(0.075);
    expect(q[3]).toBeCloseTo(1 / 3);
    expect(q[4]).toBeNull();
  });

  it("bootstrap và phép hoán vị lặp lại được với cùng seed", () => {
    const rows = weekdayRows(40);
    const a = resampleFamily(rows, 5, 771);
    const b = resampleFamily(rows, 5, 771);

    expect(a).toStrictEqual(b);

    for (const result of a) {
      expect(result.bootstrapN).toBeGreaterThanOrEqual(199);
      expect(result.bootstrapN).toBeLessThanOrEqual(2000);
      expect(result.permutations).toBe(2000);
      expect(result.medianCI95).not.toBeNull();
      expect(result.effectCI95).not.toBeNull();
      expect(result.q).not.toBeNull();
      expect(result.q!).toBeGreaterThanOrEqual(result.p!);
    }
  });

  it("đồng hạng toàn bộ không tạo ý nghĩa giả", () => {
    const rows = weekdayRows(30).map(r => ({ ...r, x: 0.01 }));
    const result = resampleFamily(rows, 5, 771);

    for (const r of result) {
      expect(r.effect).toBeCloseTo(0);
      expect(r.p).toBe(1);
      expect(r.q).toBe(1);
      expect(r.effectCI95).toEqual([0, 0]);
    }
  });

  it("mười ba năm chỉ mở thống kê mô tả và KTC trung vị", () => {
    const rows = Array.from({ length: 13 * 12 }, (_, i) => ({
      block: Math.floor(i / 12),
      g: i % 12,
      x: (i % 17) / 100,
    }));

    const result = resampleFamily(rows, 12, 771);

    expect(result[0].medianCI95).not.toBeNull();
    expect(result[0].q).toBeNull();
    expect(result[0].p).toBeNull();
    expect(result[0].permutations).toBe(0);
  });

  it("tháng thiếu cuối kỳ đã xác minh không đi vào thống kê v2", () => {
    const observedAt = closeTimestamp("2024-04-02");

    const ctx = buildTimeContext({
      ticker: "FPT",
      observedAt,
      priceBasis: "Giả lập",
      calendar: {
        knownAt: observedAt,
        version: "fixture",
        from: "2023-12-01",
        to: "2024-12-31",
        holidays: new Set<string>(),
      },
      bars: [
        bar("2023-12-29", 100),
        bar("2024-01-31", 110),
        bar("2024-02-20", 115),
        bar("2024-03-29", 120),
        bar("2024-04-02", 125),
      ],
    });

    const result = seasonTimeV2(ctx);

    expect(result.seasCompletedMonths).toBe(3);
    expect(result.completedMonths.value).toBe(1);
    expect(result.excludedIncompleteMonths).toBe(2);

    expect(result.monthEndWarnings.some(x =>
      x.month === "2024-02" &&
      x.verified &&
      x.expected === "2024-02-29",
    )).toBe(true);

    expect(result.months[0].n.value).toBe(1);
    expect(result.months[1].n.value).toBe(0);
    expect(result.months[2].n.value).toBe(0);
    expect(result.excludedMTD.value).toBe("2024-04");

    expect(result.months.reduce(
      (sum, x) => sum + (x.n.value ?? 0), 0,
    )).toBe(result.completedMonths.value);
  });

  it("mất cả tháng không được nối qua tháng trống", () => {
    const observedAt = closeTimestamp("2024-04-02");

    const ctx = buildTimeContext({
      ticker: "FPT",
      observedAt,
      priceBasis: "Giả lập",
      bars: [
        bar("2024-01-31", 100),
        bar("2024-03-29", 110),
        bar("2024-04-02", 120),
      ],
    });

    expect(seasonTimeV2(ctx).completedMonths.value).toBe(0);
  });
});
