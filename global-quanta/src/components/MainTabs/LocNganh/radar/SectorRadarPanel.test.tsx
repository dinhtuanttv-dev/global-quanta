import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import { radarDoc, radarRow, radarSector } from "../../../../lib/sectorRadar/fixture";
import { filterRows, parts, reasons } from "../../../../lib/sectorRadar/read";

const S: { doc: ReturnType<typeof radarDoc> | undefined; error?: Error } = { doc: undefined };
vi.mock("../../../../hooks/useSectorRadar", () => ({ useSectorRadar: () => ({ data: S.doc, error: S.error, isLoading: !S.doc && !S.error, isValidating: false, refresh: vi.fn() }) }));
import SectorRadarPanel from "./SectorRadarPanel";

const rows = [
  radarRow({ ticker: "VCB", rank: 1, pillar: true, roles: ["Trụ dẫn dắt"], impact: { weight: 0.09, rank: 1, i1: 0.5, i5: 1.2, i20: 3.1 }, inBook: true }),
  radarRow({ ticker: "MBB", rank: 2, inBook: true, warns: [{ k: "foreign", text: "Khối ngoại bán ròng 20 phiên (-1,2% GTGD)" }], R: 30 }),
  radarRow({ ticker: "HPG", rank: 3, sector: "1700", sectorName: "Tài nguyên", leader: false, roles: [], qIn: 40 }),
];
const sectors = [radarSector({ code: "8300" }), radarSector({ code: "1700", name: "Tài nguyên", S: 40 }), radarSector({ code: "9500", name: "Công nghệ", n: 4, thin: true, S: 50, M: null, B: null, D: null })];

describe("SectorRadarPanel", () => {
  beforeEach(() => { S.doc = radarDoc(rows, sectors); S.error = undefined; });
  afterEach(cleanup);
  it("nhãn mô tả, bối cảnh, ngành mỏng có cờ, sổ đang ghi", () => {
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    expect(screen.getByTestId("ra-evidence").textContent).toContain("Mô tả, chưa kiểm định");
    expect(screen.getByTestId("ra-context").textContent).toContain("TÍCH LUỸ");
    expect(screen.getByTestId("ra-sector-9500").textContent).toContain("mỏng");
    expect(screen.getByTestId("ra-ledger").textContent).toContain("Đang ghi, chưa kiểm định");
    expect(screen.getByTestId("ra-oos").textContent).toBe("KHÔNG ĐẠT"); // kết quả OOS A-r1 17/12/2026
    expect(screen.getByTestId("ra-excluded").textContent).toContain("ZZZ (đủ 3 mã ngành)");
  });
  it("lọc theo ngành và theo vai trò; bỏ lọc", () => {
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    fireEvent.click(screen.getByTestId("ra-sector-1700"));
    expect(screen.getByTestId("ra-rows").querySelectorAll("tbody tr").length).toBe(1);
    expect(screen.getByTestId("ra-row-HPG")).toBeTruthy();
    fireEvent.click(screen.getByTestId("ra-clear-sector"));
    fireEvent.click(screen.getByTestId("ra-filter-pillar"));
    expect(screen.getByTestId("ra-rows").querySelectorAll("tbody tr").length).toBe(1);
    expect(screen.getByTestId("ra-row-VCB").textContent).toContain("Trụ dẫn dắt");
    fireEvent.click(screen.getByTestId("ra-filter-leaderNonPillar"));
    expect(screen.queryByTestId("ra-row-VCB")).toBeNull();
    expect(screen.getByTestId("ra-row-MBB")).toBeTruthy();
  });
  it("bấm dòng: thành phần điểm, bằng chứng ngược chiều, đóng góp VN-Index; bấm mã gọi onSelectTicker", () => {
    const pick = vi.fn();
    render(<SectorRadarPanel onSelectTicker={pick} />);
    fireEvent.click(screen.getByTestId("ra-row-MBB"));
    const w = screen.getByTestId("ra-warns-MBB").textContent ?? "";
    expect(w).toContain("Khối ngoại bán ròng");
    expect(w).toContain("Chống chịu chỉ 30");
    fireEvent.click(screen.getByTestId("ra-row-MBB"));
    fireEvent.click(screen.getByTestId("ra-row-VCB"));
    const d = screen.getByTestId("ra-detail-VCB").textContent ?? "";
    expect(d).toContain("hạng 1");
    expect(d).toContain("5p 1,20");
    fireEvent.click(screen.getByText("Mở VCB →"));
    expect(pick).toHaveBeenCalledWith("VCB");
  });
  it("lỗi tải hiện thông báo", () => {
    S.doc = undefined; S.error = new Error("Radar dẫn dắt ngành chưa bật");
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    expect(screen.getByTestId("ra-state").textContent).toContain("chưa bật");
  });
});

describe("read.ts", () => {
  it("parts: tổng điểm thành phần = A1 công bố (0,75 × TB 4 thành phần mã + 0,25 × S)", () => {
    const r = radarRow({ ticker: "X", L: 80, P: 60, C: 70, R: 62, S: 76 });
    const sum = parts(r).reduce((s, p) => s + p.points, 0);
    expect(sum).toBeCloseTo(0.75 * (80 + 60 + 70 + 62) / 4 + 0.25 * 76, 9);
    expect(parts(r).find((p) => p.key === "P")?.hint).toContain("12/20");
  });
  it("reasons: ủng hộ = thành phần cao nhất trên 50, ngược chiều = dưới 50", () => {
    const r = radarRow({ ticker: "X", L: 95, P: 50, C: 55, R: 20, S: 60 });
    const w = reasons(r);
    expect(w.pros[0].key).toBe("L");
    expect(w.cons.map((p) => p.key)).toEqual(["R"]);
  });
  it("filterRows: có cảnh báo / trong danh mục", () => {
    expect(filterRows(rows, "warn", null).map((r) => r.ticker)).toEqual(["MBB"]);
    expect(filterRows(rows, "book", null).map((r) => r.ticker)).toEqual(["VCB", "MBB"]);
    expect(filterRows(rows, "all", "8300").length).toBe(2);
  });
});
