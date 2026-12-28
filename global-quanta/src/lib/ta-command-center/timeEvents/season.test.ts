// T-297: ô tháng, đoạn quanh Tết, kỳ nghỉ Tết. Chuỗi giả có đáp án biết trước.
import { describe, expect, it } from "vitest";
import { makeVnTradingCalendar, ruleHolidaySet } from "../../cotuc/vn-trading-calendar";
import type { SessionCalendar } from "./model";
import { buildSeason, monthReturns, seasonLine, tetBreak } from "./season";

const base = makeVnTradingCalendar(null), rule = [...ruleHolidaySet(2026, 2028).keys()], cal: SessionCalendar = { isTradingDay: (n) => base.isTradingDay(n), guessed: (a, b) => rule.some((d) => d >= a && d <= b) }, NOW = "2026-12-28";
/** Giá theo hệ số ngày; mặc định đứng yên. */
const series = (from: number, f: (d: string) => number = () => 1, skip: (d: string) => boolean = () => false, to = "2026-12-26") => { const out: { date: string; close: number }[] = []; let p = 100; for (let n = Math.floor(Date.UTC(from, 0, 1) / 864e5); ; n++) { const date = new Date(n * 864e5).toISOString().slice(0, 10); if (date >= to) return out; if (!base.isTradingDay(n) || skip(date)) continue; p *= f(date); out.push({ date, close: p }); } };
const month = (y: number, m: string, f: number) => (d: string) => (d.startsWith(`${y}-${m}`) ? f : 1);

describe("ô tháng", () => {
  it("tháng 1 tăng đúng ở các năm chẵn; tháng tới đếm mọi năm trước, tháng đã qua không tính chính nó", () => {
    const s = buildSeason(series(2013, (d) => (d.slice(5, 7) === "01" && Number(d.slice(0, 4)) % 2 === 0 ? 1.01 : d.slice(0, 7) === "2026-11" ? 1.01 : 1)), NOW, "2026-10-05", cal, "2022-01-01"), r = s.rows[0];
    expect([s.month, r.n, r.up]).toEqual([1, 13, 7]); expect(r.years.map((y) => y.year)).toEqual([2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]);
    const t = Object.fromEntries(s.cells.map((c) => [c.from.slice(0, 7), c.texts])); expect(t["2027-01"]).toEqual(["T1: 7/13 năm tăng", "T1 7/13", "T1"]); expect(t["2026-11"][1]).toBe("T11 0/13"); // tháng 11/2026 có tăng nhưng không được tự đếm mình
    expect(s.cells[0].from).toBe("2026-10-01"); expect(s.cells[s.cells.length - 1].from.slice(0, 7)).toBe("2027-03"); expect(t["2026-12"]).toEqual(["T12: 0/13 năm tăng", "T12 0/13", "T12"]);
    expect(seasonLine(s)).toMatch(/^Tháng 1 các năm trước: 7\/13 năm tăng, mức thường khoảng \d\/13\.$/);
  });
  it("tháng đang chạy, tháng thiếu tháng trước và tháng mã ngừng giao dịch tới cuối tháng đều bị bỏ", () => {
    const b = series(2023, () => 1, (d) => (d >= "2024-05-24" && d <= "2024-06-10") || d.startsWith("2025-03")), m = monthReturns(b, NOW, cal, "2022-01-01");
    expect(m.has("2023-01")).toBe(false); expect(m.has("2023-02")).toBe(true); expect([m.has("2024-05"), m.has("2024-06"), m.has("2024-07")]).toEqual([false, false, true]); expect([m.has("2025-03"), m.has("2025-04"), m.has("2025-05")]).toEqual([false, false, true]); expect(m.has("2026-12")).toBe(false);
  });
  it("5 tới 7 năm: không ghi số đếm; dưới 5 năm: không có ô", () => {
    const a = buildSeason(series(2020), NOW, "2026-10-05", cal, "2022-01-01"); expect(a.rows[0].n).toBe(6); expect(a.cells[a.cells.length - 1].texts).toEqual(["T3"]); expect(seasonLine(a)).toContain("ít mẫu nên không đếm");
    const c = buildSeason(series(2024), NOW, "2026-10-05", cal, "2022-01-01"); expect(c.cells).toEqual([]); expect(seasonLine(c)).toContain("mã có 2 tháng 1 trọn vẹn");
  });
});
describe("quanh Tết", () => {
  it("đo đúng 20 phiên trước và sau; ngày thật của Tết 2024 là 07/02", () => {
    const b = series(2023, month(2024, "02-0", 1.01)), s = buildSeason(b, NOW, "2026-10-05", cal, "2022-01-01"), [, pre, post] = s.rows, p = pre.years.find((y) => y.year === 2024)!, q = post.years.find((y) => y.year === 2024)!;
    expect(p.to).toBe("2024-02-07"); expect(q.from).toBe("2024-02-07"); const i = (d: string) => b.findIndex((x) => x.date === d); expect([i(p.to) - i(p.from), i(q.to) - i(q.from)]).toEqual([20, 20]); expect(p.pct).toBeCloseTo((1.01 ** 5 - 1) * 100); expect(q.pct).toBeCloseTo(0);
  });
  it("chỉ hiện từ 40 ngày trước tới 30 ngày sau Tết; mã ngừng giao dịch quanh Tết thì bỏ năm đó", () => {
    const b = series(2016), n = (d: string) => buildSeason(b, d, "2026-10-05", cal, "2022-01-01").rows.length; expect(["2026-12-27", "2026-12-28", "2027-03-08", "2027-03-09"].map(n)).toEqual([1, 3, 3, 1]);
    const h = buildSeason(series(2016, () => 1, (d) => d >= "2020-01-10" && d <= "2020-03-20"), NOW, "2026-10-05", cal, "2022-01-01"); expect(h.rows[1].years.some((y) => y.year === 2020)).toBe(false);
  });
  it("kỳ nghỉ: phiên cuối 03/02/2027, nghỉ 04–10/02, ghi dự kiến khi lịch theo quy tắc; quá xa hoặc đã qua thì không vẽ", () => {
    expect(tetBreak(cal, NOW)).toEqual({ before: "2027-02-03", from: "2027-02-04", to: "2027-02-10", label: "Nghỉ Tết 04/02–10/02 (dự kiến)", far: "Nghỉ Tết từ 04/02 (dự kiến) ›" });
    expect(tetBreak({ ...cal, guessed: () => false }, NOW)!.label).toBe("Nghỉ Tết 04/02–10/02"); expect(tetBreak(cal, "2026-12-27")).toBeNull(); expect(tetBreak(cal, "2027-02-11")).toBeNull(); expect(tetBreak(cal, "2027-02-08")).not.toBeNull();
  });
});
