// SN5-D (16/12/2026): nhãn neo ở nến cuối (mức giá của SEPA / CAN SLIM cũ / Base / Hợp lưu) tràn mép phải vùng vẽ từng bị BỎ ÂM THẦM
// (không vẽ, cũng không tính vào "+n nhãn ẩn") — thấy trên chart HCM: mất nhãn "Biên trên range". Nay dịch trái cho vừa khung.
import { describe, expect, it } from "vitest";
import { placeLabels, type LabelBox } from "./scene";

const box = (x: number, w: number, y = 50, priority = 85): LabelBox => ({ x, y, w, h: 10, text: `L${x}`, color: "#fff", priority });

describe("placeLabels — mép phải", () => {
  it("điểm neo trong khung, chữ tràn mép phải: dịch trái cho vừa, vẫn vẽ", () => {
    const p = placeLabels([box(950, 120)], 1000, 400);
    expect(p).toHaveLength(1);
    expect(p[0].x).toBe(880);
  });
  it("điểm neo ngoài khung (bên phải hoặc trái): vẫn không vẽ", () => {
    expect(placeLabels([box(1001, 50), box(-5, 50)], 1000, 400)).toHaveLength(0);
  });
  it("sau khi dịch vẫn tránh chồng nhãn khác", () => {
    const p = placeLabels([box(870, 60, 50, 90), box(960, 120, 50, 80)], 1000, 400);
    expect(p.map((x) => x.text)).toEqual(["L870"]);
  });
});
