import { describe, expect, it } from "vitest";
import { currentCurve, findZones, monthDay, pctAt, pickMode, rng, slotDate, slotOf, slotText, yearCurves, zoneDays, zoneNeed, zoneNull, type SeasonBar } from "./seasonPath";

const DAY = 864e5;
/** Chuỗi ngày làm việc; giá = nền cuối năm trước × f(năm, ô trong năm). */
function series(from: string, to: string, shape: (y: number, s: number) => number): SeasonBar[] {
  const out: SeasonBar[] = [];
  let base = 100, last = 100, y = Number(from.slice(0, 4));
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY) {
    const d = new Date(t), date = d.toISOString().slice(0, 10);
    if (d.getUTCDay() % 6 === 0) continue;
    if (d.getUTCFullYear() !== y) { base = last; y = d.getUTCFullYear(); }
    last = base * shape(y, slotOf(date));
    out.push({ date, close: last });
  }
  return out;
}
const ramp = (y: number, s: number) => 1 + ((y - 2010) / 100) * ((s + 1) / 366);

describe("lịch 366 ô", () => {
  it("29/02 có ô riêng; 01/03 trùng ô ở năm nhuận và năm thường; đổi hai chiều khớp", () => {
    expect([slotOf("2025-01-01"), slotOf("2024-02-29"), slotOf("2024-03-01"), slotOf("2025-03-01"), slotOf("2025-12-31")]).toEqual([0, 59, 60, 60, 365]);
    for (let s = 0; s < 366; s++) expect(slotOf(slotDate(s, 2024))).toBe(s);
    expect([slotDate(59, 2025), slotDate(59, 2024), slotText(300)]).toEqual(["2025-02-28", "2024-02-29", "27/10"]);
    expect(monthDay(365)).toEqual({ m: 12, d: 31 });
  });
});

describe("đường từng năm", () => {
  const bars = series("2014-06-02", "2026-12-25", ramp), curves = yearCurves(bars, 2026);
  it("chế độ 5 năm trong 2026 là đúng 2021–2025; 10 năm là 2016–2025; sang 2027 tự dời một năm", () => {
    expect(pickMode(curves, 2026, 5).years.map((c) => c.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(pickMode(curves, 2026, 10).years.map((c) => c.year)).toEqual([2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
    expect(pickMode(yearCurves(bars, 2027), 2027, 5).years.map((c) => c.year)).toEqual([2022, 2023, 2024, 2025, 2026]);
  });
  it("gốc 0% là giá đóng cửa cuối năm trước, nên cuối năm = mức tăng cả năm dù mặt bằng giá khác nhau", () => {
    for (const y of [2021, 2025]) expect(pctAt(curves.get(y)!, 365)).toBeCloseTo(y - 2010, 0);
    expect(pctAt(curves.get(2025)!, 0)).toBeCloseTo(0, 1);
  });
  it("mã mới niêm yết hoặc ngừng giao dịch dài: bỏ năm đó và báo thiếu, KHÔNG lấy năm xa hơn bù vào", () => {
    const young = yearCurves(series("2022-06-01", "2026-12-25", ramp), 2026);
    expect(pickMode(young, 2026, 5)).toMatchObject({ missing: [2021, 2022] });
    expect(pickMode(young, 2026, 5).years.map((c) => c.year)).toEqual([2023, 2024, 2025]);
    const halted = yearCurves(bars.filter((b) => !(b.date >= "2023-02-01" && b.date <= "2023-09-01")), 2026);
    expect(pickMode(halted, 2026, 5).missing).toEqual([2023]);
    expect(pickMode(halted, 2026, 5).years.map((c) => c.year)).not.toContain(2020);
  });
  it("năm nay dừng ở phiên mới nhất; đầu năm chưa có phiên hoặc thiếu gốc thì null", () => {
    expect(currentCurve(bars, 2026)!.last).toBe(slotOf("2026-12-25"));
    expect(currentCurve(bars, 2027)).toBeNull();
    expect(currentCurve(bars.filter((b) => b.date >= "2026-01-05"), 2026)).toBeNull();
  });
  it("giá của năm nay không đổi đường các năm trước và vùng tương đồng", () => {
    const other = bars.map((b) => (b.date >= "2026-01-01" ? { ...b, close: b.close * 3 } : b)), a = pickMode(curves, 2026, 5), b = pickMode(yearCurves(other, 2026), 2026, 5);
    expect(b.years.map((c) => [...c.log])).toEqual(a.years.map((c) => [...c.log]));
  });
});

/** n năm nhiễu; các năm trong `hit` cùng đi `move` (ln) đều trong ô a…b. */
const noisy = (n: number, a: number, b: number, move: (j: number) => number, seed = 3) => { const r = rng(seed); return Array.from({ length: n }, (_, j) => { const x = new Float64Array(366); let v = 0; for (let s = 0; s < 366; s++) { v += (r() - 0.5) * 0.004 * (s % 2 ? 1 : -1) + (s > a && s <= b ? move(j) / (b - a) : 0); x[s] = v; } return x; }); };

describe("vùng tương đồng", () => {
  it("5/5 năm cùng tăng 8% trong một khoảng: tìm ra đúng khoảng đó, đúng số năm và chiều", () => {
    const z = findZones(noisy(5, 100, 150, () => 0.08));
    expect(z).toHaveLength(1);
    expect(z[0]).toMatchObject({ dir: 1, agree: 5, n: 5 });
    expect(z[0].from).toBeLessThanOrEqual(110); expect(z[0].to).toBeGreaterThanOrEqual(140);
    expect(Math.abs(z[0].mid - 8.3)).toBeLessThan(2);
  });
  it("một năm ngược chiều: chế độ 5 năm không còn vùng; 10 năm chịu được hai năm ngược, ba thì không", () => {
    const against = (k: number) => (j: number) => (j < k ? -0.08 : 0.08);
    expect(findZones(noisy(5, 100, 150, against(1)))).toEqual([]);
    expect(findZones(noisy(10, 100, 150, against(2)))[0]).toMatchObject({ agree: 8, n: 10, dir: 1 });
    expect(findZones(noisy(10, 100, 150, against(3)))).toEqual([]);
    expect([3, 4, 5, 7, 8, 9, 10].map(zoneNeed)).toEqual([Infinity, 4, 5, 7, 7, 8, 8]);
  });
  it("mức đi quá nhỏ (dưới 2%) không tính dù mọi năm cùng chiều", () => { expect(findZones(noisy(5, 100, 150, () => 0.012))).toEqual([]); });
  it("con số mỗi vùng khớp tính lại từ giá trên đúng khoảng vẽ; các vùng không chồng nhau", () => {
    const r = rng(11);
    let seen = 0;
    for (let k = 0; k < 60; k++) {
      const logs = Array.from({ length: 10 }, () => { const x = new Float64Array(366); let v = 0; for (let s = 0; s < 366; s++) x[s] = v += (r() - 0.48) * 0.05; return x; }), zs = findZones(logs);
      zs.forEach((z, i) => {
        seen++;
        const rs = logs.map((l) => l[z.to] - l[z.from]).sort((a, b) => a - b);
        expect(rs.filter((x) => x * z.dir > 0).length).toBe(z.agree); expect(z.agree).toBeGreaterThanOrEqual(8);
        expect(z.min).toBeCloseTo(Math.expm1(rs[0]) * 100, 9); expect(z.max).toBeCloseTo(Math.expm1(rs[9]) * 100, 9); expect(z.mid).toBeCloseTo(Math.expm1((rs[4] + rs[5]) / 2) * 100, 9);
        expect(z.to - z.from).toBeGreaterThanOrEqual(21);
        expect(z.from).toBeGreaterThanOrEqual(i ? zs[i - 1].to : 0);
      });
    }
    expect(seen).toBeGreaterThan(20);
  });
  it("đối chứng: nhịp mùa thật nổi hơn mức xáo lịch; chuỗi ngẫu nhiên thì không; cùng đầu vào cho cùng con số", () => {
    const r = rng(5), walk = (season: number) => Array.from({ length: 10 }, () => { const x = new Float64Array(366); let v = 0; for (let s = 0; s < 366; s++) x[s] = v += (r() - 0.5) * 0.03 + season * Math.sin((s / 366) * 6 * Math.PI); return x; });
    const real = walk(0.008), n = zoneDays(findZones(real)), c = zoneNull(real, n);
    expect(n).toBeGreaterThan(200); expect(c.atLeast).toBeLessThan(0.05);
    expect(zoneNull(real, n)).toEqual(c);
    let low = 0;
    for (let k = 0; k < 40; k++) { const l = walk(0), m = zoneDays(findZones(l)); if (m && zoneNull(l, m, 100).atLeast < 0.05) low++; }
    expect(low).toBeLessThanOrEqual(6); // mức danh nghĩa 5% của 40 lần là 2
  });
});
