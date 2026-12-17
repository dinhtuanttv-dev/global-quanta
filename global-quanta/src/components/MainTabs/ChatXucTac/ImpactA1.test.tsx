// A1 (docs/vi-mo-tac-dong/01 L1, L2, L5, L6): mỗi test lỗi trên mã cũ (main 38c9db3e), đạt trên bản sửa.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "../../../test/rtl-lite";

const st = vi.hoisted(() => ({ strategy: { data: undefined as unknown, error: undefined as Error | undefined }, snapshot: null as unknown }));
vi.mock("../../../hooks/useWorldStrategy", () => ({ useWorldStrategy: () => st.strategy }));
vi.mock("../../../hooks/useWorldSectorScores", () => ({ useWorldSectorScores: () => ({ data: { rows: [] } }) }));
vi.mock("../../../hooks/useCommoditySnapshot", () => ({ useCommoditySnapshot: () => ({ data: { items: [] } }) }));
vi.mock("../../../hooks/useCatalystData", () => ({ useCatalystData: () => ({ snapshot: st.snapshot }) }));
vi.mock("../KetNoiTheGioi/worldSectors/WorldSectorDrawer", () => ({ default: () => null }));

import ImpactBoard from "./ImpactBoard";
import CatalystHeatmap from "./CatalystHeatmap";
import UnmappedSectorsPanel from "./UnmappedSectorsPanel";

afterEach(() => { cleanup(); st.strategy = { data: undefined, error: undefined }; st.snapshot = null; });

describe("A1 — sửa lỗi hiển thị tab Tác động", () => {
  it("L2: ô nhiệt hiện điểm có dấu, không nhân 100 và không gắn %", () => {
    render(<CatalystHeatmap cells={[{ sector: "Ngan hang", group: "Trực tiếp", avgImpact: -7.92, cardCount: 3 }, { sector: "Ngan hang", group: "Lan tỏa", avgImpact: 2.5, cardCount: 1 }]} />);
    const txt = document.body.textContent ?? "";
    expect(txt).toContain("-7,9");
    expect(txt).toContain("+2,5");
    expect(txt).not.toContain("792");
    expect(txt).not.toMatch(/-?\d+[.,]\d%/);
  });

  it("L1: khối Ngành chưa ánh xạ đọc số đếm từ snapshot.ingestResult", () => {
    render(<UnmappedSectorsPanel ingest={{ convertedCount: 134, skippedCount: 586, unmappedSectorCount: 3 }} />);
    const el = screen.getByTestId("catalyst-unmapped");
    expect(el.textContent).toContain("3 nhãn ngành");
    expect(el.textContent).toContain("134");
    expect(el.textContent).toContain("586");
  });

  it("L1: không có nhãn chưa ánh xạ thì không hiện khối", () => {
    render(<UnmappedSectorsPanel ingest={{ convertedCount: 134, skippedCount: 586, unmappedSectorCount: 0 }} />);
    expect(screen.queryByTestId("catalyst-unmapped")).toBeNull();
  });

  it("L6: chiến lược ngành lỗi vẫn giữ ô tra mã, lỗi chỉ hiện trong bảng ngành", () => {
    st.strategy = { data: undefined, error: new Error("503") };
    render(<ImpactBoard onAsk={() => {}} />);
    expect(screen.getByTestId("impact-stock-lookup")).toBeTruthy();
    expect(screen.getByTestId("impact-strategy-error").textContent).toContain("503");
  });

  it("L5: cảnh báo xúc tác cũ theo isStale của Gateway (13 giờ), kể cả khi chưa quá 2 ngày", () => {
    const scannedAt = new Date(Date.now() - 20 * 3600e3).toISOString();
    st.snapshot = { scannedAt, isStale: true, ageMinutes: 1200, sectors: [], tickerImpacts: {} };
    render(<ImpactBoard onAsk={() => {}} />);
    expect(screen.getByTestId("impact-catalyst-stale")).toBeTruthy();
  });

  it("L5: Gateway báo chưa cũ thì không cảnh báo", () => {
    st.snapshot = { scannedAt: new Date().toISOString(), isStale: false, ageMinutes: 5, sectors: [], tickerImpacts: {} };
    render(<ImpactBoard onAsk={() => {}} />);
    expect(screen.queryByTestId("impact-catalyst-stale")).toBeNull();
  });
});
