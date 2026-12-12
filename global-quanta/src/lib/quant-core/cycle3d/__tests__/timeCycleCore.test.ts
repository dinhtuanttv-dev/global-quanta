import { describe, expect, it } from "vitest";
import { stateFromPhase, timeCycleSeries, TIME_CYCLE_W1 } from "../schools/timeCycleCore";

const sine = (n: number, P: number) => Array.from({ length: n }, (_, i) => 100 * Math.exp(0.001 * i - 0.12 * Math.cos((2 * Math.PI * i) / P)));
const circ = (a: number, b: number) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

describe("timeCycle", () => {
  it("ánh xạ góc pha sang trạng thái chuẩn", () => {
    expect(stateFromPhase(0)).toBe("TICH_LUY");
    expect(stateFromPhase(90)).toBe("TANG");
    expect(stateFromPhase(180)).toBe("PHAN_PHOI");
    expect(stateFromPhase(270)).toBe("GIAM");
    expect(stateFromPhase(330)).toBe("TICH_LUY");
  });

  it("chưa đủ dữ liệu thì KHÔNG RÕ", () => {
    const bars = timeCycleSeries(sine(150, 26));
    expect(bars.every((b) => b.state === "KHONG_RO" && b.period === null)).toBe(true);
  });

  it("tìm đúng chu kỳ và góc pha trên sóng sin sạch", () => {
    const bars = timeCycleSeries(sine(400, 26)).slice(250);
    for (const b of bars) {
      expect(b.period).toBe(26);
      expect(circ(b.phaseDeg as number, ((b.index % 26) / 26) * 360)).toBeLessThan(20);
    }
  });

  it("không vẽ lại: thanh cuối của chuỗi bị cắt trùng với chuỗi đầy đủ", () => {
    const c = sine(400, 30);
    const full = timeCycleSeries(c, TIME_CYCLE_W1);
    for (const cut of [200, 260, 333, 399]) {
      expect(timeCycleSeries(c.slice(0, cut + 1), TIME_CYCLE_W1).at(-1)).toEqual(full[cut]);
    }
  });

  it("cửa sổ đáy nằm sau thanh hiện tại", () => {
    for (const b of timeCycleSeries(sine(400, 26))) if (b.nextTrough) expect(b.nextTrough.fromIndex).toBeGreaterThan(b.index);
  });
});

import { timeCycleLast, timeCycleSeries as fullSeries } from "../schools/timeCycleCore";
describe("timeCycleLast", () => {
  it("trùng phần tử cuối của timeCycleSeries ở nhiều độ dài và hai bộ tham số", () => {
    let x = 100; const close: number[] = [];
    for (let i = 0; i < 900; i++) { x *= 1 + 0.01 * Math.sin(i / 7) + 0.004 * Math.sin(i / 23) + 0.002 * Math.cos(i * 1.7); close.push(x); }
    for (const p of [{ minPeriod: 10, maxPeriod: 40, windowMult: 1.5, minStrength: 0.55, minCv: 0.1 }, { minPeriod: 8, maxPeriod: 50, windowMult: 2, minStrength: 0.3, minCv: 0.1 }])
      for (const n of [150, 300, 512, 900]) expect(JSON.stringify(timeCycleLast(close.slice(0, n), p))).toBe(JSON.stringify(fullSeries(close.slice(0, n), p).at(-1)));
  });
});
