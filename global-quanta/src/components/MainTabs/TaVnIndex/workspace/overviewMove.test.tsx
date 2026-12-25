// T-233 — tóm tắt số liệu + nút AI + Order Block gần giá chuyển từ Smart Note sang tab Tổng quan của bảng chi tiết.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Không dùng vi.fn cho lời gọi bị từ chối: vitest ghi nhận promise bị từ chối của mock như lỗi của test dù mã đã bắt.
let calls: unknown[][] = [];
let impl: (...a: unknown[]) => Promise<unknown> = async () => ({});
vi.mock("../../../../hooks/usePatternNotes", () => ({ narratePatternNotes: (...a: unknown[]) => { calls.push(a); return impl(...a); } }));

import InspectorOverview from "./InspectorOverview";
import SmartNotePanel from "../SmartNotePanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null, host: HTMLDivElement | null = null;
function render(el: ReactElement) { host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); act(() => root!.render(el)); }
const q = (id: string) => host!.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
beforeEach(() => { calls = []; impl = async () => ({}); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const data = {
  ticker: "NAB",
  wyckoff: { status: "historical", statusReason: "cấu trúc cũ", phase: "markup", wyckoffPhase: null, confidenceScore: 40 } as never,
  smc: { obs: [{ type: "bullish", bottom: 12500, top: 12700 }], fvgs: [], bos: [], choch: [], totals: { obs: 3, fvgs: 1, bos: 2, choch: 1, liquidity: 0, sweeps: 0 } } as never,
  vsa: [{ type: "No Demand", date: "2026-11-16" }] as never,
  rsi: { latest: 35.46, flat: false } as never,
  macd: { latest: { histogram: -7.73 } } as never,
  adx: { latest: 23.7, trendStrength: "trung_binh" } as never,
};

describe("Tổng quan nhận khối từ Smart Note (T-233)", () => {
  it("nút Tóm tắt bằng AI gọi AI ngay tại Tổng quan với dữ kiện đã tính và hiện kết quả", async () => {
    impl = async () => ({ sentences: ["Câu AI một.", "Câu AI hai."], at: "2026-12-25T01:00:00Z", model: "gpt-x", cached: false });
    render(<InspectorOverview {...data} structure={null} elliottPro={null} onOpen={() => {}} closes={[1, 2, 3]} />);
    await act(async () => { q("brief-ai")!.click(); });
    expect(calls).toHaveLength(1);
    const [sym, facts] = calls[0] as [string, string[]];
    expect(sym).toBe("NAB");
    expect(facts.some((f) => f.startsWith("RSI(14)"))).toBe(true);
    expect(q("overview-ai")!.textContent).toContain("Câu AI một.");
    expect(q("overview-ai")!.textContent).toContain("gpt-x");
  });

  it("AI lỗi → báo lỗi ở Tổng quan, không chuyển tab", async () => {
    impl = async () => { throw new Error("Cần đăng nhập"); };
    render(<InspectorOverview {...data} structure={null} elliottPro={null} onOpen={() => {}} closes={[1, 2, 3]} />);
    await act(async () => { q("brief-ai")!.click(); });
    expect(q("overview-ai-error")!.textContent).toBe("Cần đăng nhập");
  });

  it("khối Order Block gần giá hiện ở Tổng quan khi được truyền vào", () => {
    render(<InspectorOverview {...data} structure={null} elliottPro={null} onOpen={() => {}} obNote={<p data-testid="ob-probe">OB</p>} />);
    expect(q("overview-ob")!.querySelector('[data-testid="ob-probe"]')).not.toBeNull();
  });
});

describe("Smart Note chỉ còn mô hình (T-233)", () => {
  it("bảng chi tiết: không có tóm tắt số liệu, không có nút AI chỉ báo; vẫn hiện nội dung mô hình", () => {
    render(<SmartNotePanel inline ticker="NAB"><p data-testid="pattern-probe">Mô hình</p></SmartNotePanel>);
    expect(q("pattern-probe")).not.toBeNull();
    expect(q("smart-note-summary")).toBeNull();
    expect(q("smart-note-ai-btn")).toBeNull();
  });

  it("bố cục cổ điển (truyền summary) giữ nguyên tóm tắt + nút AI như trước", () => {
    render(<SmartNotePanel inline ticker="NAB" summary={data}><p>Mô hình</p></SmartNotePanel>);
    expect(q("smart-note-summary")!.textContent).toContain("Động lượng: RSI 14 = 35,5");
    expect(q("smart-note-ai-btn")).not.toBeNull();
  });
});
