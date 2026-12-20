// MTF v3 · S6 — bảng mới: 5 tab, ma trận ba khung, phát lại, kiểm định H1–H6 + sổ M1, không có chữ MUA / BÁN.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "../../../../../tests/mtf3-space/rtlShim";
import Mtf3Panel from "./Mtf3Panel";
import { buildStructure3 } from "../../../../lib/quant-core/mtf3/doc";
import type { Structure3Doc } from "../../../../hooks/useStructure3";
import type { StructureSpace3DProps } from "./StructureSpace3D";

const feature = vi.hoisted(() => ({ enabled: false, load: vi.fn(), props: vi.fn() }));

vi.mock("../../../../hooks/useMarketFeatures", () => ({
  useMarketFeatures: () => ({ mtf3Space3d: feature.enabled }),
}));

vi.mock("./StructureSpace3D", () => {
  feature.load();
  return {
    default: (props: StructureSpace3DProps) => {
      feature.props(props);
      return <div data-testid="mock-mtf3-space">{props.replayDate ?? "hiện tại"}</div>;
    },
  };
});

function walk(n: number): { date: string; open: number; high: number; low: number; close: number; volume: number }[] {
  let s = 7, p = 30000;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out: { date: string; open: number; high: number; low: number; close: number; volume: number }[] = [];
  for (let k = 0; out.length < n; k++) {
    const dt = new Date(Date.UTC(2021, 0, 4) + k * 86400000);
    if (dt.getUTCDay() % 6 === 0) continue;
    const o = p, c = p * (1 + 0.0006 + 0.017 * (rnd() + rnd() + rnd() - 1.5));
    out.push({ date: dt.toISOString().slice(0, 10), open: o, high: Math.max(o, c) * 1.005, low: Math.min(o, c) * 0.995, close: c, volume: 1e6 });
    p = c;
  }
  return out;
}
const doc = { ...buildStructure3(walk(1100), { elliott: false }), symbol: "TST", priceBasis: null, evidence: { label: "", note: "" } } as unknown as Structure3Doc;

describe("Mtf3Panel", () => {
  beforeEach(() => {
    feature.enabled = false;
    feature.props.mockClear();
    try { localStorage.clear(); } catch { /* bỏ qua */ }
    vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Không được gọi mạng"); }));
  });
  afterEach(() => {
    cleanup();
    expect(fetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("cờ tắt giữ đúng năm tab và bỏ qua lựa chọn 3D lưu từ phiên cũ", () => {
    localStorage.setItem("gq:mtf3Tab", "space3d");
    const before = feature.load.mock.calls.length;
    const { container } = render(<Mtf3Panel doc={doc} mode="trade" onModeChange={() => {}} />);
    const tabs = Array.from(container.querySelectorAll('[role="tab"]'));
    expect(tabs.map(tab => tab.textContent)).toEqual(["Tóm tắt", "Xu hướng · Dow", "Elliott", "Nền · mức giá", "Kiểm định"]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByTestId("mtf3-tab-space3d")).toBeNull();
    expect(container.textContent).not.toContain("Mô phỏng 3D");
    expect(feature.load).toHaveBeenCalledTimes(before);
    expect(feature.props).not.toHaveBeenCalled();
  });

  it("cờ bật chỉ tải chunk khi mở tab thứ sáu", async () => {
    feature.enabled = true;
    const before = feature.load.mock.calls.length;
    const bars = walk(1100);
    const jump = vi.fn();
    const ui = <Mtf3Panel doc={doc} mode="trade" onModeChange={() => {}} dailyBars={bars} dailyPriceBasis="INDEX_POINTS" onJumpDate={jump} />;
    const { container, rerender } = render(ui);
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(6);
    expect(feature.load).toHaveBeenCalledTimes(before);
    expect(feature.props).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Mô phỏng 3D" }));
    await screen.findByTestId("mock-mtf3-space");
    expect(feature.load.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(feature.props).toHaveBeenLastCalledWith(expect.objectContaining({ doc, dailyBars: bars, dailyPriceBasis: "INDEX_POINTS", onJumpDate: jump }));
    feature.enabled = false;
    rerender(<Mtf3Panel doc={doc} mode="trade" onModeChange={() => {}} />);
    expect(container.querySelectorAll('[role="tab"]')).toHaveLength(5);
    expect(screen.queryByTestId("mock-mtf3-space")).toBeNull();
    expect(screen.getByTestId("decision3")).toBeTruthy();
  });

  it("phát lại dùng replay.date và chặn ngày của tài liệu trễ hơn thanh chọn", async () => {
    feature.enabled = true;
    const replay = { index: 500, min: 129, max: 1099, date: "2023-01-02", available: true, onChange: vi.fn() };
    const base = { doc, mode: "overview" as const, onModeChange: vi.fn(), replay };
    const { rerender } = render(<Mtf3Panel {...base} />);
    fireEvent.click(screen.getByTestId("mtf3-tab-space3d"));
    await screen.findByTestId("mock-mtf3-space");
    expect(screen.getByTestId("mock-mtf3-space").textContent).toBe("2023-01-02");
    rerender(<Mtf3Panel {...base} replayDate="2023-02-15" />);
    await waitFor(() => expect(feature.props).toHaveBeenLastCalledWith(expect.objectContaining({ replayDate: "2023-01-02" })));
    rerender(<Mtf3Panel {...base} replayDate="2022-12-30" />);
    expect(screen.getByTestId("mock-mtf3-space").textContent).toBe("2022-12-30");
  });

  it("tab Tổng quan: thẻ quyết định + ma trận Ngày/Tuần/Tháng; các tab khác; không có chữ MUA / BÁN", () => {
    render(<Mtf3Panel doc={doc} mode="trade" onModeChange={() => {}} />);
    expect(screen.getByTestId("mtf3-title").textContent).toContain("MTF v3");
    expect(screen.getByTestId("decision3")).toBeTruthy();
    expect(screen.getByTestId("mtf3-matrix").textContent).toContain("Tháng");
    fireEvent.click(screen.getByTestId("mtf3-tab-trend"));
    expect(screen.getByTestId("ribbon-strip")).toBeTruthy();
    expect(screen.getByTestId("structure-frames")).toBeTruthy();
    fireEvent.click(screen.getByTestId("mtf3-tab-bases"));
    expect(screen.getByTestId("base-panel")).toBeTruthy();
    fireEvent.click(screen.getByTestId("mtf3-tab-elliott"));
    expect(screen.getByTestId("structure-panel").textContent).toContain("Elliott");
    fireEvent.click(screen.getByTestId("mtf3-tab-evidence"));
    expect(screen.getByTestId("mtf3-evidence").textContent).toContain("H6");
    expect(screen.getByTestId("mtf3-evidence").textContent).toContain("Sổ “đà tăng tiếp diễn”");
    expect(screen.getByTestId("structure-panel").textContent).not.toMatch(/\bMUA\b|\bBÁN\b/);
  });

  it("phát lại: ghi chú phát lại, không tính Elliott; tab được nhớ", () => {
    render(<Mtf3Panel doc={{ ...doc, elliott: null }} mode="overview" onModeChange={() => {}} replay={{ index: 500, min: 129, max: 1099, date: "2023-01-02", available: true, onChange: () => {} }} />);
    expect(screen.getByTestId("structure-replay-note")).toBeTruthy();
    fireEvent.click(screen.getByTestId("mtf3-tab-elliott"));
    expect(screen.getByTestId("structure-panel").textContent).toContain("không tính trong chế độ phát lại");
    cleanup();
    render(<Mtf3Panel doc={doc} mode="overview" onModeChange={() => {}} />);
    expect(screen.getByTestId("mtf3-tab-elliott").getAttribute("aria-selected")).toBe("true");
  });
});
