// T-060 PI-3b: hình Pring Insight v2 trên chart — đang hình thành nét đứt + kịch bản, đã xác nhận nét liền, kẹp đầu mút, khung tuần, mức chỉ cho mô hình đang chọn.
import { describe, expect, it } from "vitest";
import { pringInsightSceneItems, toChartWeekly, type PringInsightShape } from "./pringScene";
import type { SceneItem } from "./scene";

const days = ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10"];
const bars = days.map((date, i) => ({ date, open: 10 + i, high: 11 + i, low: 9 + i, close: 10 + i, volume: 1 }));

const FORM: PringInsightShape = {
  key: "SYM_TRIANGLE|2026-09-01|2026-09-09|bull", kind: "forming", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", dir: "bull", role: "continuation", stateLabel: "Đang hình thành",
  startDate: "2026-09-01", endDate: "2026-09-09",
  points: [{ name: "Đỉnh 1", date: "2026-09-01", price: 14 }, { name: "Đáy 1", date: "2026-09-03", price: 10 }, { name: "Đỉnh 2", date: "2026-09-07", price: 13 }],
  lines: [{ name: "Biên trên", p0: 14, p1: 12.5, d0: "2026-09-01", d1: "2026-09-09" }, { name: "Biên dưới", p0: 10, p1: 11.5, d0: "2026-09-03", d1: "2026-09-09" }],
  breakout: null, failLevel: null, targets: [15, 17], levelNow: 12.5, distancePct: -2, invalidation: 11.5, apexBarsAhead: 4,
  scenario: { trigger: 12.5, target: 15, invalidation: 11.5 },
};
const CONF: PringInsightShape = {
  key: "DOUBLE_BOTTOM|2026-08-20|2026-09-04|bull", kind: "confirmed", type: "DOUBLE_BOTTOM", label: "Đáy đôi", dir: "bull", role: "reversal", stateLabel: "Phá vỡ đã xác nhận",
  startDate: "2026-08-20", endDate: "2026-09-04", // bắt đầu TRƯỚC nến đầu tiên của chart
  points: [{ name: "Đáy 1", date: "2026-08-20", price: 9 }, { name: "Đỉnh hồi", date: "2026-09-02", price: 12 }, { name: "Đáy 2", date: "2026-09-04", price: 9.2 }],
  lines: [{ name: "Đỉnh hồi", p0: 12, p1: 12, d0: "2026-08-20", d1: "2026-09-05" /* thứ Bảy: không phải nến */ }],
  breakout: { date: "2026-09-07", price: 12.4 }, failLevel: 10.5, targets: [15], levelNow: 12, distancePct: 3, invalidation: 9,
  apexBarsAhead: null, confirmDate: "2026-09-08", outcome: { kind: "TARGET1", date: "2026-09-10" },
};
const kinds = (xs: SceneItem[], k: SceneItem["kind"]) => xs.filter((x) => x.kind === k);
const hl = (xs: SceneItem[]) => xs.filter((x): x is Extract<SceneItem, { kind: "hline" }> => x.kind === "hline");

describe("pringInsightSceneItems", () => {
  it("rỗng khi không có nến hoặc không có mô hình", () => {
    expect(pringInsightSceneItems([], [FORM]).items).toEqual([]);
    expect(pringInsightSceneItems(bars, []).drawn).toBe(0);
  });

  it("đang hình thành: nét đứt, nhãn có vai trò tiếp diễn + khoảng cách; kịch bản phá vỡ / mục tiêu / vô hiệu kéo tới mép phải", () => {
    const r = pringInsightSceneItems(bars, [FORM]);
    const segs = kinds(r.items, "segment") as Extract<SceneItem, { kind: "segment" }>[];
    expect(segs).toHaveLength(2);
    for (const s of segs) expect(s.dash).toEqual([5, 4]);
    const poly = r.items.find((x) => x.kind === "poly") as Extract<SceneItem, { kind: "poly" }>;
    expect(poly.label?.text).toContain("tiếp diễn");
    expect(poly.label?.text).toContain("đang hình thành");
    const lv = hl(r.items);
    expect(lv.map((x) => x.price).sort((a, b) => a - b)).toEqual([11.5, 12.5, 15]);
    for (const x of lv) { expect(x.t1).toBe("2026-09-09"); expect(x.t2).toBeNull(); }
    expect(lv.find((x) => x.price === 15)?.label?.text).toContain("Kịch bản");
    expect(r).toMatchObject({ drawn: 1, dropped: 0, clipped: 0 });
  });

  it("đã xác nhận bắt đầu trước vùng nến: KHÔNG bỏ cả mô hình (khác lớp P5) — cắt ở nến đầu, kẹp ngày không phải nến, báo clipped", () => {
    const r = pringInsightSceneItems(bars, [CONF]);
    expect(r).toMatchObject({ drawn: 1, dropped: 0, clipped: 1 });
    const seg = kinds(r.items, "segment")[0] as Extract<SceneItem, { kind: "segment" }>;
    expect(seg.a.t).toBe("2026-09-01");
    expect(seg.b.t).toBe("2026-09-07"); // 05/09 (thứ Bảy) kẹp vào nến kế tiếp
    expect(seg.a.price).toBeCloseTo(12);
    expect(seg.dash).toBeUndefined(); // nét liền
    const poly = r.items.find((x) => x.kind === "poly") as Extract<SceneItem, { kind: "poly" }>;
    expect(poly.nodeLabels).toEqual(["Đỉnh hồi", "Đáy 2"]); // điểm trước vùng nến bị bỏ, không kéo lệch
    expect(poly.label?.text).toContain("đạt mục tiêu 1×");
    // mức của mô hình đã có kết cục dừng ở ngày kết cục
    for (const x of hl(r.items)) { expect(x.t1).toBe("2026-09-07"); expect(x.t2).toBe("2026-09-10"); }
    expect(r.items.some((x) => x.kind === "vline")).toBe(true);
  });

  it("đường dốc bị cắt giữ đúng độ dốc (nội suy theo thời gian)", () => {
    const sloped: PringInsightShape = { ...CONF, lines: [{ name: "x", p0: 0, p1: 20, d0: "2026-08-22", d1: "2026-09-11" }] };
    const seg = kinds(pringInsightSceneItems(bars, [sloped]).items, "segment")[0] as Extract<SceneItem, { kind: "segment" }>;
    expect(seg.a.price).toBeCloseTo(10); // 01/09 nằm giữa 22/08 và 11/09
  });

  it("mô hình nằm hẳn ngoài vùng nến -> bỏ và đếm dropped", () => {
    const old: PringInsightShape = { ...CONF, key: "old", startDate: "2026-05-01", endDate: "2026-06-01" };
    expect(pringInsightSceneItems(bars, [old])).toMatchObject({ drawn: 0, dropped: 1 });
  });

  it("mức ngang chỉ vẽ cho mô hình đang chọn (mặc định mô hình đầu = chính)", () => {
    const both = pringInsightSceneItems(bars, [FORM, CONF]);
    expect(hl(both.items).map((x) => x.price).sort((a, b) => a - b)).toEqual([11.5, 12.5, 15]);
    const pick = pringInsightSceneItems(bars, [FORM, CONF], { focusKey: CONF.key });
    expect(hl(pick.items).map((x) => x.price).sort((a, b) => a - b)).toEqual([10.5, 15]);
    expect(pick.drawn).toBe(2);
    expect(pringInsightSceneItems(bars, [FORM, CONF], { focusKey: "khong-co" }).items.filter((x) => x.kind === "hline")).toHaveLength(3);
  });

  it("khung tuần: toChartWeekly giữ trường mở rộng và đổi ngày sang thứ Hai", () => {
    const [w] = toChartWeekly([{ ...FORM, endDate: "2026-09-11", lines: [{ ...FORM.lines[0], d1: "2026-09-11" }] }]);
    expect(w.endDate).toBe("2026-09-07");
    expect(w.lines[0].d1).toBe("2026-09-07");
    expect(w.scenario).toEqual(FORM.scenario);
    expect(w.kind).toBe("forming");
  });
});
