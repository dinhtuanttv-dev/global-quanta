// T-151 (rà soát ngược T-148/T-149/T-150): mỗi test lỗi trên mã trước khi sửa.
import { describe, expect, it } from "vitest";
import { Renderer, type OverlayPrimitive } from "./OverlayPrimitive";
import type { SceneItem } from "./scene";
import { fmtCountdown } from "./barCountdown";
import { pickHiLo } from "./HighLowPrimitive";
import { pivotStandard, trix } from "../detectors/studiesV2";
import { resolveAnchor, type Study } from "./studies";
import type { Time } from "lightweight-charts-v5";

function noteTexts(items: SceneItem[], x: (d: string) => number | null) {
  const owner = { scene: { items, labelBudget: 50 }, x, y: (p: number) => 200 - p, xAt: () => null, probe: () => null, pt: () => null } as unknown as OverlayPrimitive;
  const texts: string[] = [];
  const ctx = new Proxy({ fillText: (text: string) => texts.push(text), measureText: () => ({ width: 100 }) } as Record<string, unknown>,
    { get: (t, k) => (k in t ? t[k as string] : () => undefined), set: () => true });
  new Renderer(owner).draw({ useMediaCoordinateSpace: (f: (s: { context: unknown; mediaSize: { width: number; height: number } }) => void) => f({ context: ctx, mediaSize: { width: 1000, height: 400 } }) } as never);
  return texts;
}
const bar = (date: string, h: number, l: number, c: number) => ({ date, open: c, high: h, low: l, close: c, volume: 100 });

describe("T-151", () => {
  it("tiêu đề mô hình (note căn giữa) không bị ghim ở mép khi mô hình đã ra ngoài vùng nhìn", () => {
    const note = (t: string): SceneItem => ({ kind: "note", t, price: 100, text: "Tam giác", color: "#fff", align: "center" } as SceneItem);
    expect(noteTexts([note("a")], () => -400)).toEqual([]);
    expect(noteTexts([note("a")], () => 1500)).toEqual([]);
    expect(noteTexts([note("a")], () => 20)).toEqual(["Tam giác"]); // còn một phần trong khung -> vẫn vẽ (kẹp mép)
  });
  it("Pivot: neo trùng khung (mỗi kỳ một nến) vẫn có giá trị; kỳ nhiều nến ngắt ở nến cuối kỳ", () => {
    const daily = [bar("2026-03-02", 10, 8, 9), bar("2026-03-03", 12, 9, 11), bar("2026-03-04", 13, 10, 12)];
    expect(pivotStandard(daily, "D").p).toEqual([null, 9, 32 / 3]);
    const m = [bar("2026-01-30", 110, 95, 98), bar("2026-01-31", 105, 90, 100), bar("2026-02-02", 101, 99, 100), bar("2026-02-03", 101, 99, 100), bar("2026-03-02", 101, 99, 100)];
    expect(pivotStandard(m, "M").p).toEqual([null, null, 100, null, 100]);
  });
  it("Pivot Tự động như TradingView: ≤15 phút -> phiên, 1H -> tuần", () => {
    const p = { id: "st1", type: "pivot", period: 1, anchor: "auto", color: "#FF9800" } as Study;
    expect([resolveAnchor(p, "15m"), resolveAnchor(p, "1H")]).toEqual(["D", "W"]);
  });
  it("TRIX: một nến giá 0 không xoá lịch sử trước đó", () => {
    const bs = Array.from({ length: 100 }, (_, i) => bar(new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10), 0, 0, 100 + Math.sin(i / 5) * 5));
    const before = trix(bs, 9);
    const after = trix([...bs, bar("2026-12-31", 0, 0, 0)], 9);
    expect(before.filter((v) => v != null).length).toBeGreaterThan(50);
    expect(after.slice(0, 100)).toEqual(before);
    expect(after[100]).toBeNull();
  });
  it("đồng hồ: còn 999 ms hiện 00:01, đúng giờ đóng 00:00", () => {
    expect([fmtCountdown(999), fmtCountdown(1000), fmtCountdown(1), fmtCountdown(0)]).toEqual(["00:01", "00:01", "00:01", "00:00"]);
  });
  it("Cao / Thấp chỉ duyệt khoảng nến đang thấy", () => {
    const bars = Array.from({ length: 5000 }, (_, i) => ({ time: i as Time, high: 10 + (i % 7), low: 5 - (i % 3) }));
    let calls = 0;
    const pick = pickHiLo(bars, (t) => { calls++; return ((t as number) - 4750) * 4; }, 1000, 4750, 4999);
    expect(pick?.hi.i).toBeGreaterThanOrEqual(4750);
    expect(calls).toBeLessThan(300);
  });
});
