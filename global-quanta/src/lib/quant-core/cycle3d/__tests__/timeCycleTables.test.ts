// Hiệu năng (12/12/2026): bảng tra DFT không được đổi một bit nào của kết quả so với bản tính trực tiếp (công thức và tham số giữ nguyên).
import { describe, expect, it } from "vitest";
import { TIME_CYCLE_D1, TIME_CYCLE_W1, timeCycleLast, timeCycleSeries } from "../schools/timeCycleCore";
import * as REF from "./timeCycleCore.reference";

function series(n: number, seed: number): number[] {
  let s = seed, px = 50;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return Array.from({ length: n }, (_, i) => (px *= Math.exp(0.03 * Math.sin((2 * Math.PI * i) / (17 + (seed % 23))) * 0.3 + (rnd() - 0.5) * 0.04)));
}

describe("cycle3d · chu kỳ thời gian: bảng tra trùng từng bit với cách tính cũ", () => {
  for (const [name, p] of [["W1", TIME_CYCLE_W1], ["D1", TIME_CYCLE_D1]] as const) {
    it(`${name}: timeCycleSeries và timeCycleLast giống hệt bản tham chiếu (Object.is từng trường)`, () => {
      for (const seed of [1, 7, 42, 99]) {
        const c = series(name === "W1" ? 260 : 700, seed);
        const a = timeCycleSeries(c, p), b = REF.timeCycleSeries(c, p);
        expect(a.length).toBe(b.length);
        for (let i = 0; i < a.length; i++) {
          for (const k of ["period", "strength", "phaseDeg", "x", "y", "z", "state"] as const) expect(Object.is(a[i][k], b[i][k]), `${name} seed ${seed} i ${i} ${k}`).toBe(true);
          expect(a[i].nextTrough).toEqual(b[i].nextTrough);
        }
        expect(timeCycleLast(c, p)).toEqual(REF.timeCycleLast(c, p));
      }
    });
  }
  it("tham số khác nhau dùng bảng riêng (không lẫn bảng W với D)", () => {
    const c = series(400, 5);
    expect(timeCycleLast(c, TIME_CYCLE_W1)).toEqual(REF.timeCycleLast(c, TIME_CYCLE_W1));
    expect(timeCycleLast(c, TIME_CYCLE_D1)).toEqual(REF.timeCycleLast(c, TIME_CYCLE_D1));
    expect(timeCycleLast(c, { ...TIME_CYCLE_W1, windowMult: 3 })).toEqual(REF.timeCycleLast(c, { ...TIME_CYCLE_W1, windowMult: 3 }));
  });
});
