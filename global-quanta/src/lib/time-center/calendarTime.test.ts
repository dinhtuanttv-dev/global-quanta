
import { describe, expect, it } from "vitest";
import {
  calendarTime,
  selectEventSnapshot,
  settlementTime,
} from "./calendarTime";
import { buildTimeContext, countSessions } from "./timeContext";
import type { EventSnapshot, TimeCenterInput } from "./types";

const at = Date.parse("2024-04-19T16:00:00+07:00");

function context(extra: Partial<TimeCenterInput> = {}) {
  return buildTimeContext({
    ticker: "FPT",
    observedAt: at,
    priceBasis: "Giá giả lập",
    exchange: "HOSE",
    bars: [],
    ...extra,
  });
}

function snapshot(
  knownAt = at - 1000,
  archived = true,
): EventSnapshot {
  return {
    ticker: "FPT",
    knownAt,
    archived,
    corporate: [{
      id: "DIV-1",
      t: "FPT",
      ex: "2024-04-22",
      record: "2024-04-23",
      pay: "2024-05-06",
      disclosed: "2024-04-17",
      changed: null,
      check: { level: "CONFIRMED_2" },
    }],
    earnings: [{
      t: "FPT",
      fiscal: "2024Q1",
      status: "UPCOMING",
      date: null,
      source: null,
      expected: "2024-04-24",
      band: ["2024-04-22", "2024-04-26"],
      ownN: 8,
    }],
  };
}

describe("Lịch doanh nghiệp và T+n", () => {
  it("đếm theo (ngày tham chiếu, ngày đích]", () => {
    const ctx = context();

    expect(countSessions(ctx, "2024-04-19", "2024-04-22").value).toBe(1);
    expect(countSessions(ctx, "2024-04-19", "2024-04-19").value).toBe(0);
    expect(countSessions(ctx, "2024-04-22", "2024-04-19").value).toBe(-1);
    expect(countSessions(ctx, "2024-04-19", "2024-04-21").value).toBe(0);
  });

  it("đếm GDKHQ và phân biệt KQKD dự kiến", () => {
    const r = calendarTime(context(), { eventSnapshots: [snapshot()] });

    expect(r.nearest.value?.kind).toBe("GDKHQ");
    expect(r.nearest.value?.sessions.value).toBe(1);

    const earnings = r.events.value?.find(e => e.kind === "KQKD");
    // Nhãn nói rõ là KỲ báo cáo + ngày công bố dự kiến (không nhầm kỳ 31/12 với ngày công bố).
    expect(earnings?.label.value).toMatch(/^KQKD kỳ \S+ \(công bố dự kiến\)$/);

    expect(earnings?.estimated).toBe(true);
    expect(earnings?.from.value).toBe("2024-04-22");
    expect(earnings?.to.value).toBe("2024-04-26");
    expect(earnings?.quality).toBe("partial");
  });

  it("bản lưu tương lai không ảnh hưởng kết quả hồi phát", () => {
    const ctx = context({ replay: true });
    const original = snapshot(at - 1000);
    const future = snapshot(at + 1000);
    const selected = selectEventSnapshot(ctx, [future, original]);

    expect(selected).toBe(original);

    expect(calendarTime(ctx, { eventSnapshots: [original, future] }))
      .toEqual(calendarTime(ctx, { eventSnapshots: [original] }));
  });

  it("không dùng bản lịch hiện tại trong replay", () => {
    const result = calendarTime(context({ replay: true }), {
      eventSnapshots: [snapshot(at - 1000, false)],
    });

    expect(result.events.quality).toBe("na");
    expect(result.marks).toHaveLength(0);
  });

  it("bản đầy đủ mới thay thế sự kiện đã bị hủy", () => {
    const earlier = snapshot(at - 2000);

    const latest: EventSnapshot = {
      ...snapshot(at - 1000),
      corporate: [],
      earnings: [],
    };

    const r = calendarTime(context(), { eventSnapshots: [earlier, latest] });

    expect(r.events.value).toEqual([]);
    expect(r.nearest.value).toBeNull();
  });

  it("lọc mã khác và loại bản trùng cùng nguồn", () => {
    const s = snapshot();
    const duplicated: EventSnapshot = {
      ...s,
      corporate: [
        ...s.corporate,
        ...s.corporate,
        { ...s.corporate[0], t: "ACB", id: "ACB-1" },
      ],
    };

    const result = calendarTime(context(), { eventSnapshots: [duplicated] });

    expect(result.events.value?.filter(e => e.kind === "GDKHQ")).toHaveLength(1);
  });

  it("không đưa ngày KQKD thực tế tương lai vào lịch đã công bố", () => {
    const s = snapshot();
    const future: EventSnapshot = {
      ...s,
      earnings: [{
        ...s.earnings[0],
        status: "REPORTED",
        date: "2024-04-25",
        source: "DISCLOSURE",
      }],
    };

    const r = calendarTime(context(), { eventSnapshots: [future] });

    expect(r.events.value?.some(e => e.kind === "KQKD")).toBe(false);
  });

  it("trước 29/08/2022 áp dụng T+3 đầu phiên", () => {
    const r = settlementTime(context(), "2022-08-26");

    expect(r.lag.value).toBe(3);
    expect(r.settlementDate.value).toBe("2022-08-31");
    expect(r.partOfDay.value).toBe("OPEN");
  });

  it("từ 29/08/2022 áp dụng T+2 chiều", () => {
    const r = settlementTime(context(), "2022-08-29");

    expect(r.lag.value).toBe(2);
    expect(r.settlementDate.value).toBe("2022-08-31");
    expect(r.partOfDay.value).toBe("AFTERNOON");
  });

  it("T+2 qua kỳ nghỉ Tết", () => {
    const ctx = context({
      observedAt: Date.parse("2026-02-13T16:00:00+07:00"),
    });

    const result = settlementTime(ctx, "2026-02-13");

    expect(result.settlementDate.value).toBe("2026-02-24");
    expect(result.remaining.value).toBe(2);
  });

  it("thứ Sáu mua, thứ Hai nghỉ, thứ Tư là T+2", () => {
    const ctx = context({
      calendar: {
        version: "test",
        from: "2024-04-01",
        to: "2024-04-30",
        knownAt: 0,
        holidays: new Set(["2024-04-22"]),
      },
    });

    expect(settlementTime(ctx, "2024-04-19").settlementDate.value)
      .toBe("2024-04-24");
  });

  it("không đồng nhất thanh toán với khả năng giao dịch khi tạm ngừng", () => {
    const ctx = context({
      halts: [{
        from: "2024-04-23",
        to: "2024-04-24",
        knownAt: 0,
        reason: "Tạm ngừng",
      }],
    });

    const r = settlementTime(ctx, "2024-04-19");

    expect(r.settlementDate.value).toBe("2024-04-23");
    expect(r.haltedAtSettlement.value).toBe(true);
    expect(r.settlementDate.quality).toBe("partial");
  });

  it("không áp dụng lịch doanh nghiệp và thanh toán cho chỉ số", () => {
    const ctx = context({ ticker: "VNINDEX" });
    const result = calendarTime(ctx, {
      eventSnapshots: [snapshot()],
      purchaseDate: "2024-04-19",
    });

    expect(result.events.value).toBeNull();
    expect(result.settlement.lag.value).toBeNull();
  });

  it("ngày nghỉ và ngày tương lai không phải ngày giao dịch giả định hợp lệ", () => {
    expect(settlementTime(context(), "2024-04-18").lag.value).toBeNull();
    expect(settlementTime(context(), "2024-04-22").lag.value).toBeNull();
  });
});
