// T-257: liên kết chart khi một khung trễ dữ liệu.
import { describe, expect, it } from "vitest";
import { linkedIndex } from "./multiTfModel";

describe("T-257: khung trễ dữ liệu", () => {
  it("khung lớn chưa có kỳ đang rê -> không lấy kỳ trước", () => {
    expect(linkedIndex({ tf: "D", dates: ["2026-12-18", "2026-12-21"] }, 1, { tf: "W", dates: ["2026-12-07", "2026-12-14"] })).toBe(-1);
    expect(linkedIndex({ tf: "D", dates: ["2026-12-18"] }, 0, { tf: "W", dates: ["2026-12-07", "2026-12-14"] })).toBe(1);
    expect(linkedIndex({ tf: "D", dates: ["2027-01-04"] }, 0, { tf: "M", dates: ["2026-12-01"] })).toBe(-1);
  });
  it("nến cuối của khung nguồn không nhảy sang dữ liệu của ngày sau", () => {
    const to = { tf: "1H" as const, dates: ["2026-12-24T14:00:00+07:00", "2026-12-25T09:00:00+07:00"] };
    expect(linkedIndex({ tf: "D", dates: ["2026-12-24"] }, 0, to)).toBe(0);
  });
});
