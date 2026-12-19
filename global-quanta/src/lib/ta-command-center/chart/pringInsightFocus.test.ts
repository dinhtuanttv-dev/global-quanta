import { describe, expect, it } from "vitest";
import { insightPatternScene, isDrawingInsight, selectInsightPattern, selectStructurePattern, structureSceneItems } from "./pringInsightFocus";
import type { PringInsightShape } from "./pringScene";
import { GQ_COLORS, rgba } from "./scene";

const bars = ["2026-09-04", "2026-09-07", "2026-09-11", "2026-09-14"].map((date) =>
  ({ date, open: 10, high: 15, low: 9, close: 12, volume: 1 }));

const form: PringInsightShape = {
  key: "F", kind: "forming", role: "continuation", type: "FLAG", label: "Cờ tăng", dir: "bull", stateLabel: "Đang hình thành",
  startDate: "2026-09-04", endDate: "2026-09-11",
  points: [{ name: "A", date: "2026-09-04", price: 14 }, { name: "B", date: "2026-09-11", price: 11 }],
  lines: [
    { name: "Biên trên", d0: "2026-09-04", d1: "2026-09-11", p0: 14, p1: 13 },
    { name: "Biên dưới", d0: "2026-09-05", d1: "2026-09-11", p0: 10, p1: 11 },
  ],
  breakout: null, failLevel: null, targets: [16], levelNow: 13, distancePct: -3, invalidation: 11, apexBarsAhead: null,
  scenario: { trigger: 13, target: 16, invalidation: 11 },
};

const rev: PringInsightShape = { ...form, key: "R", role: "reversal", distancePct: 0.1 };

const conf: PringInsightShape = {
  ...form, key: "C", kind: "confirmed", scenario: null, confirmDate: "2026-09-11",
  breakout: { date: "2026-09-11", price: 14 }, failLevel: 10,
};

const recent: PringInsightShape = { ...conf, key: "N", role: "reversal", confirmDate: "2026-09-14" };

describe("selectInsightPattern", () => {
  it("ưu tiên tiếp diễn có kịch bản, sau đó tiếp diễn đã xác nhận, rồi forming khác và confirmed khác", () => {
    const noScenario = { ...form, key: "S", scenario: null, distancePct: 0 };
    const list = [recent, rev, noScenario, conf, form];

    expect(selectInsightPattern(list)).toBe(form);
    expect(selectInsightPattern(list.slice(0, 4))).toBe(conf);
    expect(selectInsightPattern([recent, rev, noScenario])).toBe(noScenario);
    expect(selectInsightPattern([recent, rev])).toBe(rev);
    expect(selectInsightPattern([recent])).toBe(recent);
    expect(list.map((p) => p.key)).toEqual(["N", "R", "S", "C", "F"]);
  });

  it("so trị tuyệt đối trong nhóm, xếp khoảng cách thiếu sau cùng và ưu tiên ngày xác nhận mới", () => {
    const near = { ...form, key: "B", distancePct: 1 };
    const missing = { ...form, key: "M", distancePct: null };
    expect(selectInsightPattern([missing, form, near])).toBe(near);

    const older = { ...conf, key: "O", confirmDate: "2026-09-10" };
    expect(selectInsightPattern([older, conf])).toBe(conf);
    expect(selectInsightPattern([{ ...older, role: null }, recent])).toBe(recent);
  });

  it("chọn đúng khoá, khoá lạ về mặc định, danh sách rỗng trả null", () => {
    expect(selectInsightPattern([rev, form], "R")).toBe(rev);
    expect(selectInsightPattern([rev, form], "?")).toBe(form);
    expect(selectInsightPattern([], "R")).toBeNull();
  });
});

describe("cấu trúc tuần", () => {
  it("lấy xác nhận mới nhất, nếu không có thì lấy forming gần nhất bất kể vai trò", () => {
    expect(selectStructurePattern([form, conf, recent, rev])).toBe(recent);
    expect(selectStructurePattern([form, rev])).toBe(rev);
    expect(selectStructurePattern([])).toBeNull();
  });

  it("chỉ có hai biên mờ liền 1px và một nhãn, giữ thứ Sáu và kẹp ngày thiếu", () => {
    const pole = { ...form.lines[0], name: "Cột cờ" };
    const items = structureSceneItems(bars, { ...form, lines: [pole, ...form.lines] });

    expect(items.map((x) => x.kind)).toEqual(["segment", "segment", "text"]);
    expect(items.some((x) => x.kind === "hline" || "nodeLabels" in x)).toBe(false);

    for (const edge of items.slice(0, 2)) {
      expect(edge).toMatchObject({ width: 1, color: rgba(GQ_COLORS.bull, 0.3) });
      expect(edge).not.toHaveProperty("dash");
    }

    expect(items[0]).toMatchObject({ a: { t: "2026-09-04" }, b: { t: "2026-09-11" } });
    expect(items[1]).toMatchObject({ a: { t: "2026-09-07" } });
    expect(items[2]).toMatchObject({ label: { text: "Tuần: Cờ tăng (tiếp diễn)" } });
    expect(structureSceneItems(bars, conf).map((x) => x.kind)).toEqual(["segment", "segment", "text"]);
  });

  it("cắt đúng độ dốc, không để lại nhãn khi không có biên", () => {
    const cut = {
      ...form, startDate: "2026-08-28",
      lines: [{ ...form.lines[0], d0: "2026-08-28", p0: 15 }],
    };

    expect(structureSceneItems(bars, cut)[0]).toMatchObject({ a: { t: "2026-09-04", price: 14 } });
    expect(structureSceneItems([], form)).toEqual([]);
    expect(structureSceneItems(bars, { ...form, lines: [] })).toEqual([]);
    expect(structureSceneItems(bars.slice(-1), form)).toEqual([]);
  });
});

describe("insightPatternScene", () => {
  it("D chỉ có một chi tiết, nền tuần nằm trước và không cộng vào bộ đếm", () => {
    const r = insightPatternScene(bars, "D", [form, conf], [recent, form], "C")!;

    expect(r).toMatchObject({ drawn: 1, clipped: 0, dropped: 0 });
    expect(r.items.slice(0, 3)).toEqual(structureSceneItems(bars, recent));
    expect(r.items.filter((x) => x.kind === "poly")).toHaveLength(1);
    // T-063 PR2: chi tiết đầy đủ như Bộ lọc — vạch phá vỡ + vạch xác nhận; mọi mức hữu hạn.
    expect(r.items.filter((x) => x.kind === "vline")).toHaveLength(2);
    expect(r.items.some((x) => x.kind === "hline" && x.t2 == null)).toBe(false);

    const past = { ...form, key: "old", startDate: "2025-01-01", endDate: "2025-02-01" };
    expect(insightPatternScene(bars, "D", [form, past], [], "old"))
      .toMatchObject({ drawn: 0, dropped: 1, items: [] });

    expect(insightPatternScene(bars, "D", [], [conf], null))
      .toMatchObject({ drawn: 0, items: structureSceneItems(bars, conf) });
  });

  it("W chọn theo ưu tiên chi tiết, đổi về thứ Hai đúng một lần, không có nền", () => {
    const mondays = [{ ...bars[0], date: "2026-08-31" }, bars[1], bars[3]];
    const r = insightPatternScene(mondays, "W", [conf], [recent, form], null)!;

    expect(r.drawn).toBe(1);
    expect(r.items[0].kind).toBe("band"); // T-063 PR2: dải thân trước, rồi biên
    expect(r.items.find((x) => x.kind === "segment")).toMatchObject({
      kind: "segment",
      a: { t: "2026-08-31" },
      b: { t: "2026-09-07" },
      dash: [5, 4],
    });
    expect(r.items.some((x) => x.kind === "vline")).toBe(false);
    expect(r.items.some((x) => x.kind === "hline" && x.t2 == null)).toBe(false);
    expect(insightPatternScene(bars, "W", [form], [], null)).toBeNull();
    expect(insightPatternScene(bars, "15", [form], [conf], null)).toBeNull();
  });

  // T-066 PR1 (N2): chỉ có nền tuần thì KHÔNG được coi là đang vẽ Insight (không ẩn P5 / Bộ lọc trùng nguồn).
  it("isDrawingInsight: chỉ nền cấu trúc tuần -> false (dù có đoạn thẳng); có mô hình chi tiết -> true; không có -> false", () => {
    const only = insightPatternScene(bars, "D", [], [conf], null)!;
    expect(only.items.length).toBeGreaterThan(0);
    expect(only.drawn).toBe(0);
    // vị từ CŨ của TVChartPanel coi nền là "đang vẽ" -> ẩn nhầm Scanner / P5; vị từ mới thì không
    expect(only.items.some((item) => item.kind !== "text")).toBe(true);
    expect(isDrawingInsight(only)).toBe(false);

    const withDetail = insightPatternScene(bars, "D", [form], [conf], null)!;
    expect(withDetail.drawn).toBe(1);
    expect(isDrawingInsight(withDetail)).toBe(true);

    expect(isDrawingInsight(null)).toBe(false);
    expect(isDrawingInsight(undefined)).toBe(false);
  });
});
