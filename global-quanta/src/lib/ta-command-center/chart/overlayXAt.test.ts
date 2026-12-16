// SN5-C (16/12/2026): xAt (điểm "future" — đường cốc Bézier SEPA / CAN SLIM cũ, dự phóng Elliott) phải bám ĐÚNG nến khi trục thời gian
// của thư viện có thêm mốc không phải nến (trục = hợp thời gian mọi series). Trước đây xAt lấy vị trí trong danh sách nến làm
// chỉ số logic -> lệch đúng số mốc thừa (thấy trên chart VPL: đường cốc trôi khỏi nến).
import { describe, expect, it } from "vitest";
import { OverlayPrimitive, toTime } from "./OverlayPrimitive";

const dates = ["2026-01-01", "2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07"];
function mk(extraBefore: string[]) {
  const axis = [...extraBefore, ...dates].map((d) => String(toTime(d)));
  const ts = {
    timeToCoordinate: (t: unknown) => { const i = axis.indexOf(String(t)); return i < 0 ? null : i * 10; },
    logicalToCoordinate: (l: number) => l * 10,
    coordinateToLogical: (x: number) => x / 10,
  };
  const o = new OverlayPrimitive();
  o.attached({ chart: { timeScale: () => ts }, series: {}, requestUpdate: () => undefined } as never);
  o.setDates(dates);
  return o;
}

describe("OverlayPrimitive.xAt — theo toạ độ thời gian của nến", () => {
  it("trục có thêm 1 mốc trước nến đầu: k lẻ nội suy giữa hai nến kề", () => {
    const o = mk(["2025-12-31"]);
    expect(o.xAt("2026-01-01", 0)).toBe(o.x("2026-01-01"));
    expect(o.xAt("2026-01-01", 1.5)).toBe((o.x("2026-01-02")! + o.x("2026-01-05")!) / 2);
    expect(o.xAt("2026-01-02", 3)).toBe(o.x("2026-01-07"));
  });
  it("vượt nến cuối: tính từ chỉ số logic THẬT của nến cuối", () => {
    const o = mk(["2025-12-31"]);
    expect(o.xAt("2026-01-07", 2)).toBe(o.x("2026-01-07")! + 20);
    expect(o.xAt("2026-01-05", 3.5)).toBe(o.x("2026-01-07")! + 15);
  });
  it("trục chỉ có nến: như trước", () => {
    const o = mk([]);
    expect(o.xAt("2026-01-01", 2.5)).toBe(25);
    expect(o.xAt("2026-01-07", 1)).toBe(50);
  });
});
