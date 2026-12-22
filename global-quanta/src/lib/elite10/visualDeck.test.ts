// T-196: mô hình thuần của buồng trực quan — số đúng nguồn, ca biên (không pivot, không phiên trước, v1.1 vs v1.2).
import { describe, expect, it } from "vitest";
import fixture from "./__fixtures__/deck-2026-11-18.json";
import type { EliteDecision } from "./decisionTypes";
import { boxModel, chamberModel, compareModel, heatColor, marketModel, positionModel } from "./visualDeck";

const d = fixture.decision as unknown as EliteDecision;
const withMarket = (m: EliteDecision["hl"] extends infer H ? (H extends { market: infer M } ? M : never) : never, extra: Record<string, unknown> = {}) => ({ ...d, hl: { ...d.hl!, market: m, ...extra } }) as EliteDecision;

describe("visualDeck", () => {
  it("1 · nhiệt độ thị trường: độ rộng, chế độ, màu; mốc phiên có khoá bảng + vào / ra / giữ; cảnh báo vàng chỉ khi thị trường yếu", () => {
    const m = marketModel(withMarket({ regime: "WEAK", regimeVi: "Thị trường yếu", bias: "downtrend", breadth: 29.5, guard: false }));
    expect(m.breadth).toBe(29.5); expect(m.band).toBe("narrow"); expect(m.tone).toBe("#ff4d6d");
    expect(m.milestones[0].text).toMatch(/đóng cửa/);
    expect(m.milestones.some((x) => /giữ \d+ mã/.test(x.text))).toBe(true);
    expect(m.milestones.some((x) => /Thị trường yếu/.test(x.text))).toBe(true);
    const up = marketModel(withMarket({ regime: "UP", regimeVi: "Thị trường tăng", bias: "uptrend", breadth: 70, guard: false }));
    expect(up.band).toBe("wide"); expect(up.milestones.some((x) => /yếu/.test(x.text))).toBe(false);
    expect(marketModel(withMarket(null)).breadth).toBeNull();
    const v12 = marketModel(withMarket({ regime: "WEAK", regimeVi: "Thị trường yếu", bias: null, breadth: 20, guard: false }, { v12: { weak: { level: "yellow", textVi: "x" }, stopped: [{ ticker: "AAA", ret: -0.09 }] } }));
    expect(v12.milestones.some((x) => /Cắt lỗ −8%: AAA/.test(x.text) && x.tone === "bad")).toBe(true);
    expect(v12.milestones.some((x) => /Cảnh báo vàng/.test(x.text))).toBe(true);
  });
  it("2 · hộp danh mục: đủ mã, xếp theo tỷ trọng; màu nhiệt đỏ khi sát ngưỡng, xanh khi xa; mã gần ngưỡng bán nhất", () => {
    const m = boxModel(d);
    expect(m.discs.length).toBe(d.portfolio.length);
    for (let i = 1; i < m.discs.length; i++) expect(m.discs[i - 1].weight).toBeGreaterThanOrEqual(m.discs[i].weight);
    const minBuf = Math.min(...d.portfolio.map((p) => p.hl!.exitBufferLs ?? Infinity));
    expect(m.nearest?.buffer).toBe(minBuf);
    expect(heatColor(0)).toBe("rgb(255,59,92)"); expect(heatColor(40)).toBe("rgb(63,233,255)"); expect(heatColor(null)).not.toBe(heatColor(0));
    expect(m.cash).toBe(d.hl!.cash);
  });
  it("3 · đĩa vị trí giá: giá vào = giá / (1 + từ lúc vào), cắt lỗ = giá vào × 0,92; v1.1 -> 'tham khảo', v1.2 -> 'v12'; không pivot vẫn có cắt lỗ", () => {
    const p0 = d.portfolio[0];
    const dd = { ...d, portfolio: [{ ...p0, close: 54500, hl: { ...p0.hl!, sinceRet: 0.0878, pz: { ...(p0.hl!.pz ?? {}), state: "BUY_ZONE", pivot: 53600, zoneLow: 51992, zoneHigh: 56280, lane: "CORE", hotReasons: [], missingVi: [] } } }] } as unknown as EliteDecision;
    const m = positionModel(dd, p0.ticker)!;
    expect(m.entry).toBeCloseTo(54500 / 1.0878, 6);
    expect(m.stop).toBeCloseTo((54500 / 1.0878) * 0.92, 6);
    expect(m.toStop).toBeCloseTo(1 - ((54500 / 1.0878) * 0.92) / 54500, 9);
    expect(m.vsPivot).toBeCloseTo(54500 / 53600 - 1, 9);
    expect(m.stopBasis).toBe("ref");
    expect(positionModel({ ...dd, hl: { ...dd.hl!, v12: { stopLoss: 0.08 } } } as unknown as EliteDecision, p0.ticker)!.stopBasis).toBe("v12");
    const noPivot = positionModel({ ...dd, portfolio: [{ ...dd.portfolio[0], hl: { ...dd.portfolio[0].hl!, pz: { state: "NO_SETUP", lane: "CORE", hotReasons: [], missingVi: [] } } }] } as unknown as EliteDecision, p0.ticker)!;
    expect(noPivot.pivot).toBeNull(); expect(noPivot.stop).not.toBeNull();
    expect(positionModel(dd, "KHONGCO")).toBeNull();
  });
  it("4 · hai phiên: phiên trước = phiên gần nhất TRƯỚC ngày bảng; đếm Vùng mua / Hợp lưu; mã vào / ra; không có lịch sử -> null", () => {
    const sessions = [
      { date: "2000-01-01", held: [{ t: "ZZZ", pz: "BUY_ZONE", cls: "STRONG", w: 0.1 }] },
      { date: "2026-11-17", held: [{ t: "AAA", pz: "BUY_ZONE", cls: "STRONG", w: 0.1 }, { t: d.portfolio[0].ticker, pz: "IN_BASE", cls: "NOT_T1", w: 0.1 }] },
      { date: d.date, held: [] },
    ];
    const m = compareModel(d, sessions);
    expect(m.prev?.date).toBe("2026-11-17");
    expect(m.prev?.inZone).toBe(1); expect(m.prev?.confluence).toBe(1);
    expect(m.left).toEqual(["AAA"]);
    expect(m.entered).toEqual(d.portfolio.slice(1).map((p) => p.ticker));
    expect(m.dConfluence).toBe(m.cur.confluence - 1);
    expect(compareModel(d, []).prev).toBeNull();
    expect(compareModel(d, undefined).dConfluence).toBeNull();
  });
  it("5 · buồng lọc: 5 tấm đúng phễu; số bị loại = chênh lệch; tấm Hợp lưu báo động khi ngành phản đối ≥ 50% mã đạt tầng 1", () => {
    const m = chamberModel(d), f = d.hl!.funnel;
    expect(m.stages.map((s) => s.n)).toEqual([f.panel, f.tradable, f.tier1, f.selected, f.held]);
    expect(m.stages[1].dropped).toBe(f.panel - f.tradable);
    const alarm = chamberModel({ ...d, hl: { ...d.hl!, funnel: { ...f, tier1: 10, selected: 2 }, countsRaw: { ...(d.hl!.countsRaw ?? { queue: 0, queueIlliquid: 0, sectorNa: 0, candidates: 0 }), against: 8 } } } as EliteDecision);
    expect(alarm.stages[3].alarm).toBe(true);
    expect(alarm.stages[3].reasonVi).toMatch(/8 mã bị ngành phản đối/);
  });
});
