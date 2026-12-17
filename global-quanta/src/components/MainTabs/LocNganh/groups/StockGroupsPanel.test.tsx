import { afterEach, describe, expect, it, vi, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import { groupRow, groupsDoc } from "../../../../lib/stockGroups/fixture";

const S: { doc: ReturnType<typeof groupsDoc> | undefined; error?: Error } = { doc: undefined };
vi.mock("../../../../hooks/useStockGroups", () => ({ useStockGroups: () => ({ data: S.doc, error: S.error, isLoading: !S.doc && !S.error, isValidating: false, refresh: vi.fn() }) }));
import StockGroupsPanel from "./StockGroupsPanel";

const rows = [
  groupRow({ id: "LIQ_50", label: "GTGD ≥ 50 tỷ", rs: { 5: 0.01, 20: 0.04, 65: 0.02, 130: 0.05 } }),
  groupRow({ id: "LIQ_10", label: "GTGD 10–50 tỷ", rs: { 5: -0.01, 20: -0.02, 65: 0.01, 130: 0 }, family: "liquidity",
    concentration: { nEff: 3, top3Share: 0.7, top3: ["VIC", "VHM", "VRE"], rs20Ex3: -0.06, leadershipGap: 0.04 } }),
  groupRow({ id: "CAP_NHO", label: "Vốn hoá nhỏ", family: "cap" }),
  groupRow({ id: "LIQ_0", label: "GTGD < 1 tỷ", thin: true, n: 3 }),
];

describe("StockGroupsPanel", () => {
  beforeEach(() => { S.doc = groupsDoc(rows); S.error = undefined; });
  afterEach(cleanup);
  it("hiện nhãn mô tả, bảng sắp theo RS20, mặc định phạm vi giao dịch được (không có nhóm chỉ ở Toàn thị trường)", () => {
    render(<StockGroupsPanel onSelectTicker={() => {}} />);
    expect(screen.getByTestId("sg-evidence").textContent).toContain("Mô tả, chưa kiểm định");
    const body = screen.getByTestId("sg-table").querySelectorAll("tbody tr");
    expect(body[0].getAttribute("data-testid")).toBe("sg-row-LIQ_50");
    expect(screen.queryByTestId("sg-row-LIQ_0")).toBeNull();
    fireEvent.click(screen.getByTestId("sg-scope-all"));
    expect(screen.getByTestId("sg-row-LIQ_0").textContent).toContain("ít mã");
  });
  it("bấm dòng mở chi tiết ủng hộ / phản biện; bấm mã gọi onSelectTicker", () => {
    const pick = vi.fn();
    render(<StockGroupsPanel onSelectTicker={pick} />);
    fireEvent.click(screen.getByTestId("sg-row-LIQ_10"));
    const d = screen.getByTestId("sg-detail-LIQ_10");
    expect(d.textContent).toContain("Sức mạnh do vài mã kéo");
    expect(d.textContent).toContain("VIC, VHM, VRE");
    const btn = Array.from(d.querySelectorAll("button")).find((b) => b.textContent === "DDD");
    expect(btn).toBeTruthy();
    fireEvent.click(btn!);
    expect(pick).toHaveBeenCalledWith("DDD");
  });
  it("lọc theo họ nhóm; sổ NG-r1 hiện trạng thái ĐANG THEO DÕI và nhóm chọn hôm nay", () => {
    render(<StockGroupsPanel onSelectTicker={() => {}} />);
    fireEvent.click(screen.getByTestId("sg-family-cap"));
    expect(screen.getByTestId("sg-table").querySelectorAll("tbody tr.sg-row")).toHaveLength(1);
    const h1 = screen.getByTestId("sg-hyp-H1");
    expect(h1.textContent).toContain("ĐANG THEO DÕI");
    expect(h1.textContent).toContain("GTGD ≥ 50 tỷ");
    const read = screen.getByTestId("sg-read").textContent ?? "";
    expect(read).toContain("Nhóm Gốc HNX chưa có mã");
    // Nhóm yếu nhất (LIQ_10, RS20 âm) nêu điểm sáng, không lặp lại câu "Yếu hơn VN-Index".
    expect(read).toContain("điểm sáng:");
    expect(read).not.toContain("phản biện: Yếu hơn VN-Index");
  });
  it("lỗi tải -> thông báo, không vỡ", () => {
    S.doc = undefined; S.error = new Error("Nhóm cổ phiếu chưa bật trên Gateway (FEATURE_STOCK_GROUPS).");
    render(<StockGroupsPanel onSelectTicker={() => {}} />);
    expect(screen.getByTestId("sg-state").textContent).toContain("FEATURE_STOCK_GROUPS");
  });
});
