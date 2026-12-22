// BUỒNG LÁI C1–C5 (20/11/2026): các khối trên Bảng quyết định — dữ liệu thật 18/11 (Command Deck) + lịch sử / nhật ký PZ thật.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import fixture from "../../../lib/elite10/__fixtures__/deck-2026-11-18.json";
import fx from "../../../lib/elite10/__fixtures__/cockpit-2026-11-19-20.json";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";

const d = fixture.decision as unknown as EliteDecision;
vi.mock("swr", () => ({ default: (key: unknown) => ({ data: key === "elite-hl-watch-log" ? { entries: fx.log } : Array.isArray(key) && key[0] === "elite-hl-history" ? fx.history : undefined }) }));
vi.mock("../../../services/marketDataClient", async (orig) => ({ ...(await orig<typeof import("../../../services/marketDataClient")>()), isMarketGatewayEnabled: () => true }));
vi.mock("../../../hooks/useSmartNews", () => ({ useSmartNews: () => ({ data: undefined, error: null, isLoading: false, enabled: true }) }));
vi.mock("../../../hooks/useRadarSignals", () => ({ useRadarSignals: () => ({ data: null, error: null, isLoading: false, enabled: true }) }));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ livePrices: {} }) }));
vi.mock("../../../hooks/elite10/useDeckData", () => ({ useDeckRisk: () => ({ data: fixture.risk }), useDeckPanel: () => ({ data: fixture.panel }), useEvidenceRegistry: () => ({ data: null }) }));
vi.mock("../../../hooks/useWorldStrategy", () => ({ useWorldStrategy: () => ({ data: { short: { rows: [] }, regime: fixture.world.regime } }) }));
vi.mock("../../../hooks/elite10/useHlLedger", () => ({ useHlLedger: () => ({ data: null }) }));
vi.mock("../../../hooks/elite10/useEliteTiming", () => ({ useEliteTiming: () => ({ data: { rows: [] }, sessions: [], meta: null, loading: false, error: null }) }));
vi.mock("../../../hooks/useGatewayBuyTimeline", () => ({ buyTimingFreshness: () => null }));
vi.mock("./CashGateCard", () => ({ default: () => null }));
vi.mock("./ToTickerCard", () => ({ default: () => null }));
vi.mock("../timing/TimingSimPanel", () => ({ default: () => null }));
vi.mock("../news/EliteNewsPanel", () => ({ default: () => null }));
vi.mock("../../../hooks/elite10/useProfileFa", () => ({ useProfileFaWarnings: () => ({ data: null }) }));
import EliteHlBoard from "./EliteHlBoard";

const text = (id: string) => (screen.getByTestId(id).textContent ?? "").replace(/\s+/g, " ");
beforeEach(() => { window.localStorage.clear(); window.localStorage.setItem("gq.hl.layers.v1", JSON.stringify({ compact: false })); }); // T-194: kiểm bố cục cũ
afterEach(() => cleanup());

describe("Buồng lái — Bảng quyết định Elite HL (dữ liệu thật 18/11)", () => {
  it("C1 thanh trạng thái: phiên, phiên bản, PZ chỉ hiển thị, THĂM DÒ, nguồn phụ kèm ngày, đếm theo trạng thái chính", () => {
    render(<EliteHlBoard d={d} onOpenTicker={() => {}} />);
    const s = text("cockpit-status");
    expect(s).toMatch(/PHIÊN 18\/11.*E4-HL v1.*PZ-v2 CHỈ HIỂN THỊ.*THĂM DÒ/);
    expect(text("cockpit-counts")).toMatch(/Đang giữ · Lõi \d+/);
    expect(screen.getByTestId("cockpit-status").getAttribute("data-hl-layer")).toBe("cockpit");
    for (const bad of [/mua ngay/i, /chắc thắng/i, /tối ưu/i]) expect(s).not.toMatch(bad);
  });
  it("C2 khối Đọc phễu đúng cách đã gỡ (27/11, chủ dự án); phễu nhất quán -> không có cảnh báo phễu; Phễu chọn lọc vẫn còn", () => {
    render(<EliteHlBoard d={d} onOpenTicker={() => {}} />);
    expect(screen.queryByTestId("cockpit-funnel")).toBeNull();
    expect(screen.queryByTestId("cockpit-funnel-checks")).toBeNull();
    expect(screen.getByTestId("elite-hl-board").textContent).not.toMatch(/Đọc phễu đúng cách/);
    expect(screen.getByTestId("hl-funnel")).toBeTruthy();
  });
  it("C3 bản đồ trạng thái: mỗi mã một ô; tổng ô = tổng đếm; bấm ô -> chi tiết + chuỗi chuyển trạng thái + mở Hồ sơ", () => {
    const open = vi.fn();
    render(<EliteHlBoard d={d} onOpenTicker={open} />);
    const cells = screen.getByTestId("cockpit-map").querySelectorAll("[data-testid^='cockpit-cell-']");
    const ids = [...cells].map((c) => c.getAttribute("data-testid"));
    expect(new Set(ids).size).toBe(ids.length);
    const counts = [...screen.getByTestId("cockpit-counts").querySelectorAll("b")].map((b) => Number(b.textContent));
    expect(cells.length).toBeGreaterThan(0);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(cells.length); // HL-C1: thanh trạng thái và sơ đồ cùng một mô hình
    for (const st of ["SOURCE", "PREP", "HELD", "OUT"]) expect(screen.getByTestId(`cockpit-stage-${st}`)).toBeTruthy();
    const held = d.portfolio.find((p) => (p as { hl?: unknown }).hl)!.ticker;
    fireEvent.click(screen.getByTestId(`cockpit-cell-${held}`));
    expect(text("cockpit-detail")).toMatch(new RegExp(`${held}.*Đang giữ`));
    expect(text("cockpit-detail-next")).toMatch(/Điều kiện bước kế:/);
    fireEvent.click([...screen.getByTestId("cockpit-detail").querySelectorAll("button")].find((b) => /Mở Hồ sơ/.test(b.textContent ?? ""))!);
    expect(open).toHaveBeenCalledWith(held);
  });
  it("C4 breadcrumb dưới mã ở bảng danh mục từ lịch sử thật (VPL vào danh mục 12/11)", () => {
    render(<EliteHlBoard d={d} onOpenTicker={() => {}} />);
    expect(text("cockpit-crumb-VPL")).toMatch(/Vào danh mục 12\/11/);
  });
  it("C5 ma trận hàng chờ: mặc định đóng; mở -> đủ cột, nhóm chưa giao dịch được tách riêng không đánh số; nhớ lựa chọn", () => {
    render(<EliteHlBoard d={d} onOpenTicker={() => {}} />);
    expect(screen.queryByTestId(`cockpit-qm-${d.hl!.queue[0].ticker}`)).toBeNull();
    fireEvent.click(screen.getByTestId("cockpit-qm-toggle"));
    const q0 = d.hl!.queue[0];
    const cells0 = [...screen.getByTestId(`cockpit-qm-${q0.ticker}`).querySelectorAll("td")].map((c) => c.textContent);
    expect(cells0.slice(0, 2)).toEqual(["1", q0.ticker]); expect(cells0.length).toBe(9);
    const ill = d.hl!.queueIlliquid![0];
    expect([...screen.getByTestId(`cockpit-qm-${ill.ticker}`).querySelectorAll("td")].map((c) => c.textContent).slice(0, 2)).toEqual(["—", ill.ticker]);
    expect(window.localStorage.getItem("gq.hl.queueMatrix.v1")).toBe("1");
  });
  it("tắt lớp Buồng lái -> không còn khối nào của buồng lái, không gọi nhật ký PZ", () => {
    render(<EliteHlBoard d={d} onOpenTicker={() => {}} />);
    fireEvent.click(screen.getByTestId("hl-layer-cockpit"));
    for (const id of ["cockpit-status", "exit-triggers", "cockpit-map", "cockpit-queue-matrix"]) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByTestId("cockpit-crumb-VPL")).toBeNull();
  });
});
