// T-126: Hộp thư — hiện bản tin + sự kiện, đánh dấu đã đọc khi mở, mã bấm được, lỗi hiện đúng lời Gateway; công tắc theo brainBriefs / brainWatch.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

const api = vi.hoisted(() => ({ getInbox: vi.fn(), markInboxRead: vi.fn() }));
vi.mock("../../../lib/obsidian/brainInboxApi", () => api);
import { InboxPanel } from "./InboxPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const flush = async () => { await act(async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); }); };
afterEach(() => { vi.clearAllMocks(); document.body.innerHTML = ""; });

describe("InboxPanel", () => {
  it("hiện mục, đánh dấu đã đọc khi có mục mới, bấm mã gọi onTicker", async () => {
    api.getInbox.mockResolvedValue({ unread: 1, status: { telegram: false }, items: [
      { id: "watch:1", kind: "watch", at: "2026-12-21T08:40:00Z", titleVi: "Chạm mức dừng · HPG", textVi: "HPG đóng cửa 25.400, chạm mức dừng Elite 25.500.", read: false },
      { id: "brief:1", kind: "brief", at: "2026-12-21T08:30:00Z", titleVi: "Báo cáo cuối phiên 21/12", textVi: "VN-Index tăng [1].\nNgành Chứng khoán dẫn dắt [2].", sources: [{ n: 1, labelVi: "Tab Tổng quan" }], read: true }] });
    api.markInboxRead.mockResolvedValue({ marked: 1 });
    const onTicker = vi.fn(), onRead = vi.fn();
    const c = render(<InboxPanel onTicker={onTicker} onRead={onRead} />);
    await flush();
    expect(c.querySelectorAll("[data-testid=genie-inbox-item]")).toHaveLength(2);
    expect(api.markInboxRead).toHaveBeenCalledWith("all");
    expect(onRead).toHaveBeenCalledWith(0);
    expect(c.textContent).toContain("Nguồn: [1] Tab Tổng quan");
    const tk = c.querySelector<HTMLButtonElement>("[data-testid=genie-answer-ticker]");
    act(() => { tk?.click(); });
    expect(onTicker).toHaveBeenCalledWith("HPG");
  });
  it("hộp rỗng; lỗi Gateway hiện đúng lời; không mục mới thì không đánh dấu", async () => {
    api.getInbox.mockResolvedValueOnce({ unread: 0, status: { telegram: false }, items: [] });
    const a = render(<InboxPanel onTicker={() => {}} />);
    await flush();
    expect(a.querySelector("[data-testid=genie-inbox-empty]")).toBeTruthy();
    expect(api.markInboxRead).not.toHaveBeenCalled();
    api.getInbox.mockRejectedValueOnce(new Error("Chỉ chủ dự án có hộp thư."));
    const b = render(<InboxPanel onTicker={() => {}} />);
    await flush();
    expect(b.querySelector("[data-testid=genie-inbox-error]")?.textContent).toBe("Chỉ chủ dự án có hộp thư.");
  });
  it("công tắc brainInbox: cần brainAssist và (brainBriefs hoặc brainWatch)", () => {
    expect(parseMarketFeatures({ brainBriefs: true }).brainInbox).toBe(false);
    expect(parseMarketFeatures({ brainAssist: true }).brainInbox).toBe(false);
    expect(parseMarketFeatures({ brainAssist: true, brainWatch: true }).brainInbox).toBe(true);
  });
});
