// @vitest-environment node
// SN3 — ngày tương lai bên phải nến cuối: bỏ cuối tuần + nghỉ lễ VN; tuần +7; tháng +1; nến trong ngày không sinh.
import { describe, expect, it } from "vitest";
import { cadenceOf, futureDates } from "./futureDates";

describe("ngày tương lai cho hình vẽ", () => {
  it("khung ngày: bỏ T7/CN và nghỉ lễ (Tết Dương lịch 2027)", () => {
    const d = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"];
    expect(cadenceOf(d)).toBe("D");
    const f = futureDates(d, 3);
    expect(f[0]).not.toBe("2027-01-01");
    expect(f).toEqual(["2027-01-04", "2027-01-05", "2027-01-06"]);
  });
  it("khung ngày thường: thứ 6 → thứ 2", () => {
    expect(futureDates(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"], 2)).toEqual(["2026-12-07", "2026-12-08"]);
  });
  it("khung tuần / tháng / trong ngày", () => {
    expect(futureDates(["2026-11-16", "2026-11-23", "2026-11-30"], 2)).toEqual(["2026-12-07", "2026-12-14"]);
    expect(cadenceOf(["2026-09-01", "2026-10-01", "2026-11-02"])).toBe("M");
    expect(futureDates(["2026-12-04 10:00", "2026-12-04 10:15"], 5)).toEqual([]);
    expect(futureDates([], 5)).toEqual([]);
  });
});
