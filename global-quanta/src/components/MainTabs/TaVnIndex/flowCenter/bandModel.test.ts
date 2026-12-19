import { describe, expect, it } from "vitest";
import { bandSummary, bandWhiskers, LANE_MAX, type BandInfo, type PressureSession } from "./pressureModel";

const s = (date: string, o: Partial<PressureSession> = {}): PressureSession => ({ date, exchange: "HOSE", method: "BVC", ratio: 0.1, recon: "OK", reconRatio: 0, absorb: false, buyPress: 0, sellPress: 0, locked: false, ...o });
const info: BandInfo = { version: "fb-1", asOf: "2026-12-18", level: 0.8, samples: 240, cells: { "HOSE:M": { n: 240, tests: 210, coverage: 0.8, status: "OK", reason: null }, "HOSE:L": { n: 12, tests: 0, coverage: null, status: "UNCALIBRATED", reason: "Mới có 12 phiên có cả hai cách đo, cần ≥ 30." } } };

describe("dải sai số 80% trên làn Áp lực", () => {
  it("râu chỉ cho phiên BVC có dải OK, cùng thang với thanh, cắt ở ±LANE_MAX", () => {
    const list = [
      s("2026-12-16", { band: { status: "OK", band: [0.05, 0.15], cell: "HOSE:M" } }),
      s("2026-12-17", { method: "LEE_READY", band: { status: "MEASURED", band: null, cell: null } }),
      s("2026-12-18", { band: { status: "UNCALIBRATED", band: null, cell: "HOSE:L", reason: "x" } }),
      s("2026-12-19", { ratio: null, band: { status: "OK", band: [0, 0.1], cell: "HOSE:M" } }),
      s("2026-12-20", { ratio: 0.3, band: { status: "OK", band: [0.2, 0.9], cell: "HOSE:L" } }),
    ];
    const w = bandWhiskers(list, { width: 500, height: 64 });
    expect(w.map((x) => x.date)).toEqual(["2026-12-16", "2026-12-20"]);
    expect(w[0].x).toBe(50);
    expect(w[0].y1).toBeCloseTo(32 - (0.15 / LANE_MAX) * 30, 6);
    expect(w[0].y2).toBeCloseTo(32 - (0.05 / LANE_MAX) * 30, 6);
    expect(w[1].y1).toBeCloseTo(2, 6);
  });
  it("câu tóm tắt: số phiên hiệu chuẩn, phủ walk-forward, phiên BVC chưa có dải và lý do", () => {
    const list = [s("a", { band: { status: "OK", band: [0, 0.2], cell: "HOSE:M" } }), s("b", { band: { status: "UNCALIBRATED", band: null, cell: "HOSE:L", reason: "Mới có 12 phiên có cả hai cách đo, cần ≥ 30." } }), s("c", { method: "LEE_READY", band: { status: "MEASURED", band: null, cell: null } })];
    const t = bandSummary(list, info)!;
    expect(t).toContain("hiệu chuẩn trên 240 phiên");
    expect(t).toContain("walk-forward phủ 80%");
    expect(t).toContain("1/2 phiên BVC trên làn có dải");
    expect(t).toContain("Mới có 12 phiên");
    expect(bandSummary([s("a")], info)).toBeNull();
    expect(bandSummary([s("a", { band: { status: "UNCALIBRATED", band: null, cell: null } })], { ...info, samples: 0, cells: {} })).toContain("chưa có phiên nào đủ cả hai cách đo");
  });
});
