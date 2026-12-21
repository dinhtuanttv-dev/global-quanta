// T-133: Sổ tay — đề xuất chỉ vào sổ khi bấm Đồng ý (gửi đúng chữ đã sửa); Bỏ; rút từ Nhật ký gửi mã mở khoá; Nhật ký khoá thì báo; công tắc.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

const api = vi.hoisted(() => ({ getRulebook: vi.fn(), proposeRules: vi.fn(), decideRule: vi.fn(), removeRule: vi.fn() }));
vi.mock("../../../lib/obsidian/brainRulebookApi", () => api);
import { RulebookPanel } from "./RulebookPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const flush = async () => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };
const P = { key: "fb:abc", kind: "tra-loi", ruleVi: "Luôn nêu ngày dữ liệu", evidenceVi: "Bạn chấm Sai ngày 20/12/2026." };
afterEach(() => { vi.clearAllMocks(); document.body.innerHTML = ""; });

describe("RulebookPanel", () => {
  it("không bấm thì không lưu; sửa chữ rồi Đồng ý gửi đúng chữ; quy tắc hiện trong sổ", async () => {
    api.getRulebook.mockResolvedValue({ rules: [], proposals: [P] });
    api.decideRule.mockResolvedValue({ ok: true, rules: [{ key: "fb:abc", kind: "tra-loi", ruleVi: "Luôn nêu ngày dữ liệu ở câu đầu", approvedAt: "2026-12-21T00:00:00Z" }] });
    const c = render(<RulebookPanel />);
    await flush();
    expect(api.decideRule).not.toHaveBeenCalled();
    const ta = c.querySelector<HTMLTextAreaElement>("[data-testid=genie-rule-text]")!;
    await act(async () => { const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!; set.call(ta, "Luôn nêu ngày dữ liệu ở câu đầu"); ta.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-rule-yes]")?.click(); });
    await flush();
    expect(api.decideRule).toHaveBeenCalledWith({ key: "fb:abc", kind: "tra-loi", ruleVi: "Luôn nêu ngày dữ liệu ở câu đầu", decision: "approved" });
    expect(c.querySelectorAll("[data-testid=genie-rule]")).toHaveLength(1);
    expect(c.querySelector("[data-testid=genie-rule-proposal]")).toBeNull();
  });
  it("Rút từ Nhật ký gửi mã mở khoá; Nhật ký khoá thì báo; Bỏ gửi dismissed", async () => {
    api.getRulebook.mockResolvedValue({ rules: [], proposals: [] });
    api.proposeRules.mockResolvedValueOnce({ journal: "locked", rules: [], proposals: [] }).mockResolvedValueOnce({ journal: "ok", closedTrades: 12, rules: [], proposals: [{ ...P, key: "gd:nhap-cat-lo", kind: "giao-dich", ruleVi: "Nhập giá cắt lỗ trước khi vào lệnh." }] });
    api.decideRule.mockResolvedValue({ ok: true });
    let tok: string | null = null;
    const c = render(<RulebookPanel journalToken={() => tok} />);
    await flush();
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-rules-journal]")?.click(); });
    await flush();
    expect(api.proposeRules).toHaveBeenLastCalledWith(null);
    expect(c.querySelector("[data-testid=genie-rules-note]")?.textContent).toMatch(/Nhật ký đang khoá/);
    tok = "mo";
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-rules-journal]")?.click(); });
    await flush();
    expect(api.proposeRules).toHaveBeenLastCalledWith("mo");
    expect(c.querySelector("[data-testid=genie-rules-note]")?.textContent).toMatch(/12 vòng/);
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-rule-no]")?.click(); });
    await flush();
    expect(api.decideRule).toHaveBeenCalledWith(expect.objectContaining({ key: "gd:nhap-cat-lo", decision: "dismissed" }));
  });
  it("công tắc brainRulebook", () => {
    expect(parseMarketFeatures({}).brainRulebook).toBe(false);
    expect(parseMarketFeatures({ brainRulebook: true }).brainRulebook).toBe(true);
  });
});
