// T-238: chỗ trống cho thẻ mức giá tính theo px. Không đòi chỗ (mọi lớp khác) thì khoảng xem y như trước.
import { describe, expect, it, vi } from "vitest";
import { TVChartManager } from "./TVChartManager";

const fake = (o: { width: number; labelPx: number; bars?: number }) => {
  const ts = { fitContent: vi.fn(), setVisibleLogicalRange: vi.fn(), options: () => ({ rightOffset: 18 }) };
  return Object.assign(Object.create(TVChartManager.prototype) as object, { chart: { paneSize: () => ({ width: o.width, height: 400 }), timeScale: () => ts }, labelPx: o.labelPx, rightOffset: 18, currentBars: Array.from({ length: o.bars ?? 750 }) }) as unknown as Pick<TVChartManager, "showLast" | "fit" | "roomFor"> & { chart: { timeScale: () => typeof ts } };
};
describe("chỗ trống bên phải theo px", () => {
  it("xem 1 tháng (21 nến) không còn là khung gần như trống: phần trống bằng đúng số px cần", () => {
    const m = fake({ width: 1200, labelPx: 160 });
    m.showLast(21);
    const { from, to } = m.chart.timeScale().setVisibleLogicalRange.mock.calls[0][0] as { from: number; to: number }, blank = to - 749;
    expect(from).toBe(729);
    expect((blank / (21 + blank)) * 1200).toBeGreaterThanOrEqual(160);
    expect(blank / (21 + blank)).toBeLessThan(0.2);
  });
  it("điện thoại: tối đa 35% bề rộng", () => expect(fake({ width: 200, labelPx: 160 }).roomFor(100)).toBe(Math.ceil((100 * 70) / 130)));
  it("Vừa khung trên điện thoại: chỗ trống không vượt 35% dù nến hẹp tới mức tối thiểu 0,5 px", () => {
    const n = fake({ width: 330, labelPx: 96 }).roomFor(750);
    expect(n * 0.5).toBeLessThanOrEqual(330 * 0.35 + 1);
  });
  it("tắt lớp: khoảng trống được kéo về dù con số rightOffset không đổi", () => {
    const applied: number[] = [], ts = { getVisibleLogicalRange: () => ({ from: 700, to: 800 }), setVisibleLogicalRange: vi.fn() };
    const m = Object.assign(Object.create(TVChartManager.prototype) as object, { chart: { timeScale: () => ts, applyOptions: (o: { timeScale: { rightOffset: number } }) => applied.push(o.timeScale.rightOffset) }, labelPx: 0, rightOffset: 15, roomReleased: false, currentBars: Array.from({ length: 750 }) }) as unknown as Pick<TVChartManager, "setLabelRoom" | "setRightOffset">;
    m.setRightOffset(15); expect(applied).toEqual([]);
    m.setLabelRoom(160); m.setLabelRoom(0); m.setRightOffset(15);
    expect(applied).toEqual([15]);
  });
  // Đo trên production 26/12 (điện thoại, FPT): mở đầu 264..751 (2 nến trống); bật lớp 433..920; tắt ra 277..764 thay vì về 264..751.
  it.each([[2, "điện thoại"], [15, "máy tính"]])("tắt lớp: trả đúng lề phải trước khi bật (%i nến, %s)", (gap) => {
    let view = { from: 749 + gap - 487, to: 749 + gap };
    const before = { ...view };
    const ts = { getVisibleLogicalRange: () => view, setVisibleLogicalRange: (r: { from: number; to: number }) => { view = r; } };
    const apply = (o: { timeScale: { rightOffset: number } }) => { view = { from: 749 + o.timeScale.rightOffset - (view.to - view.from), to: 749 + o.timeScale.rightOffset }; };
    const m = Object.assign(Object.create(TVChartManager.prototype) as object, { chart: { timeScale: () => ts, applyOptions: apply }, labelPx: 0, rightOffset: 15, roomReleased: false, gapBeforeRoom: null, currentBars: Array.from({ length: 750 }) }) as unknown as Pick<TVChartManager, "setLabelRoom" | "setRightOffset">;
    m.setLabelRoom(96); m.setRightOffset(171);
    expect(view.to).toBe(920);
    m.setLabelRoom(0); m.setRightOffset(15);
    expect(view).toEqual(before);
  });
  it("không đòi chỗ: showLast và Vừa khung như cũ", () => {
    const m = fake({ width: 1200, labelPx: 0 });
    m.showLast(21); m.fit();
    expect(m.chart.timeScale().setVisibleLogicalRange.mock.calls).toEqual([[{ from: 729, to: 767 }]]);
    expect(m.chart.timeScale().fitContent).toHaveBeenCalledTimes(1);
  });
});
