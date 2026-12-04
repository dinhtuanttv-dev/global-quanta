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
  it("g3Week thiếu bối cảnh Tuần thì báo lỗi, không chạy âm thầm như 1.0 (T-008)", () => {
    expect(() => wyckoffPro(bars, "D", { g3Week: 2 })).toThrow(/ctx.weekSide/);
    expect(wyckoffPro(bars, "D", PRO_PARAMS_V11.D, { weekSide: () => null }).version).toBe("wy-pro-1.1");
    expect(wyckoffPro(bars, "D").version).toBe("wy-pro-1.0");
  });
  it("bối cảnh Tuần ngược phía làm 1.1 khác 1.0 (đường gọi thật có tác dụng)", () => {
    const a = wyckoffPro(bars, "D", PRO_PARAMS_V11.D, { weekSide: () => null });
    const sides = new Set(a.structures.map((s) => s.side).filter(Boolean));
    const against = (i: number) => (a.structures.some((s) => s.side === "long" && s.startIndex <= i && (s.endIndex ?? 1e9) >= i) ? "short" : "long");
    const b = wyckoffPro(bars, "D", PRO_PARAMS_V11.D, { weekSide: against });
    expect(sides.size).toBeGreaterThan(0);
    expect(JSON.stringify(b.structures)).not.toBe(JSON.stringify(a.structures));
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
  it("weekSideFn coi cấu trúc còn hoạt động tới nến PHÁT HIỆN kết thúc (closedIndex), không theo endIndex ghi lùi (T-008 #1)", () => {
    const wb = [{ date: "2024-01-05" }, { date: "2024-01-12" }, { date: "2024-01-19" }, { date: "2024-01-26" }];
    const week = { structures: [{ startIndex: 0, createdIndex: 0, endIndex: 1, closedIndex: 3, events: [{ type: "SOS", confirmedIndex: 0 }] }] } as unknown as ProResult;
    const f = weekSideFn(week, wb, [{ date: "2024-01-17" }, { date: "2024-01-24" }, { date: "2024-01-31" }]);
    expect(f(0)).toBe("long"); // thấy tuần 12/01: endIndex = 1 nhưng tới tuần đó engine chưa phát hiện kết thúc
    expect(f(1)).toBe("long"); // thấy tuần 19/01 (k = 2 < closedIndex 3)
    expect(f(2)).toBe(null);   // thấy tuần 26/01 = nến phát hiện kết thúc
  });
});
