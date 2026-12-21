// T-134: Tự cải thiện — bản sửa thẻ chỉ ghi khi bấm Đồng ý; chấm lại Đúng / Sai gửi đúng mã; Chạy ngay gọi Gateway; công tắc cần brainAssist + brainFeedback.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

const api = vi.hoisted(() => ({ getImprove: vi.fn(), runImprove: vi.fn(), gradeCheck: vi.fn(), decideFix: vi.fn() }));
vi.mock("../../../lib/obsidian/brainImproveApi", () => api);
import { ImprovePanel } from "./ImprovePanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const flush = async () => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };
const DOC = { report: null, maxChecks: 10,
  toGrade: [{ id: "ans-1", question: "Spring là gì?", note: "phá đáy", answer: "Spring là cú phá đáy [1].", at: "2026-12-26T03:00:00Z" }],
  fixes: [{ id: "fix-1", concept: "Spring", book: "Wyckoff VSA", oldStatement: "Spring là cú phá đỉnh.", newStatement: "Spring là cú phá đáy.", pages: [41], reasonVi: "Sửa đỉnh thành đáy.", note: "phá đáy" }] };
afterEach(() => { vi.clearAllMocks(); document.body.innerHTML = ""; });

describe("ImprovePanel", () => {
  it("không bấm thì không gửi; Đồng ý sửa thẻ; chấm Đúng; Chạy ngay", async () => {
    api.getImprove.mockResolvedValue(DOC);
    api.decideFix.mockResolvedValue({ ok: true }); api.gradeCheck.mockResolvedValue({ ok: true, fixed: false }); api.runImprove.mockResolvedValue({});
    const c = render(<ImprovePanel onTicker={() => {}} />);
    await flush();
    expect(c.textContent).toContain("Chưa chạy lần nào");
    expect(api.decideFix).not.toHaveBeenCalled();
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-fix-yes]")?.click(); });
    await flush();
    expect(api.decideFix).toHaveBeenCalledWith("fix-1", "approved");
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-regrade-yes]")?.click(); });
    await flush();
    expect(api.gradeCheck).toHaveBeenCalledWith("ans-1", "dung");
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-improve-run]")?.click(); });
    await flush();
    expect(api.runImprove).toHaveBeenCalledTimes(1);
  });
  it("lỗi Gateway hiện đúng lời; công tắc", async () => {
    api.getImprove.mockResolvedValue(DOC);
    api.decideFix.mockRejectedValue(new Error("Thẻ đã đổi từ lúc đề xuất, nên bản sửa này không dùng được nữa."));
    const c = render(<ImprovePanel onTicker={() => {}} />);
    await flush();
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-fix-yes]")?.click(); });
    await flush();
    expect(c.querySelector("[data-testid=genie-improve-note]")?.textContent).toMatch(/Thẻ đã đổi/);
    expect(parseMarketFeatures({ brainSelfImprove: true, brainAssist: true }).brainSelfImprove).toBe(false);
    expect(parseMarketFeatures({ brainSelfImprove: true, brainAssist: true, brainFeedback: true }).brainSelfImprove).toBe(true);
  });
});
