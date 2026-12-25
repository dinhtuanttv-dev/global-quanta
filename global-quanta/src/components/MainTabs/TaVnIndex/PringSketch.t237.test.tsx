// @vitest-environment node
// T-237 F6: hình nhỏ Pattern Scanner (Bộ lọc) — vòng "Đỉnh tam giác" ở giao điểm hai biên, không phụ thuộc biên phá vỡ hôm nay (levelNow).
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PringSketch from "./PringSketch";
import { day, flatBars, pattern } from "../../../lib/ta-command-center/patterns/fixtures";

const lines = [
  { name: "Biên trên", i0: 0, p0: 110, i1: 39, p1: 106, d0: day(0), d1: day(39) },
  { name: "Biên dưới", i0: 0, p0: 90, i1: 39, p1: 94, d0: day(0), d1: day(39) },
];
const apexCy = (levelNow: number) => {
  const html = renderToStaticMarkup(<PringSketch bars={flatBars(60)} p={pattern({ lines, apexDate: day(50), levelNow })} />);
  const m = html.match(/<circle cx="[^"]+" cy="([^"]+)"[^>]*data-testid="pring-apex"/);
  return m ? Number(m[1]) : null;
};

describe("PringSketch vòng Đỉnh tam giác (T-237 F6)", () => {
  it("cùng mô hình, levelNow khác nhau -> vòng tại cùng một chỗ (giao điểm hai biên)", () => {
    const a = apexCy(104), b = apexCy(96);
    expect(a).not.toBeNull();
    expect(a).toBeCloseTo(b!, 6);
  });
});
