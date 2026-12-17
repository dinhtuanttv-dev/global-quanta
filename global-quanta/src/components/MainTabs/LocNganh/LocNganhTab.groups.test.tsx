// NG-v1: tab con "Nhóm cổ phiếu" chỉ hiện khi Gateway báo stockGroups === true; tắt -> hai tab như main.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";

const F = { stockGroups: false, sectorRadar: false };
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ cong0: true, cycle3d: false, journal: false, ihs: false, genieChatV2: false, genieVoice: false, stockGroups: F.stockGroups, sectorRadar: F.sectorRadar }) }));
vi.mock("../../../hooks/useSectorRotation", () => ({ useSectorRrg: () => ({ data: undefined }), useSectorLadder: () => ({ data: undefined }) }));
vi.mock("../../../hooks/useSectorTimingSignals", () => ({ useSectorTimingSignals: () => ({ bySector: new Map() }) }));
vi.mock("../../../hooks/useCycleSummary", () => ({ useCycleSummary: () => ({ data: undefined, isLoading: false }) }));
vi.mock("../../../hooks/useAlphaTop20", () => ({ useAlphaTop20: () => ({ data: undefined, error: undefined, isValidating: false, refresh: vi.fn() }) }));
vi.mock("../../../services/marketDataClient", () => ({ isMarketGatewayEnabled: () => false, marketUrl: (p: string) => p }));
vi.mock("./CfTab", () => ({ CycleFingerprintTab: () => <div>CF</div> }));
vi.mock("./groups/StockGroupsPanel", () => ({ default: () => <div data-testid="stock-groups-mock">NHOM</div> }));
vi.mock("./radar/SectorRadarPanel", () => ({ default: () => <div data-testid="sector-radar-mock">RADAR</div> }));
import LocNganhTab from "./LocNganhTab";

describe("LocNganhTab — công tắc Nhóm cổ phiếu", () => {
  afterEach(cleanup);
  it("tắt: chỉ hai tab con, không có Nhóm cổ phiếu / Radar dẫn dắt", () => {
    F.stockGroups = false; F.sectorRadar = false;
    render(<LocNganhTab />);
    expect(screen.queryByTestId("nganh-view-groups")).toBeNull();
    expect(screen.queryByTestId("nganh-view-radar")).toBeNull();
    expect(screen.getByTestId("nganh-subtabs").querySelectorAll("[data-testid^='nganh-view-']").length).toBe(2);
    expect(screen.getByTestId("nganh-view-rrg")).toBeTruthy();
  });
  it("bật: có tab Nhóm cổ phiếu, bấm vào hiện bảng", () => {
    F.stockGroups = true;
    render(<LocNganhTab />);
    fireEvent.click(screen.getByTestId("nganh-view-groups"));
    expect(screen.getByTestId("stock-groups-mock")).toBeTruthy();
  });
  it("Radar bật riêng (FEATURE_SECTOR_RADAR): có tab Radar dẫn dắt, không kéo theo Nhóm cổ phiếu", () => {
    F.stockGroups = false; F.sectorRadar = true;
    render(<LocNganhTab />);
    expect(screen.queryByTestId("nganh-view-groups")).toBeNull();
    fireEvent.click(screen.getByTestId("nganh-view-radar"));
    expect(screen.getByTestId("sector-radar-mock")).toBeTruthy();
  });
});
