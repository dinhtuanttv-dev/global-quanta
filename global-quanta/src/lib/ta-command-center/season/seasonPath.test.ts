import { describe, expect, it } from "vitest";
import { monthStat, monthStat as ms, pickYears, seasonCurve, seasonDate, seasonSeries, slotOf, yearCurves, type SeasonBar } from "./seasonPath";
import { monthlyReturns } from "../../../../backend/src/market/seasonality/monthly.js";

const DAY = 864e5;
/** Chuỗi ngày làm việc; giá = f(năm, ô trong năm) × giá nền cuối năm trước. */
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

describe("seasonPath — lịch 366 ô", () => {
  it("29/02 có ô riêng; 01/03 trùng ô ở năm nhuận và năm thường", () => {
    expect([slotOf("2025-01-01"), slotOf("2024-02-29"), slotOf("2024-03-01"), slotOf("2025-03-01"), slotOf("2025-12-31")]).toEqual([0, 59, 60, 60, 365]);
  });
  it("nến tuần (Thứ Hai) đại diện Thứ Sáu, kể cả tuần vắt năm; nến tháng đại diện ngày cuối tháng", () => {
    expect(seasonDate("W", "2025-12-29")).toBe("2026-01-02");
    expect(seasonDate("M", "2024-02-01")).toBe("2024-02-29");
    expect(seasonDate("D", "2024-02-01")).toBe("2024-02-01");
  });
});

describe("seasonPath — năm trọn vẹn và không nhìn trước", () => {
  const bars = series("2014-06-02", "2026-12-25", ramp);
  const curves = yearCurves(bars, "2026-12-25");
  it("bỏ năm niêm yết dở, năm đang chạy; giữ năm có đủ mốc cuối năm trước", () => {
    expect([...curves.keys()]).toEqual([2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025]);
  });
  it("cuối năm: đường của năm sau dùng 5 năm đã xong gần nhất, không lùi quá một năm", () => {
    expect(pickYears(curves, 2027, 5).map((c) => c.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(pickYears(curves, 2026, 5).map((c) => c.year)).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(pickYears(curves, 2020, 10).map((c) => c.year)).toEqual([2015, 2016, 2017, 2018, 2019]);
    expect(pickYears(curves, 2030, 5).map((c) => c.year)).toEqual([2024, 2025]);
  });
  it("đường của năm 2024 KHÔNG đổi khi thay toàn bộ giá từ 2024 trở đi", () => {
    const other = bars.map((b) => (b.date >= "2024-01-01" ? { ...b, close: b.close * (2 + Math.sin(Date.parse(b.date))) } : b));
    const a = seasonCurve(curves, 2024, 5)!, b = seasonCurve(yearCurves(other, "2026-12-25"), 2024, 5)!;
    expect([...b.mid]).toEqual([...a.mid]);
    expect(b.years).toEqual([2019, 2020, 2021, 2022, 2023]);
  });
  it("trung vị, phần tư, số năm tăng: cuối năm 2026 = các năm +11%…+15%", () => {
    const c = seasonCurve(curves, 2026, 5)!;
    for (const [got, want] of [[c.mid[365], 13], [c.lo[365], 12], [c.hi[365], 14]]) expect(Math.abs(got - want)).toBeLessThan(0.15);
    expect(c.up[365]).toBe(5);
    expect(c.mid[0]).toBeCloseTo(0, 1);
  });
  it("bỏ xu hướng năm: chuỗi tăng đều còn gần 0 suốt năm và đúng 0 ở cuối năm", () => {
    const c = seasonCurve(curves, 2026, 10, true)!;
    expect(Math.max(...c.mid.map(Math.abs))).toBeLessThan(0.6);
    expect(c.mid[365]).toBeCloseTo(0, 6);
  });
  it("dưới 3 năm thì không vẽ", () => {
    const few = yearCurves(series("2023-06-01", "2026-12-25", ramp), "2026-12-25");
    expect([...few.keys()]).toEqual([2024, 2025]);
    expect(seasonCurve(few, 2026, 5)).toBeNull();
    expect(ms(few, 2026, 10, 3)).toBeNull();
  });
  it("năm ngừng giao dịch dài (dưới 200 phiên) bị bỏ", () => {
    const halted = bars.filter((b) => !(b.date >= "2021-02-01" && b.date <= "2021-09-01"));
    expect(yearCurves(halted, "2026-12-25").has(2021)).toBe(false);
  });
});

describe("seasonPath — chuỗi cho chart và thống kê tháng", () => {
  const bars = series("2014-06-02", "2026-12-25", (y, s) => 1 + 0.1 * Math.sin((s / 366) * 2 * Math.PI) + (y % 2 ? 0.02 : -0.02) * ((s + 1) / 366));
  it("mỗi nến một giá trị; phần tương lai nối sang năm sau rồi dừng ở 31/12", () => {
    const dates = bars.slice(-300).map((b) => b.date), future = ["2026-12-28", "2026-12-31", "2027-01-04", "2027-06-01", "2028-01-03"];
    const r = seasonSeries(bars, dates, future, "D", "2026-12-25", { spans: [5, 10] });
    expect(r.lines.map((l) => l.values.length)).toEqual([300, 300]);
    expect(r.lines[0].points.map((p) => p.date).slice(-4)).toEqual(future.slice(0, 4));
    expect(r.lines[0].points[r.lines[0].points.length - 2].year).toBe(2027);
    expect(r.lines[1].current!.years).toHaveLength(10);
    expect(r.years).toHaveLength(11);
  });
  it("lợi suất tháng trùng hàm lợi suất tháng sẵn có của dự án", () => {
    const curves = yearCurves(bars, "2026-12-25"), all = monthlyReturns(bars, { asOf: "2026-12-25" }).returns as Map<string, number>;
    for (const m of [1, 2, 7, 12]) {
      const want = [2021, 2022, 2023, 2024, 2025].map((y) => all.get(`${y}-${String(m).padStart(2, "0")}`)! * 100).sort((a, b) => a - b);
      const got = monthStat(curves, 2026, 5, m)!;
      expect(got.n).toBe(5);
      expect(got.mid).toBeCloseTo(want[2], 8); expect(got.min).toBeCloseTo(want[0], 8); expect(got.max).toBeCloseTo(want[4], 8);
      expect(got.up).toBe(want.filter((x) => x > 0).length);
    }
  });
});
