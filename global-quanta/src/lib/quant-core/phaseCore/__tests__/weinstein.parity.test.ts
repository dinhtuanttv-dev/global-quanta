// Một bộ Weinstein: giai đoạn mà Cổng 0 đọc (cong0/weinstein.ts) phải trùng giai đoạn của lõi chung (phaseCore/weinstein.ts) ở khung D và W.
import { describe, expect, it } from "vitest";
import { stagesOnDaily } from "../weinstein";
import { weinsteinStages } from "../../cong0/weinstein";
import { synthBars } from "../../cong0/synthetic";

describe("một bộ Weinstein", () => {
  it("Cổng 0 và lõi chung ra cùng giai đoạn từng phiên (D và W), trên nhiều chuỗi giả lập", () => {
    for (const seed of [1, 4, 9, 23]) {
      const bars = synthBars({ seed });
      for (const f of ["D", "W"] as const) expect(stagesOnDaily(bars, f).stage).toEqual(weinsteinStages(bars, { WEINSTEIN_FRAME: f }));
    }
  });
  it("khung W không nhìn trước: cắt chuỗi ở phiên t cho cùng giai đoạn tại t", () => {
    const bars = synthBars({ seed: 3 });
    const full = stagesOnDaily(bars, "W").stage;
    for (const t of [300, 455, 610, bars.length - 1]) expect(stagesOnDaily(bars.slice(0, t + 1), "W").stage[t]).toBe(full[t]);
  });
});
