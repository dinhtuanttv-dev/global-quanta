// T-256: vùng tương đồng không bao giờ ngắn hơn bốn tuần (kể cả sau khi cắt chỗ chồng với vùng ngược chiều).
import { describe, expect, it } from "vitest";
import { ZONE, findZones, rng } from "./seasonPath";

describe("findZones — T-256", () => {
  it("hạt giống 2 từng cho vùng 27 ngày", () => {
    const r = rng(2), amp = Array.from({ length: 12 }, () => (r() - 0.5) * 0.008);
    const logs = Array.from({ length: 5 }, () => { const o = new Float64Array(366); let v = 0; for (let s = 0; s < 366; s++) { v += amp[Math.min(11, Math.floor(s / 30.5))] + (r() - 0.5) * 0.006; o[s] = v; } return o; });
    const zones = findZones(logs);
    expect(zones.length).toBeGreaterThan(3);
    expect(Math.min(...zones.map((z) => z.to - z.from))).toBeGreaterThanOrEqual(ZONE.window);
  });
});
