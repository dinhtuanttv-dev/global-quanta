// @vitest-environment node
// T-063 PR2: một mô hình Pring Insight vẽ đầy đủ như Bộ lọc, mức HỮU HẠN, nhãn ngắn, ✓ theo targetsHitAfter, cắt mép trái, khung tuần đổi mọi ngày.
import { describe, expect, it } from "vitest";
import { FORMING_LEVEL_BARS, insightDetailSceneItems, insightToChartWeekly, layoutLevelLabels } from "./pringInsightDetail";
import { insightPatternScene } from "./pringInsightFocus";
import { futureDates } from "./futureDates";
import type { PringInsightShape } from "./pringScene";
import type { SceneItem } from "./scene";

const days = ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-07", "2026-09-08", "2026-09-09", "2026-09-10"];
const bars = days.map((date, i) => ({ date, open: 10 + i, high: 11 + i, low: 9 + i, close: 10 + i, volume: 1 }));
const LAST = days[days.length - 1];

const FORM: PringInsightShape = {
  key: "SYM|f", kind: "forming", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", dir: "bull", role: "continuation", stateLabel: "Đang hình thành",
  startDate: "2026-09-01", endDate: "2026-09-09",
  points: [{ name: "Đỉnh 1", date: "2026-09-01", price: 14 }, { name: "Đáy 1", date: "2026-09-03", price: 10 }, { name: "Đỉnh 2", date: "2026-09-07", price: 13 }],
  lines: [{ name: "Biên trên", p0: 14, p1: 12.5, d0: "2026-09-01", d1: "2026-09-09" }, { name: "Biên dưới", p0: 10, p1: 11.5, d0: "2026-09-03", d1: "2026-09-09" }],
  breakout: null, failLevel: null, targets: [15, 17], levelNow: 12.5, distancePct: -2, invalidation: 11.5, apexBarsAhead: 3,
  scenario: { trigger: 12.5, target: 15, invalidation: 11.5 },
};
const CONF: PringInsightShape = {
  key: "DB|c", kind: "confirmed", type: "DOUBLE_BOTTOM", label: "Đáy đôi", dir: "bull", role: "reversal", stateLabel: "Phá vỡ đã xác nhận",
  startDate: "2026-08-20", endDate: "2026-09-04", // bắt đầu TRƯỚC nến đầu tiên
  points: [{ name: "Đáy 1", date: "2026-08-20", price: 9 }, { name: "Đỉnh hồi", date: "2026-09-02", price: 12 }, { name: "Đáy 2", date: "2026-09-04", price: 9.2 }],
  lines: [{ name: "Đỉnh hồi", p0: 12, p1: 12, d0: "2026-08-20", d1: "2026-09-04" }],
  breakout: { date: "2026-09-07", price: 12.4, confirmDate: "2026-09-08" }, failLevel: 10.5, targets: [15, 18, 21], levelNow: 12, distancePct: 3, invalidation: 9,
  apexBarsAhead: null, confirmDate: "2026-09-08", outcome: { kind: "TARGET1", date: "2026-09-09" }, targetsHitAfter: [{ k: 1, date: "2026-09-09" }],
};
const hl = (xs: SceneItem[]) => xs.filter((x): x is Extract<SceneItem, { kind: "hline" }> => x.kind === "hline");
/** T-064 PR3: nhãn mức tách khỏi hline thành text (dy -2), cùng thứ tự với các mức. */
const lvText = (xs: SceneItem[]) => xs.filter((x): x is Extract<SceneItem, { kind: "text" }> => x.kind === "text" && x.align === "end");
const labels = (xs: SceneItem[]) => xs.map((x) => ("label" in x && x.label ? x.label.text : "")).filter(Boolean);

describe("insightDetailSceneItems", () => {
  it("đang hình thành: có dải thân, biên nét đứt, điểm halo; không có ghi chú dài", () => {
    const r = insightDetailSceneItems(bars, FORM);
    expect(r.drawn).toBe(1);
    expect(r.items.some((x) => x.kind === "band")).toBe(true);
    const edges = r.items.filter((x): x is Extract<SceneItem, { kind: "segment" }> => x.kind === "segment");
    expect(edges).toHaveLength(2);
    for (const s of edges) expect(s.dash).toEqual([5, 4]);
    const poly = r.items.find((x) => x.kind === "poly" && x.nodeStyle === "halo") as Extract<SceneItem, { kind: "poly" }>;
    expect(poly.nodeLabels).toEqual(["Đỉnh 1", "Đáy 1", "Đỉnh 2"]);
    // PR3: tên mô hình là text ở đầu trái, trên điểm cao nhất (không neo điểm cuối -> không tràn mép phải)
    const name = r.items.find((x) => x.kind === "text" && x.label.text === "Tam giác đối xứng · tiếp diễn") as Extract<SceneItem, { kind: "text" }>;
    expect(name).toMatchObject({ t: "2026-09-01", price: 14, dy: -22 });
    expect(r.items.some((x) => x.kind === "note")).toBe(false);
    for (const t of labels(r.items)) expect(t).not.toMatch(/Pattern Scanner/);
  });

  it("đang hình thành: mức kịch bản HỮU HẠN, dừng đúng ≤ 6 nến tương lai; nhãn ngắn Phá vỡ / Vô hiệu / T1", () => {
    const r = insightDetailSceneItems(bars, FORM);
    const lv = hl(r.items);
    expect(lvText(r.items).map((x) => x.label.text)).toEqual(["Phá vỡ", "Vô hiệu", "T1"]);
    const f = futureDates(days, FORMING_LEVEL_BARS);
    for (const h of lv) { expect(h.t2).not.toBeNull(); expect(h.t2).toBe(f[FORMING_LEVEL_BARS - 1]); expect(h.t1).toBe("2026-09-09"); expect(h.label).toBeUndefined(); }
    // PR3: nhãn neo ở đầu phải của mức (vùng tương lai, không có nến), đúng giá của mức
    // nhãn canh phải ở cuối mức; đúng giá của mức, hoặc (mức nằm giữa cụm nến) đẩy ra NGOÀI dải thấp–cao của nến gần cuối
    const envHi = Math.max(...bars.slice(-6).map((b) => b.high)), envLo = Math.min(...bars.slice(-6).map((b) => b.low));
    for (const [k, x] of lvText(r.items).entries()) {
      expect(x.t).toBe(f[FORMING_LEVEL_BARS - 1]); expect(x.align).toBe("end");
      expect(x.price === lv[k].price || x.price > envHi || x.price < envLo).toBe(true);
    }
  });

  it("đang hình thành, scenario null -> không dựng mức nào", () => {
    expect(hl(insightDetailSceneItems(bars, { ...FORM, scenario: null }).items)).toEqual([]);
  });

  it("đỉnh tam giác tương lai: neo từ dataAsOf + apexBarsAhead, giá = giao điểm biên", () => {
    const r = insightDetailSceneItems(bars, FORM, { dataAsOf: LAST });
    const ring = r.items.find((x) => x.kind === "ring") as Extract<SceneItem, { kind: "ring" }>;
    expect(ring.t).toBe(futureDates(days, 3)[2]);
    expect(ring.price).toBeGreaterThan(11.5);
    expect(ring.price).toBeLessThan(12.5);
    expect(insightDetailSceneItems(bars, FORM).items.some((x) => x.kind === "ring")).toBe(false); // thiếu dataAsOf -> không đoán
  });

  it("đã xác nhận: T1/T2/T3, ✓ CHỈ theo targetsHitAfter; mức dừng ở kết cục; phá vỡ + Xác nhận; không mức nào t2 null", () => {
    const r = insightDetailSceneItems(bars, CONF, { dataAsOf: LAST });
    const lv = hl(r.items);
    expect(lvText(r.items).map((x) => x.label.text)).toEqual(["Thất bại 50%", "T1 ✓", "T2", "T3"]);
    for (const h of lv) { expect(h.t1).toBe("2026-09-07"); expect(h.t2).toBe("2026-09-09"); }
    const ls = labels(r.items);
    expect(ls).toContain("▲ Phá vỡ");
    expect(ls).toContain("Xác nhận");
    expect(r.items.some((x) => x.kind === "ring" && x.glow)).toBe(true);
    const none = hl(insightDetailSceneItems(bars, { ...CONF, targetsHitAfter: undefined }).items);
    expect(none).toHaveLength(4);
    expect(labels(insightDetailSceneItems(bars, { ...CONF, targetsHitAfter: undefined }).items).some((t) => t.includes("✓"))).toBe(false);
  });

  it("mục tiêu trùng giá (mô hình Đảo: T1 = T2 = T3) -> chỉ vẽ một mức", () => {
    const r = insightDetailSceneItems(bars, { ...CONF, targets: [15, 15, 15], targetsHitAfter: [] });
    expect(lvText(r.items).map((x) => x.label.text)).toEqual(["Thất bại 50%", "T1"]);
  });

  it("đã xác nhận, chưa có kết cục: mức dừng ở dataAsOf (không tới mép phải khi chart có nến mới hơn)", () => {
    const lv = hl(insightDetailSceneItems(bars, { ...CONF, outcome: null }, { dataAsOf: "2026-09-08" }).items);
    for (const h of lv) expect(h.t2).toBe("2026-09-08");
    for (const h of hl(insightDetailSceneItems(bars, { ...CONF, outcome: null }).items)) expect(h.t2).toBe(LAST);
  });

  it("biên kéo nét đứt CHỈ tới nến phá vỡ thật", () => {
    const ext = insightDetailSceneItems(bars, CONF).items.filter((x): x is Extract<SceneItem, { kind: "segment" }> => x.kind === "segment" && !!x.dash);
    expect(ext).toHaveLength(1);
    expect(ext[0].b.t).toBe("2026-09-07");
  });

  it("Cột cờ không kéo nét đứt tới phá vỡ (chỉ biên của cờ)", () => {
    const flag: PringInsightShape = { ...CONF, type: "FLAG", label: "Cờ", lines: [{ name: "Cột cờ", p0: 9, p1: 12, d0: "2026-09-01", d1: "2026-09-02" }, { name: "Biên trên", p0: 12, p1: 11.8, d0: "2026-09-02", d1: "2026-09-04" }] };
    const ext = insightDetailSceneItems(bars, flag).items.filter((x): x is Extract<SceneItem, { kind: "segment" }> => x.kind === "segment" && !!x.dash);
    expect(ext).toHaveLength(1);
    expect(ext[0].a.price).toBe(11.8);
  });

  it("cắt mép trái: mô hình bắt đầu trước nến đầu không bị bỏ, báo clipped, biên giữ độ dốc", () => {
    const r = insightDetailSceneItems(bars, CONF);
    expect(r.drawn).toBe(1);
    expect(r.clipped).toBe(1);
    const band = r.items.find((x) => x.kind === "band") as Extract<SceneItem, { kind: "band" }>;
    expect(band.t1).toBe(days[0]);
    const poly = r.items.find((x) => x.kind === "poly" && x.nodeStyle === "halo") as Extract<SceneItem, { kind: "poly" }>;
    expect(poly.nodeLabels).toEqual(["Đỉnh hồi", "Đáy 2"]);
  });

  it("ngoài vùng nến -> dropped", () => {
    const r = insightDetailSceneItems(bars, { ...CONF, startDate: "2026-07-01", endDate: "2026-08-01" });
    expect(r).toMatchObject({ drawn: 0, dropped: 1, items: [] });
  });
});

describe("insightToChartWeekly", () => {
  it("đổi MỌI trường ngày sang thứ Hai (kết cục thứ Sáu 2026-09-04 -> 2026-08-31)", () => {
    const w = insightToChartWeekly({ ...CONF, outcome: { kind: "TARGET1", date: "2026-09-04" }, confirmDate: "2026-09-11", apexDate: "2026-09-18",
      curve: { startDate: "2026-08-28", N: 5, c0: 1, b1: 0, q: 0 }, targetsHitAfter: [{ k: 1, date: "2026-09-25" }], breakout: { date: "2026-09-04", price: 1, confirmDate: "2026-09-11" } });
    expect(w.outcome?.date).toBe("2026-08-31");
    expect(w.confirmDate).toBe("2026-09-07");
    expect(w.breakout).toEqual({ date: "2026-08-31", price: 1, confirmDate: "2026-09-07" });
    expect(w.apexDate).toBe("2026-09-14");
    expect(w.curve?.startDate).toBe("2026-08-24");
    expect(w.targetsHitAfter).toEqual([{ k: 1, date: "2026-09-21" }]);
    expect(w.startDate).toBe("2026-08-17");
  });

  it("khung W qua insightPatternScene: kết cục tuần không bị đẩy sang tuần sau", () => {
    const mondays = ["2026-08-03", "2026-08-10", "2026-08-17", "2026-08-24", "2026-08-31", "2026-09-07", "2026-09-14"];
    const wb = mondays.map((date, i) => ({ date, open: 10, high: 11, low: 9, close: 10 + i, volume: 1 }));
    const wk: PringInsightShape = { ...CONF, startDate: "2026-08-07", endDate: "2026-08-21", points: [], lines: [{ name: "Cổ", p0: 12, p1: 12, d0: "2026-08-07", d1: "2026-08-21" }],
      breakout: { date: "2026-08-28", price: 12.4 }, confirmDate: "2026-08-28", outcome: { kind: "TARGET1", date: "2026-09-04" }, targetsHitAfter: [] };
    const r = insightPatternScene(wb, "W", [], [wk], null, { weekly: "2026-09-18" })!;
    for (const h of hl(r.items)) { expect(h.t1).toBe("2026-08-24"); expect(h.t2).toBe("2026-08-31"); }
  });
});

describe("layoutLevelLabels (T-064 PR3: nhãn mức tránh nến)", () => {
  // 10 nến: 0..4 dao động 9–11, 5..9 dao động 14–16 -> mức 10 trống ở nến 5..9, bị nến che ở 0..4
  const dd = Array.from({ length: 10 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`);
  const bb = dd.map((date, i) => (i < 5 ? { date, open: 10, high: 11, low: 9, close: 10, volume: 1 } : { date, open: 15, high: 16, low: 14, close: 15, volume: 1 }));
  const lab = { text: "T1", color: "#fff", priority: 82 };
  it("ô nhãn ở đầu phải đè nến -> lùi dọc theo mức tới chỗ trống; nhãn không cắt dải thấp–cao (có đệm) của nến nó phủ", () => {
    const r = layoutLevelLabels([{ kind: "hline", t1: dd[0], t2: dd[9], price: 15, color: "#fff", label: lab }], bb, dd);
    const t = r.find((x) => x.kind === "text") as Extract<SceneItem, { kind: "text" }>;
    expect(t.t).toBe(dd[4]); // nhãn canh phải: ô = 6 nến tính về bên trái điểm neo; nến 0..4 thấp–cao 9–11 (đệm 1,2) -> 15 trống
    expect(t.align).toBe("end");
    const j = dd.indexOf(t.t);
    for (let k = Math.max(0, j - 5); k <= j; k++) expect(15 < bb[k].low - 1.2 || 15 > bb[k].high + 1.2).toBe(true);
    expect((r[0] as Extract<SceneItem, { kind: "hline" }>).label).toBeUndefined();
  });
  it("không chỗ trống -> đầu phải, nhãn đẩy ra trên đỉnh / dưới đáy cụm nến (phía gần mức hơn); mức không có t2 / không nhãn giữ nguyên", () => {
    const r = layoutLevelLabels([{ kind: "hline", t1: dd[5], t2: dd[9], price: 15.5, color: "#fff", label: lab }], bb, dd);
    const t = r.find((x) => x.kind === "text") as Extract<SceneItem, { kind: "text" }>;
    expect(t).toMatchObject({ t: dd[9], dy: -2, align: "end" });
    expect(t.price).toBeCloseTo(16 + 1.2); // đỉnh cụm 16 + đệm 0,6 × biên độ trung vị 2
    const flat = dd.map((date) => ({ date, open: 15, high: 16, low: 14, close: 15, volume: 1 })); // cả cửa sổ là cụm 14–16 -> 14,4 gần đáy hơn
    const d = layoutLevelLabels([{ kind: "hline", t1: dd[5], t2: dd[9], price: 14.4, color: "#fff", label: lab }], flat, dd).find((x) => x.kind === "text") as Extract<SceneItem, { kind: "text" }>;
    expect(d.price).toBeCloseTo(14 - 1.2);
    expect(d.dy).toBe(10);
    const keep: SceneItem[] = [{ kind: "hline", t1: dd[0], t2: null, price: 15, color: "#fff", label: lab }, { kind: "vline", t: dd[3], color: "#fff" }];
    expect(layoutLevelLabels(keep, bb, dd)).toEqual(keep);
  });
});
