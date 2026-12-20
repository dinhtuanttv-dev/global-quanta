// T-082: chip "sát trần" trên Radar Săn cổ tức theo biên độ của sàn (trước đây cố định HOSE 7% cho mọi mã).
import { describe, expect, it } from "vitest";
import { limitBand, nearCeiling, pct } from "./to";

describe("limitBand / nearCeiling", () => {
  it("biên độ theo sàn, không rõ sàn coi như HOSE", () => {
    expect(limitBand("HOSE")).toBe(0.07);
    expect(limitBand("HNX")).toBe(0.1);
    expect(limitBand("UPCOM")).toBe(0.15);
    expect(limitBand(null)).toBe(0.07);
    expect(limitBand(undefined)).toBe(0.07);
  });
  it("ngưỡng sát trần thấp hơn biên độ 0,5 điểm %", () => {
    expect(nearCeiling("HOSE")).toBeCloseTo(0.065, 10);
    expect(nearCeiling("HNX")).toBeCloseTo(0.095, 10);
    expect(pct(nearCeiling("UPCOM"))).toBe("14,5%");
  });
});
