// T-196: buồng trực quan — tương tác (bấm đĩa -> Đĩa vị trí giá đổi mã, bàn phím, mở Hồ sơ), bấm tấm lọc -> lý do, thu gọn nhớ trên trình duyệt.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import fixture from "../../../lib/elite10/__fixtures__/deck-2026-11-18.json";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";
import VisualDeck from "./VisualDeck";

const d = fixture.decision as unknown as EliteDecision;
const text = (id: string) => (screen.getByTestId(id).textContent ?? "").replace(/\s+/g, " ");
afterEach(() => { cleanup(); window.localStorage.removeItem("gq.hl.visual.collapsed.v1"); });

describe("VisualDeck", () => {
  it("mặc định: Đĩa vị trí giá mở mã gần ngưỡng bán nhất; bấm đĩa khác -> đổi mã; Enter cũng chọn; nút mở Hồ sơ gọi đúng mã", () => {
    const open = vi.fn();
    render(<VisualDeck d={d} sessions={[]} onOpenTicker={open} />);
    const near = [...d.portfolio].sort((a, b) => (a.hl!.exitBufferLs ?? 99) - (b.hl!.exitBufferLs ?? 99))[0].ticker;
    expect(text("vd-position-ticker")).toBe(near);
    const other = d.portfolio.find((p) => p.ticker !== near)!.ticker;
    fireEvent.click(screen.getByTestId(`vd-disc-${other}`));
    expect(text("vd-position-ticker")).toBe(other);
    expect(screen.getByTestId(`vd-disc-${other}`).getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(screen.getByTestId(`vd-disc-${near}`), { key: "Enter" });
    expect(text("vd-position-ticker")).toBe(near);
    fireEvent.click([...screen.getByTestId("vd-position").querySelectorAll("button")].find((b) => b.textContent === `Mở Hồ sơ 360° ${near} →`)!);
    expect(open).toHaveBeenCalledWith(near);
    expect(screen.getByTestId("vd-stop-ring")).toBeTruthy();
    expect(text("vd-position")).toMatch(/chỉ để tham khảo: luật −8% chưa bật/);
  });
  it("buồng lọc: mặc định xem tấm Hợp lưu; bấm tấm khác -> lý do đổi; chip mã mở Hồ sơ", () => {
    const open = vi.fn();
    render(<VisualDeck d={d} sessions={[]} onOpenTicker={open} />);
    expect(text("vd-chamber-detail")).toMatch(/^Hợp lưu: \d+ mã/);
    fireEvent.click(screen.getByTestId("vd-stage-tradable"));
    expect(text("vd-chamber-detail")).toMatch(/Giao dịch được: \d+ mã · loại \d+ — GTGD TB20/);
    fireEvent.click(screen.getByTestId("vd-stage-held"));
    const chip = screen.getByTestId("vd-chamber-detail").querySelector("button")!;
    fireEvent.click(chip);
    expect(open).toHaveBeenCalledWith(d.portfolio[0].ticker);
  });
  it("hai phiên: không có lịch sử -> nói rõ; thu gọn -> ẩn 5 khối và nhớ lựa chọn", () => {
    render(<VisualDeck d={d} sessions={[]} onOpenTicker={() => {}} />);
    expect(text("vd-compare")).toMatch(/Chưa có lịch sử phiên trước/);
    fireEvent.click(screen.getByTestId("visual-collapse"));
    expect(screen.queryByTestId("vd-market")).toBeNull();
    expect(window.localStorage.getItem("gq.hl.visual.collapsed.v1")).toBe("1");
    cleanup(); render(<VisualDeck d={d} sessions={[]} onOpenTicker={() => {}} />);
    expect(screen.queryByTestId("vd-box")).toBeNull();
  });
});
