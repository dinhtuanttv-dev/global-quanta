// Lọc ngành (L4) — panel Xoay vòng ngành + 4 cột thời điểm ngành trong Top 20; dữ liệu thật (Gateway sector-rrg/L1,
// Project A locnganh-timing/L2) lưu làm fixture.
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import fixture from "../__fixtures__/sector-rotation.json";
import type { GatewaySectorRrg, GatewaySectorRrgDoc, Quadrant, SectorTimingSignalV2 } from "../../../../lib/locnganh/types";
import RRG4DProjection from "./RRG4DProjection";

const rrg = fixture.rrg as unknown as GatewaySectorRrgDoc;
const signals = fixture.timing.signals as unknown as SectorTimingSignalV2[];
const F = { sectorZones: false }, zonesCalls: string[] = [], T: { signals: SectorTimingSignalV2[] } = { signals };
vi.mock("../../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => F }));
vi.mock("../zones/SectorZonePanel", () => ({ default: ({ code }: { code: string }) => { zonesCalls.push(code); return <div data-testid="sector-zones">{code}</div>; } }));
vi.mock("../../../../hooks/useSectorRotation", () => ({
  useSectorRrg: () => ({ data: rrg, error: undefined, isLoading: false }),
  useSectorLadder: () => ({ data: undefined, error: undefined }),
  useSectorTaxonomy: () => ({ VCB: { l2: "8300" }, HPG: { l2: "1700" } }),
  useSectorTracking: () => ({ data: fixture.tracking, error: undefined }),
}));
vi.mock("../../../../hooks/useSectorTimingSignals", () => ({
  useSectorTimingSignals: () => ({ bySector: new Map(T.signals.map((s) => [s.sectorKey, s])), data: fixture.timing, status: "ready", error: null, isValidating: false, isStale: false, refresh: async () => {} }),
}));
const { default: SectorRotationPanel } = await import("./SectorRotationPanel");

afterEach(() => { cleanup(); F.sectorZones = false; T.signals = signals; zonesCalls.length = 0; });

describe("Xoay vòng ngành ICB (L4–L5)", () => {
  it("bản đồ 4D chỉ vẽ snapshot đủ correlation và chọn ngành được bằng click", () => {
    const sector = rrg.sectors.find((s) => s.level === 2)!;
    const enriched = { ...sector, rrg4d: {
      version: "sector-rrg-4d/v1", asOf: rrg.dataAsOf, flowShareZ: 0.8, marketCorrelation60: 0.35,
      correlationObservations: 60, correlationStatus: "ready" as const, method: "fixture",
    } };
    const selected: string[] = [];
    render(<RRG4DProjection sectors={[enriched]} onSelectSector={(code) => selected.push(code)} />);
    expect(screen.getByTestId(`rrg4d-sector-${sector.code}`)).toBeTruthy();
    expect(screen.getByTestId("rrg4d-projection").textContent).toContain("ít tương quan tuyến tính");
    expect(screen.getByTestId("rrg4d-data-table")).toBeTruthy();
    expect(screen.getByTestId("rrg4d-quadrant-summary").textContent).toContain("Dẫn dắt");
    expect(screen.getByTestId("rrg4d-quadrant-summary").textContent).toContain("Cải thiện");
    expect(screen.getByTestId("rrg4d-quadrant-summary").textContent).toContain("Suy yếu");
    expect(screen.getByTestId("rrg4d-quadrant-summary").textContent).toContain("Tụt hậu");
    const quadrantCard = screen.getByTestId(`rrg4d-quadrant-${sector.quadrant.toLowerCase()}`);
    fireEvent.click(quadrantCard);
    expect(screen.getByTestId("rrg4d-data-table").querySelectorAll("tbody tr")).toHaveLength(1);
    fireEvent.click(quadrantCard);
    fireEvent.click(screen.getByTestId(`rrg4d-sector-${sector.code}`));
    expect(selected).toEqual([sector.code]);
  });

  it("quỹ đạo 4D phát lại đúng tuần dữ liệu, đồng bộ chi tiết và bảng theo thanh thời gian", () => {
    const source = rrg.sectors.find((s) => s.level === 2)!;
    const sector = { ...source, rrg4d: {
      version: "sector-rrg-4d/v1", asOf: "2026-10-23", flowShareZ: 0.8, marketCorrelation60: 0.35,
      correlationObservations: 60, correlationStatus: "ready" as const, method: "fixture",
    }, rrg4dTrail: {
      version: "sector-rrg-4d-trail/v1", cadence: "weekly_closed" as const, historyWeeks: 2,
      compositionBasis: "current_universe_reconstructed" as const,
      points: [
        { week: "2026-10-16", date: "2026-10-16", ratio: 99.4, momentum: 100.2, quadrant: "IMPROVING" as const, flowShareZ: -0.4, flowShareObservations: 50, flowShareStatus: "ready" as const, marketCorrelation60: -0.2, correlationObservations: 60, correlationStatus: "ready" as const, quality: "complete" as const },
        { week: "2026-10-23", date: "2026-10-23", ratio: 100.6, momentum: 101.1, quadrant: "LEADING" as const, flowShareZ: 0.8, flowShareObservations: 51, flowShareStatus: "ready" as const, marketCorrelation60: 0.35, correlationObservations: 60, correlationStatus: "ready" as const, quality: "complete" as const },
      ],
    } };
    render(<RRG4DProjection sectors={[sector]} />);
    expect(screen.getByTestId("rrg4d-frame-date").textContent).toBe("2026-10-23");
    expect(screen.getByTestId("rrg4d-playback").textContent).toContain("2/2 tuần đã đóng");
    expect(screen.getByTestId("rrg4d-row-" + sector.code).textContent).toContain("Dẫn dắt");
    fireEvent.click(screen.getByTestId("rrg4d-playback").querySelector('button[aria-label="Lùi một tuần"]')!);
    expect(screen.getByTestId("rrg4d-frame-date").textContent).toBe("2026-10-16");
    expect(screen.getByTestId(`rrg4d-sector-${sector.code}`).getAttribute("aria-label")).toContain("tuần 2026-10-16");
  });

  it("không tạo điểm 4D giả khi thiếu snapshot hoặc sample correlation", () => {
    const sector = rrg.sectors.find((s) => s.level === 2)!;
    render(<RRG4DProjection sectors={[sector]} />);
    expect(screen.getByTestId("rrg4d-insufficient").textContent).toContain("không tạo dữ liệu thay thế");
    expect(screen.queryByTestId("rrg4d-projection")).toBeNull();
  });

  it("L5: bản đồ dòng tiền (dịch chuyển 4 tuần, thay đổi thị phần, tích lũy/phân phối âm thầm), cột Trạng thái & Dòng tiền, bằng chứng L3", () => {
    render(<SectorRotationPanel />);
    const l2 = rrg.sectors.filter((s) => s.level === 2);
    expect(screen.getByTestId("sector-flow-map")).toBeTruthy();
    expect(screen.getByTestId("sector-transfers").querySelectorAll("li").length).toBe(Math.min(6, rrg.rotation!["2"].transfers.length));
    expect(screen.getAllByTestId("sector-state")).toHaveLength(l2.filter((s) => s.state).length);
    expect(screen.getAllByTestId("sector-flow-cell")).toHaveLength(l2.length);
    expect(screen.getByTestId("sector-evidence").textContent).toContain("KHÔNG ĐẠT");
  });

  it("L5: bảng phụ có dòng tiền & sức khỏe ngành, cổ phiếu dẫn dắt (★), sổ theo dõi; nút lọc Top 20 gọi đúng mã ngành", () => {
    const filtered: string[] = [];
    render(<SectorRotationPanel onFilterSector={(c) => filtered.push(c)} />);
    fireEvent.click(screen.getAllByTestId("sector-row").find((r) => r.textContent?.includes("Ngân hàng"))!);
    expect(screen.getByTestId("sector-flow-card").textContent).toContain("CMF-20");
    expect(screen.getByTestId("sector-share-spark")).toBeTruthy();
    const bank = rrg.sectors.find((s) => s.code === "8300")!;
    expect(screen.getAllByTestId("sector-leader-row")).toHaveLength(bank.flow!.leaders.length);
    expect(screen.getByTestId("sector-tracking").textContent).toBeTruthy();
    fireEvent.click(screen.getByTestId("sector-filter-top20"));
    expect(filtered).toEqual(["8300"]);
  });

  it("không còn đồng hồ 2D; RRG 4D luôn mở; bảng đủ ngành cấp 2; mỗi dòng có 4 cột thời điểm và quyết định; EXPERIMENTAL", () => {
    render(<SectorRotationPanel />);
    const l2 = rrg.sectors.filter((s) => s.level === 2);
    expect(screen.getAllByTestId("sector-row")).toHaveLength(l2.length);
    expect(screen.queryByTestId("rrg-clock-detail")).toBeNull();
    expect(screen.queryByTestId("rrg4d-toggle")).toBeNull();
    expect(screen.getByTestId("rrg4d-panel")).toBeTruthy();
    expect(screen.getAllByTestId("sector-window-cell")).toHaveLength(l2.length);
    expect(screen.getAllByTestId("sector-prob-cell")).toHaveLength(l2.length);
    expect(screen.getAllByTestId("sector-decision")).toHaveLength(l2.length);
    expect(screen.getByTestId("sector-rotation-panel").textContent).toContain("EXPERIMENTAL");
    fireEvent.click(screen.getByTestId("sector-level-3"));
    expect(screen.getAllByTestId("sector-row")).toHaveLength(rrg.sectors.filter((s) => s.level === 3).length);
  });

  const openBank = () => fireEvent.click(screen.getAllByTestId("sector-row").find((r) => r.textContent?.includes("Ngân hàng"))!);

  it("bấm ngành -> bảng phụ có thanh quyết định của chính tín hiệu trong bảng, rổ chỉ số và sổ theo dõi, không cần route sector-cycle; bấm lại -> đóng", () => {
    render(<SectorRotationPanel />);
    openBank();
    const deep = screen.getByTestId("sector-deep-panel");
    expect(screen.getByTestId("decision-bar").getAttribute("data-level")).toBe(signals.find((s) => s.sectorKey === "8300")!.decision.level);
    expect(screen.getByTestId("sector-constituents").textContent).toContain("VCB");
    expect(screen.getByTestId("sector-tracking").textContent).toBeTruthy();
    expect(deep.textContent).toContain("KHÔNG ĐẠT");
    expect(deep.textContent).not.toContain("Không tải được chi tiết ngành");
    openBank();
    expect(screen.queryByTestId("sector-deep-panel")).toBeNull();
  });

  it("T-262: ngành chưa có xác suất thống kê -> không in %, không nói Confluence đi ngược xác suất", () => {
    render(<SectorRotationPanel />);
    openBank();
    expect(screen.queryByTestId("decision-probability")).toBeNull();
    expect(screen.getByTestId("decision-bar").textContent).not.toContain("%");
    const deep = screen.getByTestId("sector-deep-panel").textContent!;
    expect(deep).not.toContain("đang đi ngược xác suất thống kê");
    expect(deep).toContain("Chưa có xác suất thống kê cho ngành này");
  });

  it("T-262: luật L3 không đạt -> engine trả Thuận lợi thì bảng và chi tiết chỉ hiện Quan sát", () => {
    T.signals = signals.map((s) => s.sectorKey !== "8300" ? s : { ...s, action: "IN_WINDOW", reactionProbability: { mean: 0.66, ci: [0.5, 0.8] }, decision: { ...s.decision, level: "FAVORABLE", headline: "Thuận lợi để vào", combinedProbability: 0.66 } });
    render(<SectorRotationPanel />);
    const row = screen.getAllByTestId("sector-row").find((r) => r.textContent?.includes("Ngân hàng"))!;
    expect(row.querySelector('[data-testid="sector-decision"]')!.textContent).toBe("Quan sát");
    openBank();
    expect(screen.getByTestId("decision-bar").getAttribute("data-level")).toBe("WATCH");
    expect(screen.getByTestId("decision-probability").textContent).toContain("66%");
  });

  it("T-262: bấm một dòng thì cuộn tới bảng chi tiết", () => {
    const spy = vi.fn(); const old = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = spy;
    render(<SectorRotationPanel />);
    openBank();
    expect(spy.mock.contexts.map((el) => (el as Element).getAttribute("data-testid"))).toContain("sector-deep-panel");
    Element.prototype.scrollIntoView = old;
  });

  it("T-262: đường giá tô vùng chỉ gắn khi sectorZones bật", () => {
    const { rerender } = render(<SectorRotationPanel />);
    openBank();
    expect(screen.queryByTestId("sector-zones")).toBeNull(); expect(zonesCalls).toEqual([]);
    F.sectorZones = true;
    rerender(<SectorRotationPanel />);
    openBank(); openBank();
    expect(screen.getByTestId("sector-zones").textContent).toBe("8300");
  });

  const with4d = (s: GatewaySectorRrg, weeks: [string, number, number, Quadrant][]) => ({ ...s, rrg4d: { version: "sector-rrg-4d/v1", asOf: "2026-10-23", flowShareZ: 0.5, marketCorrelation60: 0.3, correlationObservations: 60, correlationStatus: "ready" as const, method: "fixture" }, rrg4dTrail: { version: "sector-rrg-4d-trail/v1", cadence: "weekly_closed" as const, historyWeeks: weeks.length, compositionBasis: "current_universe_reconstructed" as const, points: weeks.map(([week, ratio, momentum, quadrant]) => ({ week, date: week, ratio, momentum, quadrant, flowShareZ: 0.5, flowShareObservations: 50, flowShareStatus: "ready" as const, marketCorrelation60: 0.3, correlationObservations: 60, correlationStatus: "ready" as const, quality: "complete" as const })) } });

  it("mặc định nhìn phẳng, chuyển được 3D và tô màu; vừa vào Cải thiện có dấu riêng; thiếu dữ liệu ghi rõ", () => {
    const l2 = rrg.sectors.filter((s) => s.level === 2);
    const fresh = with4d(l2[0], [["2026-10-16", 99, 99, "LAGGING"], ["2026-10-23", 99.5, 100.4, "IMPROVING"]]);
    render(<RRG4DProjection sectors={[fresh, l2[1]]} probabilities={new Map([[l2[0].code, 0.62]])} />);
    expect(screen.getByTestId("rrg4d-view-flat").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("rrg4d-canvas").getAttribute("data-view")).toBe("flat");
    expect(screen.getByTestId("rrg4d-fresh").textContent).toContain(l2[0].name);
    expect(screen.getByTestId("rrg4d-missing").textContent).toContain(l2[1].name);
    expect(screen.getByTestId("rrg4d-detail").textContent).toContain("Di chuột");
    fireEvent.click(screen.getByTestId("rrg4d-view-3d"));
    expect(screen.getByTestId("rrg4d-canvas").getAttribute("data-view")).toBe("3d");
    fireEvent.click(screen.getByTestId("rrg4d-view-flat"));
    fireEvent.click(screen.getByTestId("rrg4d-color-correlation"));
    expect(screen.getByTestId("rrg4d-color-correlation").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("rrg4d-color-quadrant"));
    window.localStorage.clear();
  });

  it("P(outperform) chỉ hiện dạng số ở ô chi tiết, kèm nhãn thử nghiệm; ngành đang mở được tô đậm", () => {
    const s = with4d(rrg.sectors.filter((x) => x.level === 2)[0], [["2026-10-16", 100.2, 100.4, "LEADING"], ["2026-10-23", 100.4, 100.5, "LEADING"]]);
    render(<RRG4DProjection sectors={[s]} openSector={s.code} probabilities={new Map([[s.code, 0.62]])} />);
    expect(screen.getByTestId("rrg4d-prob").textContent).toContain("62%");
    expect(screen.getByTestId("rrg4d-prob").textContent).toContain("thử nghiệm");
    expect(screen.getByTestId(`rrg4d-sector-${s.code}`).getAttribute("aria-pressed")).toBeNull();
    expect(screen.getByTestId(`rrg4d-row-${s.code}`).getAttribute("style")).toContain("background");
  });

  it("bấm hàng trong bảng cũng mở bảng phụ", () => {
    render(<SectorRotationPanel />);
    fireEvent.click(screen.getAllByTestId("sector-row").find((r) => r.textContent?.includes("Ngân hàng"))!);
    expect(screen.getByTestId("sector-deep-panel")).toBeTruthy();
  });
});
