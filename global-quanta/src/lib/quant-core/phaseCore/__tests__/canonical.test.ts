// Bảng ánh xạ pha về 5 trạng thái chuẩn (tài liệu tích hợp, mục 10.1) và từ vựng bằng chứng (mục 10.2).
import { describe, expect, it } from "vitest";
import { fromCong0Phase, fromCyclePhase, fromElliottDir, fromStage4, fromTrend3, fromWyckoff, opposite, type Cong0Phase } from "../canonical";
import { mayGate, toEvidence } from "../evidence";
import { EXPECTED_STAGE } from "../../cong0/weinstein";

describe("trạng thái chuẩn", () => {
  it("Stage4 của mtf3 / Weinstein", () => {
    expect(["S1", "S2", "S3", "S4", "NA"].map((s) => fromStage4(s as "S1"))).toEqual(["TICH_LUY", "TANG", "PHAN_PHOI", "GIAM", "KHONG_RO"]);
  });
  it("Cổng 0: khớp đúng ánh xạ P→S mà đặc tả Cổng 0 đã ghi (không phải sửa logic Cổng 0)", () => {
    for (const p of ["P1", "P2", "P3", "P4", "P5", "P6"] as Cong0Phase[]) expect(fromCong0Phase(p).state).toBe(fromStage4(EXPECTED_STAGE[p as "P1"]));
    expect(fromCong0Phase("P0")).toEqual({ state: "KHONG_RO", sub: null });
    expect(fromCong0Phase("P3")).toEqual({ state: "TANG", sub: "DIEU_CHINH" });
    expect(fromCong0Phase("P5")).toEqual({ state: "GIAM", sub: "BAT_DAU" });
  });
  it("xu hướng khung Tháng / Ngày của Cổng 0", () => {
    expect([fromTrend3("TANG"), fromTrend3("GIAM"), fromTrend3("NGANG"), fromTrend3(null)]).toEqual(["TANG", "GIAM", "KHONG_RO", "KHONG_RO"]);
  });
  it("Wyckoff: A–D trong vùng, E bung ra", () => {
    expect(fromWyckoff("accumulation", "C")).toBe("TICH_LUY");
    expect(fromWyckoff("re-accumulation", "E")).toBe("TANG");
    expect(fromWyckoff("distribution", "B")).toBe("PHAN_PHOI");
    expect(fromWyckoff("re-distribution", "E")).toBe("GIAM");
    expect(fromWyckoff("undetermined", "C")).toBe("KHONG_RO");
    expect(fromWyckoff("accumulation", null)).toBe("KHONG_RO");
  });
  it("chu kỳ thời gian: biên góc và ngưỡng độ mạnh", () => {
    expect([0, 44.9, 45, 134.9, 135, 224.9, 225, 314.9, 315, 359, -10, 370].map((a) => fromCyclePhase(a, 0.9, 0.55)))
      .toEqual(["TICH_LUY", "TICH_LUY", "TANG", "TANG", "PHAN_PHOI", "PHAN_PHOI", "GIAM", "GIAM", "TICH_LUY", "TICH_LUY", "TICH_LUY", "TICH_LUY"]);
    expect(fromCyclePhase(90, 0.5, 0.55)).toBe("KHONG_RO");
    expect(fromCyclePhase(NaN, 0.9, 0.55)).toBe("KHONG_RO");
  });
  it("Elliott và cờ ngược chiều", () => {
    expect([fromElliottDir(1), fromElliottDir(-1), fromElliottDir(0)]).toEqual(["TANG", "GIAM", "KHONG_RO"]);
    expect(opposite("TANG", "GIAM")).toBe(true);
    expect(opposite("TANG", "PHAN_PHOI")).toBe(false);
  });
});

describe("từ vựng bằng chứng", () => {
  it("nhãn cũ về 5 mức; nhãn lạ về MO_TA, không tự nâng bậc", () => {
    expect(["VALIDATED", "PASS", "passed", "EXPERIMENTAL", "PENDING", "DESCRIPTIVE", "FAIL", "Failed", "MO_TA", "", "GREAT", null].map((x) => toEvidence(x)))
      .toEqual(["DA_KIEM_DINH", "DA_KIEM_DINH", "DA_KIEM_DINH", "THU_NGHIEM", "MO_TA", "MO_TA", "KHONG_DAT", "KHONG_DAT", "MO_TA", "MO_TA", "MO_TA", "MO_TA"]);
  });
  it("K1: nhãn sổ Elite EVIDENCE / EXPLORATORY / INSUFFICIENT", () => {
    expect(["EVIDENCE", "exploratory", "Insufficient"].map((x) => toEvidence(x))).toEqual(["DA_KIEM_DINH", "THU_NGHIEM", "KHONG_KET_LUAN"]);
  });
  it("chỉ DA_KIEM_DINH mới được làm cổng", () => {
    expect(["MO_TA", "THU_NGHIEM", "DA_KIEM_DINH", "KHONG_DAT", "KHONG_KET_LUAN"].map((e) => mayGate(e as "MO_TA"))).toEqual([false, false, true, false, false]);
  });
});
