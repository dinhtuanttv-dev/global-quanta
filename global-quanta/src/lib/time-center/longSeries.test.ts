
import { describe, expect, it } from "vitest";
import { aggregate, closedIndex } from "../quant-core/mtf3/series";
import {
  buildLongSeries,
  buildTimeContext,
  closeTimestamp,
  closedFromDaily,
  normalizeDaily,
  reconcileBasis,
  type InputBar,
  type TimeCenterInput,
} from "./index";

function bar(date: string, close = 100): InputBar {
  return {
    date,
    open: close,
    high: close + 1,
    low: close - 1,
    close,
    volume: 1000,
  };
}

function series(n: number): InputBar[] {
  const result: InputBar[] = [];

  for (let i = 0; result.length < n; i++) {
    const d = new Date(Date.UTC(2018, 0, 2 + i));
    if (d.getUTCDay() % 6 === 0) continue;

    result.push(bar(
      d.toISOString().slice(0, 10),
      100 + result.length / 20,
    ));
  }

  return result;
}

function job(bars: InputBar[]): TimeCenterInput {
  const through = bars[bars.length - 1].date;
  const observedAt = closeTimestamp(through);

  return {
    ticker: "FPT",
    bars,
    observedAt,
    priceBasis: "Giả lập",
    v2: true,
    calendar: {
      version: "fixture",
      from: "2018-01-01",
      to: "2025-12-31",
      holidays: new Set<string>(),
      knownAt: observedAt,
    },
  };
}

describe("Chuỗi D dài và cơ sở giá", () => {
  it("sắp xếp, loại ngày sai, giá 0/NaN, trùng và xung đột", () => {
    const bars = series(6);
    const ctx = buildTimeContext(job(bars));

    const input = [
      bars[3],
      bars[1],
      bars[0],
      bars[1],
      { ...bars[2], close: 0 },
      { ...bars[4], high: NaN },
      { ...bars[5], date: "2018-02-30" },
      bars[5],
      { ...bars[5], close: bars[5].close + 0.5 },
    ];

    const r = normalizeDaily(input, ctx);

    expect(r.bars.map(x => x.date)).toEqual([
      bars[0].date,
      bars[1].date,
      bars[3].date,
    ]);

    expect(r.rejected.invalidDate).toBe(1);
    expect(r.rejected.invalidPrice).toBe(2);
    expect(r.rejected.duplicates).toBe(1);
    expect(r.rejected.conflicts).toBe(2);
    expect(r.rejected.total).toBe(6);

    expect(normalizeDaily([...input].reverse(), ctx)).toEqual(r);
  });

  it("chấp nhận hệ số đơn vị giá cố định", () => {
    const a = series(100);
    const b = a.map(x => ({
      ...x,
      open: x.open * 1000,
      high: x.high * 1000,
      low: x.low * 1000,
      close: x.close * 1000,
    }));

    const basis = reconcileBasis(a, b);

    expect(basis.status).toBe("ok");
    expect(basis.overlapDays).toBe(100);
    expect(basis.comparedReturns).toBe(99);
    expect(basis.medianPriceRatio).toBeCloseTo(1000);
    expect(basis.maxAbsDiff!).toBeLessThan(1e-12);
  });

  it("phát hiện nhảy cơ sở giá dù trung vị gần bằng 0", () => {
    const a = series(150);
    const b = a.map((x, i) => i < 80 ? x : bar(x.date, x.close * 2));

    const result = reconcileBasis(a, b);

    expect(result.status).toBe("mismatch");
    expect(result.jumpDates).toContain(a[80].date);
    expect(result.medianAbsDiff).toBeCloseTo(0);
  });

  it("chồng ít không được phép đưa nguồn dài vào thống kê", () => {
    const a = series(40);

    expect(reconcileBasis(a, a).status).toBe("suspect");
    expect(reconcileBasis([], []).medianAbsDiff).toBeNull();
  });

  it("không so lợi suất một ngày với lợi suất qua hai ngày", () => {
    const a = series(120);
    const b = a.filter((_, i) => i !== 52);
    const basis = reconcileBasis(a, b);

    expect(basis.overlapDays).toBe(119);
    expect(basis.comparedReturns).toBe(117);
  });

  it("W/M khớp chính xác aggregate và closedIndex của MTF3", () => {
    const bars = series(390);

    for (const tf of ["W", "M"] as const) {
      const higher = aggregate(bars, tf);
      const mapping = closedIndex(bars, higher, tf);
      const end = mapping[mapping.length - 1];

      expect(closedFromDaily(bars, tf)).toStrictEqual(
        higher.slice(0, end + 1),
      );
    }
  });

  it("tuần Tết chỉ khả dụng sau nến D đóng của tuần tiếp theo", () => {
    const bars = [
      bar("2024-02-05"),
      bar("2024-02-06"),
      bar("2024-02-07"),
      bar("2024-02-15"),
      bar("2024-02-16"),
      bar("2024-02-19"),
    ];

    expect(closedFromDaily(bars.slice(0, 3), "W")).toHaveLength(0);

    expect(closedFromDaily(bars.slice(0, 4), "W").map(x => x.date))
      .toEqual(["2024-02-07"]);

    expect(closedFromDaily(bars, "W").map(x => x.date))
      .toEqual(["2024-02-07", "2024-02-16"]);
  });

  it("không tạo tuần hoặc tháng giả khi chuỗi bị gián đoạn", () => {
    const bars = [
      bar("2024-01-31"),
      bar("2024-03-01"),
      bar("2024-03-04"),
    ];

    expect(closedFromDaily(bars, "M").map(x => x.date))
      .toEqual(["2024-01-31"]);

    expect(closedFromDaily(bars, "W")).toHaveLength(2);
  });

  it("tiền tố dài bất biến khi nối nến tương lai hoặc bản sửa chưa biết", () => {
    const all = series(900);
    const prefix = all.slice(0, 800);
    const input = job(prefix.slice(-300));
    const ctx = buildTimeContext(input);

    const a = buildLongSeries(ctx, { ...input, longDaily: prefix });

    const b = buildLongSeries(ctx, {
      ...input,
      longDaily: [
        ...all,
        {
          ...prefix[400],
          close: 1,
          knownAt: input.observedAt + 1,
        },
      ],
    });

    expect(b).toStrictEqual(a);
    expect(a.history.used).toBe(true);
  });

  it("X2 chỉ hạ chất lượng nguồn dài ngoài lịch, giữ nguyên ngữ cảnh gần", () => {
    // Mã cũ tái hiện bằng cách đưa toàn bộ chuỗi dài vào buildTimeContext.
    // Cảnh báo ngoài lịch lan đến quality và các trường gần đây.
    const all = series(900);
    const recent = all.slice(-300);
    const base = job(recent);

    const input: TimeCenterInput = {
      ...base,
      longDaily: all,
      calendar: {
        ...base.calendar!,
        from: recent[0].date,
      },
    };

    const ctx = buildTimeContext(input);
    const original = ctx.quality;
    const r = buildLongSeries(ctx, input);

    expect(original).toBe("ok");
    expect(ctx.quality).toBe("ok");
    expect(r.history.outsideCalendar).toBeGreaterThan(0);
    expect(r.reference.quality).toBe("partial");
    expect(r.reference.missingSessions.value).toBe(0);
    expect(r.reference).not.toBe(ctx);
  });

  it("không dùng nguồn dài sai mã hoặc stale", () => {
    const all = series(600);
    const input = job(all.slice(-300));
    const ctx = buildTimeContext(input);

    for (const meta of [
      { ticker: "HPG", tf: "D" as const },
      { ticker: "FPT", tf: "D" as const, stale: true },
    ]) {
      const r = buildLongSeries(ctx, {
        ...input,
        longDaily: all,
        longProvenance: meta,
      });

      expect(r.history.used).toBe(false);
      expect(r.reference).toBe(ctx);
    }
  });
});
