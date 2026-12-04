// @vitest-environment node
// G3 (docs/wyckoff-pro/26): tuỳ chọn G3 tắt = wy-pro-1.0 y nguyên; bối cảnh Tuần chỉ dùng tuần đã đóng; 1.1 chỉ khác ở g3Week khung Ngày.
import { describe, expect, it } from "vitest";
import type { Bar } from "../math";
import { PRO_PARAMS, PRO_PARAMS_V11, wyckoffPro, type ProResult } from "./engine";
import { weekSideFn } from "./dw";

function series(n: number, seed = 7): Bar[] {
  let x = seed, p = 100;
  const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
  const out: Bar[] = [];
  const t0 = Date.UTC(2020, 0, 6);
  for (let i = 0; i < n; i++) {
    const o = p;
    p = Math.max(5, p * (1 + (rnd() - 0.5) * 0.06 + 0.02 * Math.sin(i / 40)));
    const d = new Date(t0 + i * 86400000 * (7 / 5)).toISOString().slice(0, 10);
    out.push({ date: d, open: o, high: Math.max(o, p) * 1.01, low: Math.min(o, p) * 0.99, close: p, volume: 1000 + rnd() * 2000 + (i % 37 === 0 ? 8000 : 0) });
  }
  return out;
}

describe("G3 · wy-pro-1.1", () => {
  const bars = series(600);
  it("tuỳ chọn G3 = 0 cho kết quả giống hệt 1.0", () => {
    const a = wyckoffPro(bars, "D");
    const b = wyckoffPro(bars, "D", { g3NoFrag: 0, g3Jac: 0, g3Week: 0 });
    expect(JSON.stringify(b.structures)).toBe(JSON.stringify(a.structures));
  });
  it("g3Week không có tác dụng khi không có bối cảnh Tuần", () => {
    const a = wyckoffPro(bars, "D");
    const b = wyckoffPro(bars, "D", { g3Week: 2 });
    expect(JSON.stringify(b.structures)).toBe(JSON.stringify(a.structures));
  });
  it("1.1 chỉ khác 1.0 ở g3Week khung Ngày", () => {
    expect(PRO_PARAMS_V11.D).toEqual({ ...PRO_PARAMS.D, g3Week: 2 });
    expect(PRO_PARAMS_V11.W).toEqual(PRO_PARAMS.W);
  });
  it("weekSideFn chỉ dùng tuần đã đóng TRƯỚC tuần của nến Ngày và sự kiện đã xác nhận", () => {
    const wb = [{ date: "2024-01-05" }, { date: "2024-01-12" }, { date: "2024-01-19" }];
    const week = { structures: [{ startIndex: 0, createdIndex: 0, endIndex: null, events: [{ type: "SOS", confirmedIndex: 1 }] }] } as unknown as ProResult;
    const days = [{ date: "2024-01-10" }, { date: "2024-01-12" }, { date: "2024-01-15" }];
    const f = weekSideFn(week, wb, days);
    expect(f(0)).toBe(null); // tuần 08/01: chỉ thấy tuần 05/01 (SOS chưa xác nhận)
    expect(f(1)).toBe(null); // vẫn trong tuần 08/01 — tuần 12/01 chưa đóng
    expect(f(2)).toBe("long"); // tuần 15/01: tuần 12/01 đã đóng, SOS xác nhận
  });
});
