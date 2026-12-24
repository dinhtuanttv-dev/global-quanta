// @vitest-environment node
// SN4 — mô hình Pattern trên chart chính có đủ các lớp như "Mô phỏng trên giá thật" ở Bộ lọc.
import { describe, expect, it } from "vitest";
import { patternFullSceneItems } from "./patternFullScene";
import { day, pattern } from "../patterns/fixtures";

const dates = Array.from({ length: 60 }, (_, i) => day(i));

describe("patternFullSceneItems", () => {
  it("đủ lớp: thân, biên + kéo tới phá vỡ, điểm, phá vỡ + xác nhận, thất bại 50%, mục tiêu 1×/2× (✓)", () => {
    const p = pattern({ startDate: day(5), endDate: day(40), failLevel: 98, targets: [110, 115], targetsHit: [{ k: 1, date: day(55) }],
      lines: [{ name: "Biên trên", i0: 5, p0: 106, i1: 35, p1: 104, d0: day(5), d1: day(35) }],
      points: [{ name: "Đỉnh 1", i: 5, date: day(5), price: 106 }, { name: "Đáy 1", i: 12, date: day(12), price: 96 }],
      breakout: { date: day(45), price: 104.5, volRatio: 1.8, confirmDate: day(47) } });
    const it = patternFullSceneItems(p, dates);
    const kinds = it.map((x) => x.kind);
    expect(kinds).toContain("band");
    const segs = it.filter((x) => x.kind === "segment") as Extract<(typeof it)[number], { kind: "segment" }>[];
    expect(segs).toHaveLength(2);
    expect(segs[1].b.t).toBe(day(45));
    const labels = it.map((x) => ("label" in x && x.label ? x.label.text : "")).join("|");
    expect(labels).toMatch(/Dừng lỗ · thất bại 50% 98/);
    expect(labels).toMatch(/Mục tiêu 1× 110 ✓/);
    expect(labels).toMatch(/Mục tiêu 2× 115(?! ✓)/);
    expect(labels).toMatch(/▲ Phá vỡ [0-9.,]+ · \d{2}\/\d{2}/);
    expect(labels).toMatch(/Xác nhận/);
    expect(it.some((x) => x.kind === "poly" && x.nodeLabels?.join() === "Đỉnh 1,Đáy 1")).toBe(true);
  });
  it("chưa phá vỡ: KHÔNG kéo dài biên (như PringSketch của Bộ lọc — SN5-A / Q1 16/12/2026)", () => {
    const p = pattern({ breakout: null, lines: [{ name: "Biên dưới", i0: 0, p0: 95, i1: 50, p1: 97, d0: day(0), d1: day(50) }] });
    const segs = patternFullSceneItems(p, dates).filter((x) => x.kind === "segment") as Extract<ReturnType<typeof patternFullSceneItems>[number], { kind: "segment" }>[];
    expect(segs).toHaveLength(1);
    expect([segs[0].a.t, segs[0].b.t]).toEqual([day(0), day(50)]);
  });
  it("khung tuần: ngày Gateway quy về thứ Hai của tuần", () => {
    const mondays = ["2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30"];
    const p = pattern({ timeframe: "W", startDate: "2026-11-06", endDate: "2026-11-27", breakout: null, failLevel: null, targets: [],
      lines: [{ name: "Biên trên", i0: 0, p0: 10, i1: 3, p1: 9, d0: "2026-11-06", d1: "2026-11-27" }] });
    const seg = patternFullSceneItems(p, mondays).find((x) => x.kind === "segment") as { a: { t: string }; b: { t: string } };
    expect([seg.a.t, seg.b.t]).toEqual(["2026-11-02", "2026-11-23"]);
  });

  describe("T-231 S2 — đếm sóng Elliott (FEATURE_PSV2_EW)", () => {
    const tri = (prices: number[], extra = {}) => pattern({ type: "SYM_TRIANGLE", family: "triangle", dir: "bull", role: "continuation", startDate: day(0), endDate: day(50), apexDate: day(58),
      breakout: null, failLevel: 90, targets: [120], lines: [],
      points: prices.map((price, k) => ({ name: k % 2 ? `Đáy ${(k + 1) / 2}` : `Đỉnh ${k / 2 + 1}`, i: k * 10, date: day(k * 10), price })), ...extra });
    const nodes = (it: ReturnType<typeof patternFullSceneItems>) => (it.find((x) => x.kind === "poly") as { nodeLabels: string[] }).nodeLabels;
    const texts = (it: ReturnType<typeof patternFullSceneItems>) => it.map((x) => ("label" in x && x.label ? x.label.text : "text" in x ? String(x.text) : "")).join("|");

    it("tắt (mặc định): y hệt khi không truyền tuỳ chọn — nhãn Đỉnh/Đáy, vòng Đỉnh tam giác", () => {
      const p = tri([100, 80, 95, 84, 91, 87]);
      expect(patternFullSceneItems(p, dates, { waves: false })).toEqual(patternFullSceneItems(p, dates));
      expect(nodes(patternFullSceneItems(p, dates))).toEqual(["Đỉnh 1", "Đáy 1", "Đỉnh 2", "Đáy 2", "Đỉnh 3", "Đáy 3"]);
      expect(texts(patternFullSceneItems(p, dates))).toMatch(/Đỉnh tam giác/);
    });
    it("bật + khớp luật: nhãn A–E (gốc trống), vạch Hội tụ, mức vô hiệu + mục tiêu Elliott tham khảo, tiêu đề ghi Elliott", () => {
      const it = patternFullSceneItems(tri([100, 80, 95, 84, 91, 87]), dates, { waves: true });
      expect(nodes(it)).toEqual(["", "A", "B", "C", "D", "E"]);
      const t = texts(it);
      expect(t).toMatch(/Hội tụ/);
      expect(t).not.toMatch(/Đỉnh tam giác/);
      expect(t).toMatch(/Vô hiệu đếm sóng/);
      expect(t).toMatch(/Elliott · cú đẩy ≈ chân rộng nhất 107 \(tham khảo\)/);
      expect(t).toMatch(/Elliott: Tam giác thu hẹp/);
      // Pring giữ nguyên: dừng lỗ 50% và mục tiêu 1×
      expect(t).toMatch(/Dừng lỗ · thất bại 50% 90/);
      expect(t).toMatch(/Mục tiêu 1× 120/);
    });
    it("bật + KHÔNG khớp luật (ảnh 57: C vượt điểm đầu B): giữ nguyên như tắt", () => {
      const p = tri([1582, 1933, 1776, 1895, 1651, 1874, 1677], { dir: "bear" });
      expect(patternFullSceneItems(p, dates, { waves: true })).toEqual(patternFullSceneItems(p, dates));
    });
  });
});
