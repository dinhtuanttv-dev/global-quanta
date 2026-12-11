import { describe, expect, it } from "vitest";
import { LIGHTS, shotOf, easeCine, type ShotInput } from "./director";
import { GENIE_STATES } from "./types";

const at = (o: Partial<ShotInput>) => shotOf({ state: "idle", age: 0, t: 0, ritual: "session", pointer: { x: 0, y: 0 }, reduced: false, ...o });

describe("Director", () => {
  it("triệu hồi: máy quay lùi 1,14 -> 1,0, tia sáng đỉnh giữa chừng", () => {
    expect(at({ state: "summoning", age: 0 }).zoom).toBeCloseTo(1.14);
    expect(at({ state: "summoning", age: 2.5 }).zoom).toBeCloseTo(1);
    const mid = at({ state: "summoning", age: 1.25 }).rays;
    expect(mid).toBeGreaterThan(at({ state: "summoning", age: 0.1 }).rays);
    expect(mid).toBeGreaterThan(at({ state: "summoning", age: 2.4 }).rays);
  });
  it("trở về: tiến ra 1,08, có chớp sáng gần cuối, hết bụi", () => {
    const end = at({ state: "returning", age: 1.5 });
    expect(end.zoom).toBeCloseTo(1.08); expect(end.dust).toBe(0);
    expect(at({ state: "returning", age: 1.35 }).flash).toBeGreaterThan(0.5);
    expect(at({ state: "returning", age: 0.3 }).flash).toBe(0);
  });
  it("ánh sáng theo nghi thức phiên; offline xám, không tia", () => {
    expect(at({ ritual: "atc" }).light).toBe(LIGHTS.atc);
    expect(at({ ritual: "sleep" }).light.rgb[2]).toBeGreaterThan(at({ ritual: "sleep" }).light.rgb[0]); // trăng lạnh
    expect(at({ state: "offline" }).rays).toBe(0);
  });
  it("K5: tăng / giảm không có ánh sáng hay máy quay riêng", () => {
    const n = at({ state: "speaking", t: 3 }), up = at({ state: "bullish", t: 3 }), dn = at({ state: "bearish", t: 3 });
    expect(up).toEqual(n); expect(dn).toEqual(n);
  });
  it("parallax ngược con trỏ, chỉ khi đang hiện diện", () => {
    const s = at({ pointer: { x: 1, y: -1 } });
    expect(s.panX).toBeLessThan(0); expect(s.panY).toBeGreaterThan(0);
    expect(at({ state: "summoning", pointer: { x: 1, y: 1 } }).panX).toBe(0);
  });
  it("K4 giảm hoạt ảnh: khung tĩnh cho mọi trạng thái", () => {
    for (const state of GENIE_STATES) {
      const s = at({ state, age: 1, t: 5, reduced: true, pointer: { x: 1, y: 1 } });
      expect(s.zoom).toBe(1); expect(s.panX).toBe(0); expect(s.grain).toBe(0); expect(s.flash).toBe(0);
    }
  });
  it("mọi trạng thái cho shot hữu hạn trong biên", () => {
    for (const state of GENIE_STATES) for (const age of [0, 0.7, 3]) {
      const s = at({ state, age, t: age * 3 });
      expect(s.zoom).toBeGreaterThanOrEqual(0.9999); expect(s.zoom).toBeLessThanOrEqual(1.15);
      expect(s.rays).toBeGreaterThanOrEqual(0); expect(s.rays).toBeLessThanOrEqual(1.6);
      expect(s.grain).toBeLessThanOrEqual(0.12);
    }
    expect(easeCine(0)).toBe(0); expect(easeCine(1)).toBe(1);
  });
});
