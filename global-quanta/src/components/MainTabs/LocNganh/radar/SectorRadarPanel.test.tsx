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

// ---------------------------------------------------------------- v2: vốn hoá + định hình + giao diện
import { capText, shapeLine, stageTone } from "../../../../lib/sectorRadar/read";

const capRows = [
  radarRow({ ticker: "VCB", rank: 3, tier: "Lớn", cap: 480_000, capRank: 1, qTier: 30, tierRank: 2, tierN: 2, stage: 4, stageLabel: "GĐ4 Giảm", spark: [100, 98, 96], d5: -1, d20: -12, pillar: true, roles: ["Trụ"], impact: { weight: 0.09, rank: 1, i1: 0.5, i5: -1.2, i20: -3 } }),
  radarRow({ ticker: "KLB", rank: 1, tier: "Vừa", cap: 16_478, capRank: 2, qTier: 99, tierRank: 1, tierN: 1, rsz20: 6.62, stage: 2, stageLabel: "GĐ2 Tăng", rsNewHigh: true, rsLeadsPrice: true, dHi: -0.05, spark: [100, 120, 180], d5: 0, d20: null, base: { name: "VCP", status: "BREAKOUT", statusVi: "Phá nền", pivot: 21000, weeks: 12, depth: 0.18 } }),
  radarRow({ ticker: "NAF", rank: 2, tier: "Nhỏ", cap: 3316, capRank: 3, qTier: 90, tierRank: 1, tierN: 2, sector: "3500", sectorName: "Thực phẩm", stage: 2, stageLabel: "GĐ2 Tăng", spark: [100, 104], d5: 2, d20: 19 }),
  radarRow({ ticker: "BFC", rank: 4, tier: "Nhỏ", cap: 4059, capRank: 4, qTier: 80, tierRank: 2, tierN: 2, sector: "1300", sectorName: "Hoá chất", stage: 1, stageLabel: "GĐ1 Tích luỹ" }),
];
const capSectors = [
  radarSector({ code: "8300", rs20: 0.04, rs20cw: -0.006, read: "Mã nhỏ dẫn, trụ đè", pullUp: [["KLB", 0.0054]], pullDown: [["VCB", -0.0093]], dS5: -9.2 }),
  radarSector({ code: "3500", name: "Thực phẩm", rs20: 0.03, rs20cw: 0.004, read: "Rộng", pullUp: [["NAF", 0.002]], pullDown: [] }),
  radarSector({ code: "1300", name: "Hoá chất", n: 4, thin: true, read: null }),
];
const capDoc = () => { const d = radarDoc(capRows, capSectors); d.context.leadersByTier = { "Lớn": 0, "Vừa": 1, "Nhỏ": 2 }; d.context.rsLeadsPrice = 1; d.context.breakouts = 1; return d; };

describe("SectorRadarPanel v2 — vốn hoá, định hình, giao diện", () => {
  beforeEach(() => { S.doc = capDoc(); S.error = undefined; });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  it("KPI: dẫn dắt theo nhóm vốn hoá, RS dẫn trước giá, phá nền", () => {
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    const k = screen.getByTestId("ra-context").textContent ?? "";
    expect(k).toContain("0 · 1 · 2"); expect(k).toContain("RS dẫn trước giá"); expect(k).toContain("Phá nền SEPA");
  });
  it("bản đồ: mỗi mã có vốn hoá một chấm; bấm chấm mở thẻ mã kể cả khi đang lọc ẩn mã đó", () => {
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    expect(screen.getByTestId("ra-map").querySelectorAll("[data-testid^='ra-dot-']").length).toBe(4);
    expect(screen.getByTestId("ra-dot-KLB").querySelector(".ra-halo")).toBeTruthy(); // RS dẫn trước giá
    expect(screen.getByTestId("ra-dot-KLB").querySelector(".ra-ring")).toBeTruthy(); // phá nền
    expect(screen.getByTestId("ra-dot-VCB").getAttribute("class")).toContain("ra-tone-down");
    fireEvent.click(screen.getByTestId("ra-tier-Nhỏ"));
    expect(screen.queryByTestId("ra-row-KLB")).toBeNull();
    expect(screen.getByTestId("ra-dot-KLB").getAttribute("class")).toContain("is-dim"); // vẫn trên bản đồ, làm mờ
    expect(screen.getByTestId("ra-dot-NAF").getAttribute("class")).not.toContain("is-dim");
    fireEvent.click(screen.getByTestId("ra-dot-KLB"));
    expect(screen.getByTestId("ra-shape-KLB").textContent).toContain("RS dẫn trước giá");
  });
  it("Ai kéo ngành: nhãn đọc, RS đều vs vốn hoá, chip kéo / đè mở thẻ mã; ngành mỏng không hiện", () => {
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    const bank = screen.getByTestId("ra-flow-8300").textContent ?? "";
    expect(bank).toContain("Mã nhỏ dẫn, trụ đè"); expect(bank).toContain("+4,0 %"); expect(bank).toContain("-0,6 %");
    expect(bank).toContain("▼9");
    expect(screen.queryByTestId("ra-flow-1300")).toBeNull();
    fireEvent.click(screen.getByText("▼ VCB"));
    expect(screen.getByTestId("ra-detail-VCB").textContent).toContain("Giai đoạn SEPA 4");
  });
  it("lọc theo nhóm vốn hoá; cột vốn hoá, hạng trong cỡ, Δ hạng", () => {
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    fireEvent.click(screen.getByTestId("ra-tier-Lớn"));
    expect(screen.getByTestId("ra-rows").querySelectorAll("tbody tr").length).toBe(1);
    const t = screen.getByTestId("ra-row-VCB").textContent ?? "";
    expect(t).toContain("480 nghìn tỷ"); expect(t).toContain("2/2"); expect(t).toContain("▼12");
    fireEvent.click(screen.getByTestId("ra-tier-all"));
    expect(screen.getByTestId("ra-row-KLB").textContent).toContain("mới"); // chưa có hạng 20 phiên trước
  });
  it("điện thoại (≤ 720px): danh sách thẻ thay bảng, bấm thẻ mở chi tiết", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("720"), addEventListener: () => {}, removeEventListener: () => {} }));
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    expect(screen.queryByTestId("ra-rows")).toBeNull();
    fireEvent.click(screen.getByTestId("ra-card-NAF"));
    expect(screen.getByTestId("ra-detail-NAF")).toBeTruthy();
  });
  it("không có vốn hoá: ẩn bản đồ, báo rõ", () => {
    S.doc = radarDoc(rows, sectors);
    render(<SectorRadarPanel onSelectTicker={() => {}} />);
    expect(screen.queryByTestId("ra-map")).toBeNull();
    expect(screen.getByText(/Chưa có vốn hoá VNDirect/)).toBeTruthy();
  });
});

describe("read.ts v2", () => {
  it("capText, stageTone, shapeLine", () => {
    expect([capText(480_000), capText(16_478), capText(820), capText(null)]).toEqual(["480 nghìn tỷ", "16,5 nghìn tỷ", "820 tỷ", "—"]);
    expect([stageTone(2), stageTone(4), stageTone(3), stageTone(1), stageTone(null)]).toEqual(["up", "down", "warn", "flat", "flat"]);
    const l = shapeLine(capRows[1]);
    expect(l[0]).toBe("Giai đoạn SEPA: GĐ2 Tăng.");
    expect(l[1]).toContain("VCP: Phá nền, pivot 21.000, nền 12 tuần, sâu 18 %");
    expect(l[2]).toContain("dưới đỉnh 5 %");
    expect(shapeLine(capRows[0]).some((x) => x.includes("Xuống 12 bậc"))).toBe(true);
  });
});
