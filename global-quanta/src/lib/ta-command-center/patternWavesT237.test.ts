// T-237 F5 — sửa Elliott của Smart Note: N8 (cửa sổ đếm nêm sai chiều), N9a (hình mẫu nêm mở đầu lộn ngược), N9b (câu vô hiệu tam giác
// mở rộng chờ E ngược nghĩa). Mô tả, chưa kiểm định — chỉ sửa cách đếm / vẽ / chữ, không đổi tín hiệu Pring.
import { describe, expect, it } from "vitest";
import { countedEnd, patternWaves, wavesMismatch, type WaveInput } from "./patternWaves";
import { ewTemplate } from "./patternNotes/noteWaves";
import { waveMilestonesOf } from "./patterns/milestones";
import { insightOf } from "./patterns/patternInsights";
import { day, flatBars, pattern } from "./patterns/fixtures";
import { patternFullSceneItems } from "./chart/patternFullScene";

const mk = (type: string, dir: "bull" | "bear", role: string, prices: number[], idx: number[]): WaveInput => ({
  type, family: "wedge", dir, role, timeframe: "D",
  points: prices.map((price, k) => ({ name: `P${k}`, i: idx[k], date: day(idx[k]), price })),
});
// Nêm giảm kết thúc 0..5 = 100, 80, 92, 74, 84, 70 (đi xuống) + một nhịp hồi 78 sau sóng 5 (mẫu kết thúc ở một đỉnh).
const FW = [100, 80, 92, 74, 84, 70], FWI = [0, 10, 18, 30, 38, 50];
/** Đường đi của hình mẫu: y tại nhãn "0" và "5" (0 = thấp, 1 = cao). */
const ends = (type: string, w: NonNullable<ReturnType<typeof patternWaves>>) => {
  const p = ewTemplate(type, w)!.path, y = (l: string) => p.find((x) => x[2] === l)![1];
  return { y0: y("0"), y5: y("5") };
};

describe("T-237 F5 N8: nêm có nhịp hồi sau sóng 5 vẫn đếm từ đúng điểm", () => {
  const inp = mk("FALLING_WEDGE", "bull", "reversal", [...FW, 78], [...FWI, 58]);
  it("đếm 0–5 trên 6 điểm đầu, điểm hồi để trống; vô hiệu = điểm cuối sóng 5", () => {
    const w = patternWaves(inp);
    expect(w?.tag).toBe("ED");
    expect(w!.tokens).toEqual(["0", "1", "2", "3", "4", "5", ""]);
    expect(countedEnd(w!)).toBe(5);
    expect(w!.invalidation?.price).toBe(70);
    expect(wavesMismatch(inp)).toBeNull();
  });
  it("6 điểm bắt đầu ngược chiều nêm (đáy trước) -> không đếm (chưa đủ điểm), không gán sóng 1 đi lên trong nêm giảm", () => {
    expect(patternWaves(mk("FALLING_WEDGE", "bull", "reversal", [80, 92, 74, 84, 70, 78], [10, 18, 30, 38, 50, 58]))).toBeNull();
  });
  it("chuông 'Sóng 5 hoàn tất' lấy điểm cuối sóng 4 của cách đếm (84), không lấy điểm áp chót của mẫu", () => {
    const points = [...FW, 78].map((price, k) => ({ name: `P${k}`, i: [...FWI, 58][k], date: day([...FWI, 58][k]), price }));
    const ins = insightOf(pattern({ type: "FALLING_WEDGE", family: "wedge", role: "reversal", points, startDate: day(0), endDate: day(58) }), { bars: { daily: flatBars(70), weekly: [] } });
    const done = waveMilestonesOf(ins).find((m) => m.role === "ewDone");
    expect(done?.price).toBe(84);
    expect(done?.kind).toBe("above");
  });
  it("vạch vô hiệu Elliott trên chart kẻ từ điểm cuối sóng 5, không từ nhịp hồi", () => {
    const points = [...FW, 78].map((price, k) => ({ name: `P${k}`, i: [...FWI, 58][k], date: day([...FWI, 58][k]), price }));
    const dates = flatBars(70).map((b) => b[0]);
    const items = patternFullSceneItems(pattern({ type: "FALLING_WEDGE", family: "wedge", role: "reversal", points, startDate: day(0), endDate: day(58) }), dates, { waves: true });
    const inv = items.find((x) => x.kind === "hline" && "label" in x && String(x.label?.text).startsWith("Vô hiệu đếm sóng"));
    expect(inv && "t1" in inv ? inv.t1 : null).toBe(day(50));
  });
});

describe("T-237 F5 N9a: hình mẫu nêm chéo mở đầu vẽ đúng chiều nêm", () => {
  it("nêm giảm tiếp diễn (LD) vẽ nêm ĐI XUỐNG; nêm tăng tiếp diễn vẽ nêm đi lên", () => {
    const fall = patternWaves(mk("FALLING_WEDGE", "bull", "continuation", FW, FWI))!;
    expect(fall.tag).toBe("LD");
    const f = ends("FALLING_WEDGE", fall);
    expect(f.y5).toBeLessThan(f.y0);
    const rise = patternWaves(mk("RISING_WEDGE", "bear", "continuation", [80, 92, 85, 95, 90, 97], FWI))!;
    expect(rise.tag).toBe("LD");
    const r = ends("RISING_WEDGE", rise);
    expect(r.y5).toBeGreaterThan(r.y0);
  });
  it("nêm chéo kết thúc (ED) giữ nguyên như trước: nêm giảm vẽ đi xuống, nêm tăng đi lên", () => {
    const f = ends("FALLING_WEDGE", patternWaves(mk("FALLING_WEDGE", "bull", "reversal", FW, FWI))!);
    expect(f.y5).toBeLessThan(f.y0);
    const r = ends("RISING_WEDGE", patternWaves(mk("RISING_WEDGE", "bear", "reversal", [80, 92, 85, 95, 90, 97], FWI))!);
    expect(r.y5).toBeGreaterThan(r.y0);
  });
});

describe("T-237 F5 N9b: tam giác mở rộng chờ E", () => {
  const five = { type: "BROADENING", family: "broadening", dir: "bull" as const, role: "", timeframe: "D" as const,
    points: [50, 46, 52, 44, 56].map((price, k) => ({ name: `P${k}`, i: k * 10, date: day(k * 10), price })) };
  it("không ghi 'Vô hiệu: E vượt điểm cuối C' (E phải vượt C mới hợp lệ); ghi điều kiện vào ngữ cảnh", () => {
    const w = patternWaves(five)!;
    expect(w.tag).toBe("ETR");
    expect(w.pending).toBe(true);
    expect(w.invalidation).toBeNull();
    expect(w.context).toMatch(/sóng E phải vượt điểm cuối C 44/);
  });
  it("tam giác thu hẹp chờ E vẫn giữ mức vô hiệu E vượt C", () => {
    const tri = patternWaves({ ...five, type: "SYM_TRIANGLE", family: "triangle", points: [100, 70, 92, 76, 88].map((price, k) => ({ name: `P${k}`, i: k * 10, date: day(k * 10), price })) });
    expect(tri?.invalidation?.label).toMatch(/E vượt điểm cuối C 76/);
  });
});
