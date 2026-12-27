// T-264: lỗi tìm được khi thử tab Ngành với dữ liệu Gateway thật.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import fixture from "../__fixtures__/sector-rotation.json";
import { honestDecision } from "../../../../lib/locnganh/honestDecision";
import { evidenceLines, withinNoise, type SectorZonesDoc } from "../../../../lib/locnganh/zones";
import type { GatewaySectorRrgDoc } from "../../../../lib/locnganh/types";

const rrg = structuredClone(fixture.rrg) as unknown as GatewaySectorRrgDoc, bank = rrg.sectors.find((s) => s.code === "8300")!;
const full = bank.constituents;
const zones: SectorZonesDoc = {
  engine: "sector-zones/SZ-v1", dataAsOf: "2026-12-25", code: "8300", name: "Ngân hàng", evidence: "pooled", state: "none", since: null, sessions: null, z: 0, breadth: 0.5, zones: [], series: [["2026-12-24", 100, 50], ["2026-12-25", 101, 50]],
  research: { source: "CafeF", from: "2009-01", to: "2026-08-14", horizon: 20, buy: { up: 0.58, base: 0.52, range: [0.54, 0.63], n: 639 }, hold: { zonePct: 5.9, zoneDrawdown: 18, indexPct: 9.1, indexDrawdown: 40 } },
  own: { from: "2022-04-01", to: "2026-12-25", horizon: 20, n: 148, up: 0.6014, base: 0.5473 },
};
vi.mock("../../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ sectorZones: true }) }));
vi.mock("../../../../hooks/useSectorZones", () => ({ useSectorZones: () => ({ data: zones, error: undefined }) }));
vi.mock("./SectorLadderGrid", async (orig) => { const real = await orig<Record<string, unknown>>(), Grid = ({ onSelectSector }: { onSelectSector: (c: string) => void }) => <button type="button" onClick={() => onSelectSector("8300")}>thang Ngân hàng</button>; return { ...real, default: Grid, SectorLadderGrid: Grid }; });
vi.mock("../../../../hooks/useSectorRotation", () => ({
  useSectorRrg: () => ({ data: rrg, error: undefined, isLoading: false }), useSectorLadder: () => ({ data: {}, error: undefined }),
  useSectorTaxonomy: () => ({}), useSectorTracking: () => ({ data: fixture.tracking, error: undefined }),
}));
vi.mock("../../../../hooks/useSectorTimingSignals", () => ({ useSectorTimingSignals: () => ({ bySector: new Map(), data: fixture.timing, status: "ready", error: null, isValidating: false, isStale: false, refresh: async () => {} }) }));
const { default: SectorRotationPanel } = await import("./SectorRotationPanel");
afterEach(() => { cleanup(); bank.constituents = full; });

describe("T-264: tab Ngành với dữ liệu thật", () => {
  it("bấm ngành ở bảng thang kỳ hạn thì cuộn tới chi tiết", () => {
    const spy = vi.fn(), old = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = spy;
    render(<SectorRotationPanel />);
    fireEvent.click(screen.getByText("thang Ngân hàng"));
    expect(spy.mock.contexts.map((el) => (el as Element).getAttribute("data-testid"))).toContain("sector-deep-panel");
    Element.prototype.scrollIntoView = old;
  });
  it("rổ dưới 4 mã: không ghi trần 25%, và nói rõ đường giá gần như của một mã", () => {
    bank.constituents = [{ ticker: "FPT", weight: 0.98 }, { ticker: "ELC", weight: 0.01 }, { ticker: "CMG", weight: 0.01 }] as typeof full;
    render(<SectorRotationPanel />);
    fireEvent.click(screen.getByText("thang Ngân hàng"));
    const text = screen.getByTestId("sector-deep-panel").textContent!;
    expect(text).toContain("dưới 4 mã nên không áp trần"); expect(text).not.toContain("trần 25%");
    expect(screen.getByTestId("sector-zones-heavy").textContent).toContain("FPT chiếm 98% rổ");
  });
  it("rổ đủ mã: vẫn ghi trần 25%, không có câu một mã", () => {
    render(<SectorRotationPanel />);
    fireEvent.click(screen.getByText("thang Ngân hàng"));
    expect(screen.getByTestId("sector-deep-panel").textContent).toContain("trần 25%");
    expect(screen.queryByTestId("sector-zones-heavy")).toBeNull();
  });
  it("điều kiện của engine không dùng chữ vùng mua, kết quả giữ nguyên", () => {
    const c = honestDecision({ level: "AVOID", headline: "h", combinedProbability: 0.5, disclaimer: "NOT_INVESTMENT_ADVICE", checks: [{ key: "inWindow", label: "Đang trong vùng mua", passed: true, detail: "Đang trong vùng mua" }] }, { hasStat: true, validated: true }).checks[0];
    expect(c.passed).toBe(true); expect(`${c.label} ${c.detail}`).not.toContain("vùng mua");
  });
  it("tỷ lệ rổ dự án: còn trong sai số thì nói thẳng; đủ xa thì không nói", () => {
    expect(evidenceLines(zones).join(" ")).toContain("60% trong 148 lần mở, bình thường 55%. Chênh lệch này còn trong sai số, chưa chắc hơn mức bình thường.");
    expect([withinNoise({ n: 148, up: 0.6014, base: 0.5473 }), withinNoise({ n: 2000, up: 0.6, base: 0.55 })]).toEqual([true, false]);
  });
});
