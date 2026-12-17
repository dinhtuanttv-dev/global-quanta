// T-039 PR-03: ⓘ nguồn gốc cho mỗi chỉ số + tách lỗi giá ngày (liveError / cả /api/macro/live lỗi) khỏi lỗi số tháng.
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import { buildPulseTiles, provenanceRows, type MacroLiveSeries, type MacroSeriesResponse } from "./macroHubData";

const series: MacroSeriesResponse = { asOf: "2026-12-17T03:00:00Z", series: [
  { id: "CPI", nameVi: "Lạm phát", role: "factor", n: 261, last: "2026-11", points: [{ period: "2026-10", value: 5.08 }, { period: "2026-11", value: 3.14 }] },
  { id: "OIL", nameVi: "Dầu Brent", role: "factor", n: 262, last: "2026-11", points: [{ period: "2026-10", value: 120.15 }, { period: "2026-11", value: 99.1 }] },
] };
const liveSeries: Record<string, MacroLiveSeries> = {
  CPI: { last: { period: "2026-11", value: 3.14, source: "IMF IFS" }, release: { nextPeriod: "2026-12", expected: "2027-01-06", overdueDays: 0 }, overdue: false, live: null },
  OIL: { last: { period: "2026-11", value: 99.1, source: "FRED" }, release: null, overdue: false, live: null, liveError: "FRED 503" },
};
const st: { live: unknown; liveErr: Error | undefined } = { live: { asOf: "x", today: "2026-12-17", series: liveSeries, overdue: [] }, liveErr: undefined };
vi.mock("swr", () => ({ default: (key: string[]) => key[0] === "macro-live" ? { data: st.live, error: st.liveErr, isLoading: false } : { data: series, error: undefined, isLoading: false } }));
vi.mock("../../../../services/marketDataClient", () => ({ fetchMarketJson: async () => ({}), isMarketGatewayEnabled: () => true }));
import MacroPulse from "./MacroPulse";

afterEach(() => { cleanup(); st.live = { asOf: "x", today: "2026-12-17", series: liveSeries, overdue: [] }; st.liveErr = undefined; });

describe("Nhịp vĩ mô · ⓘ nguồn gốc và trạng thái giá ngày (T-039 PR-03)", () => {
  it("bấm ⓘ mở bảng nguồn: nguồn số tháng, kỳ đã đóng, đơn vị so sánh, kỳ tới, giới hạn; Escape đóng", () => {
    render(<MacroPulse />);
    expect(screen.queryByTestId("pulse-prov-CPI")).toBeNull();
    fireEvent.click(screen.getByTestId("pulse-prov-btn-CPI"));
    const t = screen.getByTestId("pulse-prov-CPI").textContent ?? "";
    expect(t).toContain("IMF IFS");
    expect(t).toContain("tháng 11/2026 (đã đóng)");
    expect(t).toContain("đ%");
    expect(t).toContain("12/2026 dự kiến 06/01");
    expect(t).toContain("không phải tín hiệu mua bán");
    act(() => { screen.getByTestId("pulse-prov-btn-CPI").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); }); // tiêu điểm đang ở nút ⓘ
    expect(screen.queryByTestId("pulse-prov-CPI")).toBeNull();
  });

  it("liveError của một chuỗi: thẻ đó ghi giá ngày chưa lấy được, ⓘ ghi lỗi; thẻ khác không bị ảnh hưởng", () => {
    render(<MacroPulse />);
    expect(screen.getByTestId("pulse-live-error-OIL").textContent).toContain("Giá ngày chưa lấy được");
    expect(screen.queryByTestId("pulse-live-error-CPI")).toBeNull();
    fireEvent.click(screen.getByTestId("pulse-prov-btn-OIL"));
    expect(screen.getByTestId("pulse-prov-OIL").textContent).toContain("lỗi: FRED 503");
  });

  it("/api/macro/live lỗi hẳn: một dòng trạng thái riêng, số tháng vẫn hiện, không gọi là lỗi số tháng", () => {
    st.live = undefined; st.liveErr = new Error("HTTP 502");
    render(<MacroPulse />);
    expect(screen.getByTestId("pulse-live-failed").textContent).toContain("Không tải được giá ngày: HTTP 502");
    expect(screen.getByTestId("pulse-CPI").textContent).toContain("3,14");
    expect(screen.getByTestId("pulse-live-down-OIL")).toBeTruthy();
    expect(document.body.textContent).not.toContain("Không tải được số liệu tháng");
  });

  it("provenanceRows: thiếu nguồn ghi rõ, không bịa", () => {
    const [tile] = buildPulseTiles(series);
    const rows = provenanceRows(tile, undefined, undefined);
    expect(rows[0]).toEqual({ k: "Nguồn số tháng", v: "Chưa có thông tin nguồn" });
    expect(rows.some((r) => r.k === "Kỳ tới" || r.k === "Giá ngày")).toBe(false);
  });
});
