
import { describe, expect, it } from "vitest";
import { buildTimeContext } from "./timeContext";
import {
  convergeTime,
  independentMarks,
  sourceFamily,
} from "./convergeTime";
import type { TimeMark, TimeSource } from "./types";

const observedAt = Date.parse("2024-04-19T16:00:00+07:00");

const ctx = buildTimeContext({
  ticker: "TEST",
  priceBasis: "Giá giả lập",
  observedAt,
  bars: [{
    date: "2024-04-19",
    open: 100,
    high: 110,
    low: 90,
    close: 105,
    volume: 1000,
  }],
});

function mark(source: TimeSource, extra: Partial<TimeMark> = {}): TimeMark {
  return {
    ticker: "TEST",
    source,
    originId: `nguon-${source}`,
    label: source,
    from: "2024-04-19",
    to: "2024-04-19",
    knownAt: observedAt - 1000,
    asOf: observedAt,
    estimated: false,
    quality: "ok",
    reason: "Dữ liệu kiểm thử",
    ...extra,
  };
}

describe("Hội tụ mô tả", () => {
  it("MTF, Weinstein và Cổng 0 chỉ là một họ giá", () => {
    const marks = [
      mark("MTF3"),
      mark("WEINSTEIN"),
      mark("CONG0"),
      mark("CYCLE3D"),
      mark("SEASONALITY"),
    ];

    expect(independentMarks(marks)).toHaveLength(1);
    expect(convergeTime(ctx, marks).intervals.value).toBeNull();
    expect(sourceFamily("WYCKOFF")).toBe("PRICE");
  });

  it("không nhân đôi cùng mô hình Elliott ở hai nơi", () => {
    const result = convergeTime(ctx, [
      mark("ELLIOTT"),
      mark("ELLIOTT"),
    ]);

    expect(result.acceptedMarks.value).toBe(1);
    expect(result.rejectedMarks.value).toBe(1);
    expect(result.intervals.value).toBeNull();
  });

  it("một thông báo GDKHQ và thanh toán không thành hai họ", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ", { originId: "div-1" }),
      mark("PAY", { originId: "div-1" }),
    ]);

    expect(result.intervals.value).toBeNull();
  });

  it("nguồn gốc giống nhau không được tính hai lần dù khác nhãn", () => {
    const list = independentMarks([
      mark("GDKHQ", { originId: "same" }),
      mark("KQKD", { originId: "same" }),
    ]);

    expect(list).toHaveLength(1);
  });

  it("giữ đúng khoảng giao của hai nguồn lịch", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ", {
        from: "2024-04-22",
        to: "2024-04-24",
      }),
      mark("KQKD", {
        from: "2024-04-23",
        to: "2024-04-26",
        estimated: true,
      }),
    ]);

    const overlap = result.intervals.value?.[0];

    expect(overlap?.from.value).toBe("2024-04-23");
    expect(overlap?.to.value).toBe("2024-04-24");
    expect(overlap?.families.value).toHaveLength(2);
    expect(overlap?.label.quality).toBe("partial");
  });

  it("không hồi tố mốc giá chưa biết", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ"),
      mark("MTF3", { knownAt: observedAt + 1 }),
    ]);

    expect(result.intervals.value).toBeNull();
  });

  it("không nhận khoảng Cycle3D tương lai", () => {
    const future = {
      from: "2024-04-22",
      to: "2024-04-26",
    };

    const result = convergeTime(ctx, [
      mark("CYCLE3D", future),
      mark("GDKHQ", future),
    ]);

    expect(result.acceptedMarks.value).toBe(1);
    expect(result.intervals.value).toBeNull();
  });

  it("không nhập nhằng giao đôi thành giao ba", () => {
    const result = convergeTime(ctx, [
      mark("GDKHQ", {
        from: "2024-04-15",
        to: "2024-04-17",
      }),
      mark("KQKD", {
        from: "2024-04-17",
        to: "2024-04-19",
      }),
      mark("MTF3"),
    ]);

    const overlaps = result.intervals.value ?? [];

    expect(overlaps).toHaveLength(2);
    expect(overlaps.every(x => x.families.value?.length === 2)).toBe(true);
  });

  it("loại mã khác và thời điểm asOf tương lai", () => {
    const r = convergeTime(ctx, [
      mark("GDKHQ"),
      mark("KQKD", { ticker: "OTHER" }),
      mark("MTF3", { asOf: observedAt + 1 }),
    ]);

    expect(r.acceptedMarks.value).toBe(1);
    expect(r.intervals.value).toBeNull();
  });
});
