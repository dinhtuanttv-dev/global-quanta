import { describe, it, expect } from "vitest";
import { analyzeCycle3d, summaryRow, unclearReason } from "../analyze";
import { synthBars } from "../../cong0/synthetic";
import fixture from "../../../ta-command-center/__fixtures__/ssiDaily800.json";
import type { Bar } from "../../math";

const real = (sym: "FPT" | "VNINDEX"): Bar[] => (fixture as any)[sym].bars.map((r: number[] | any) => ({ date: r[0], open: r[1], high: r[2], low: r[3], close: r[4], volume: r[5] }));

describe("cycle3d · analyzeCycle3d", () => {
  it("đủ 5 trường phái × 3 khung, Elliott không bỏ phiếu, mức bằng chứng mặc định MO_TA", () => {
    const r = analyzeCycle3d({ symbol: "SYN", daily: synthBars({ seed: 3 }) });
    for (const f of ["M", "W", "D"] as const) expect(r.views[f].map((v) => v.school)).toEqual(["weinstein", "cong0", "wyckoff", "timeCycle", "elliott"]);
    expect(r.views.W.find((v) => v.school === "elliott")!.votes).toBe(false);
    expect(Object.values(r.statuses).every((s) => s !== "DA_KIEM_DINH")).toBe(true);
    expect(r.views.W.every((v) => v.status === "MO_TA")).toBe(true);
    expect(r.cfgHash.startsWith("sha256:")).toBe(true);
  });
  it("không vẽ lại: kết quả tại asOf = kết quả trên chuỗi đã cắt sẵn, ở 4 điểm cắt", () => {
    const bars = synthBars({ seed: 11 });
    for (const cut of [0.4, 0.6, 0.8, 1].map((q) => Math.floor((bars.length - 1) * q))) {
      const asOf = bars[cut].date.slice(0, 10);
      const a = analyzeCycle3d({ symbol: "S", daily: bars, asOf }), b = analyzeCycle3d({ symbol: "S", daily: bars.slice(0, cut + 1) });
      const strip = (x: typeof a) => JSON.stringify({ v: x.views, e: x.ensemble, h: x.inputHash });
      expect(strip(a)).toBe(strip(b));
    }
  });
  it("cửa sổ thời gian ẩn khi H-ENS-3 chưa đạt", () => {
    const r = analyzeCycle3d({ symbol: "SYN", daily: synthBars({ seed: 5 }) });
    for (const f of ["W", "D"] as const) expect(r.views[f].find((v) => v.school === "timeCycle")!.window).toBe(null);
  });
  it("tắt bớt trường phái bằng công tắc schools", () => {
    const r = analyzeCycle3d({ symbol: "SYN", daily: synthBars({ seed: 5 }), schools: ["weinstein", "cong0"] });
    expect(r.views.W.length).toBe(2);
  });
  it("chạy được trên dữ liệu thật FPT 800 phiên (chỉ kiểm tra vận hành, không kiểm định)", () => {
    const r = analyzeCycle3d({ symbol: "FPT", daily: real("FPT") });
    const s = summaryRow(r);
    expect(s.ma).toBe("FPT"); expect(s.asOf).toBe(real("FPT")[real("FPT").length - 1].date.slice(0, 10));
    expect(r.views.W.filter((v) => v.votes).length).toBe(4);
    expect(JSON.stringify(s).length).toBeLessThan(1500);
  });
});

describe("cycle3d · dòng tóm tắt giải thích phiếu không rõ", () => {
  it("khong_ro = đúng các trường phái bỏ phiếu mà khung W KHONG_RO (Elliott không bao giờ có mặt), kèm mã lý do", async () => {
    const { analyzeCycle3d, summaryRow } = await import("../analyze");
    const { synthBars } = await import("../../cong0/synthetic");
    for (const seed of [1, 4, 9]) {
      const rec = analyzeCycle3d({ symbol: "S", daily: synthBars({ seed }) });
      const s = summaryRow(rec);
      const want = rec.views.W.filter((v) => v.votes && v.state === "KHONG_RO").map((v) => v.school);
      expect(s.khong_ro!.map((u) => u.s)).toEqual(want);
      expect(s.khong_ro!.some((u) => u.s === "elliott")).toBe(false);
      for (const u of s.khong_ro!) expect(u.ly_do).toBe(unclearReason(rec.views.W.find((v) => v.school === u.s)!.warnings));
    }
  });
  it("lý do không rõ: bỏ qua cảnh báo không phải lý do (CHUA_CO_BANG_KM của Weinstein), giữ mã có hậu tố", () => {
    expect(unclearReason(["CHUA_CO_BANG_KM", "CHUA_DU_DU_LIEU"])).toBe("CHUA_DU_DU_LIEU");
    expect(unclearReason(["CHUA_CO_BANG_KM"])).toBeNull();
    expect(unclearReason(["TUAN_DANG_CHAY:P3", "PHA_LECH_S4"])).toBe("TUAN_DANG_CHAY:P3");
    expect(unclearReason(undefined)).toBeNull();
    // Chuỗi ngắn: Weinstein khung W là NA → lý do phải là CHUA_DU_DU_LIEU, không phải CHUA_CO_BANG_KM.
    const s = summaryRow(analyzeCycle3d({ symbol: "S", daily: synthBars({ seed: 2 }).slice(0, 90) }));
    for (const u of s.khong_ro ?? []) expect(u.ly_do).not.toBe("CHUA_CO_BANG_KM");
    const w = (s.khong_ro ?? []).find((u) => u.s === "weinstein");
    expect(w?.ly_do).toBe("CHUA_DU_DU_LIEU");
  });
});
