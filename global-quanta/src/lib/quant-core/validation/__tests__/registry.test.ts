// Sổ giả thuyết chung: mức bằng chứng suy ra từ lần chạy, không gõ tay; kết quả cũ giữ đúng; chặn dùng tập khóa khi chọn tham số.
import { describe, expect, it } from "vitest";
import { HYPOTHESES, RUNS, familyAdjusted, registryTable, statusOf, type RunRecord } from "../registry";
import { assertNoLockData, periodOf } from "../periods";

describe("sổ giả thuyết", () => {
  it("id duy nhất; mỗi lần chạy trỏ tới một giả thuyết có trong sổ", () => {
    const ids = HYPOTHESES.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of RUNS) expect(ids).toContain(r.id);
  });
  it("kết quả cũ: MTF v3, cashGate, RON đều KHONG_DAT; Cổng 0 và v1.3 chưa chạy là MO_TA", () => {
    for (const h of ["MTF3/H1", "MTF3/H6", "CG/H1b", "RON/IC"]) expect(statusOf(h)).toBe("KHONG_DAT");
    for (const h of ["C0/TC-1", "C3D/H-ENS-1", "C3D/H-ENS-2", "C3D/H-REG-1"]) expect(statusOf(h)).toBe("MO_TA");
  });
  it("chỉ chạy khóa có mã commit đặc tả mới lên DA_KIEM_DINH; dev chỉ lên THU_NGHIEM", () => {
    const dev: RunRecord = { id: "C3D/H-ENS-1", date: "2027-01-10", dataset: "dev", verdict: "DAT", universe: 546, specCommit: "abc", p: 0.01, summary: "", source: "" };
    expect(statusOf("C3D/H-ENS-1", [dev])).toBe("THU_NGHIEM");
    const lockNoCommit = { ...dev, dataset: "lock" as const, specCommit: null, date: "2027-02-01" };
    expect(statusOf("C3D/H-ENS-1", [dev, lockNoCommit])).toBe("KHONG_KET_LUAN");
    const lock = { ...lockNoCommit, specCommit: "abc" };
    expect(statusOf("C3D/H-ENS-1", [dev, lock])).toBe("DA_KIEM_DINH");
    expect(statusOf("C3D/H-ENS-1", [dev, { ...lock, verdict: "KHONG_DAT" }])).toBe("KHONG_DAT");
  });
  it("BH trong họ giả thuyết phụ", () => {
    const r = familyAdjusted("mtf3");
    expect(r.length).toBe(5); // H5 không có p
    expect(r.every((x) => x.reject === false)).toBe(true);
    expect(registryTable().find((x) => x.id === "MTF3/H1")!.lastRun!.date).toBe("2026-10-30");
  });
});

describe("mốc dữ liệu", () => {
  it("chia dev / mô tả / khóa và chặn ngày thuộc tập khóa khi chọn tham số", () => {
    expect([periodOf("2020-12-31"), periodOf("2021-01-04"), periodOf("2025-01-02")]).toEqual(["dev", "descriptive", "lock"]);
    expect(() => assertNoLockData(["2019-05-02", "2024-12-31"])).not.toThrow();
    expect(() => assertNoLockData(["2019-05-02", "2025-01-02"])).toThrow();
  });
});
