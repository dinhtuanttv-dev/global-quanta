// T-109 (docs/than-den/08 mục 14): "Lưu vào Thu hoạch" dưới câu bậc D — chỉ khi công tắc bật và Gateway trả answerId; lưu xong hiện đường dẫn
// và nút mở Obsidian; lỗi hiện đúng lời Gateway. Tắt hoặc câu không có answerId: không có nút (y như trước).
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AskAnswer } from "../core/types";
import { addTurn, settleTurn } from "../core/thread";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

const api = vi.hoisted(() => ({ saveHarvest: vi.fn() }));
vi.mock("../../../lib/obsidian/brainHarvestApi", () => api);
import { ChatThread } from "./ChatThread";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }); };
const D: AskAnswer = { version: "ASK-v1", intent: "BRAIN", tier: "D", model: "claude-test", dropped: 0, genieState: "speaking", focus: null, answerId: "a-1",
  text: "VPL có mức dừng 89.685 [1].", sources: [{ n: 1, kind: "note", id: "brain:10-Ma/VPL.md", path: "10-Ma/VPL.md", labelVi: "VPL", asOf: "2026-12-19" }] };
const turns = (a: AskAnswer) => settleTurn(addTurn([], 1, "VPL?"), 1, { answer: a });
const thread = (a: AskAnswer, harvest: boolean) => render(<ChatThread turns={turns(a)} reduced harvest={harvest} onOpen={() => {}} onPanel={() => {}} />);

afterEach(() => { document.body.innerHTML = ""; vi.clearAllMocks(); localStorage.clear(); });

describe("Thu hoạch", () => {
  it("tắt hoặc không có answerId: không có nút", () => {
    expect(thread(D, false).querySelector("[data-testid=genie-harvest]")).toBeNull();
    expect(thread({ ...D, answerId: undefined }, true).querySelector("[data-testid=genie-harvest]")).toBeNull();
    expect(thread({ ...D, tier: "B" }, true).querySelector("[data-testid=genie-harvest]")).toBeNull();
  });
  it("bấm lưu → gọi Gateway với answerId, hiện đường dẫn và nút mở Obsidian", async () => {
    api.saveHarvest.mockResolvedValue({ path: "80-Thu-hoach/2026/12/21-12 VPL.md" });
    const c = thread(D, true);
    act(() => { c.querySelector<HTMLButtonElement>("[data-testid=genie-harvest]")!.click(); });
    await flush();
    expect(api.saveHarvest).toHaveBeenCalledWith("a-1");
    expect(c.querySelector("[data-testid=genie-harvest-saved]")?.textContent).toContain("80-Thu-hoach/2026/12/21-12 VPL.md");
    expect(c.querySelector<HTMLAnchorElement>("[data-testid=genie-harvest-open]")?.href).toContain(encodeURIComponent("Global Quanta/80-Thu-hoach/2026/12/21-12 VPL"));
  });
  it("Gateway từ chối → hiện đúng lời, nút vẫn bấm lại được", async () => {
    api.saveHarvest.mockRejectedValue(new Error("Câu trả lời có số từ Nhật ký nên không lưu vào kho (Nhật ký được mã hoá, kho thì không)."));
    const c = thread(D, true);
    act(() => { c.querySelector<HTMLButtonElement>("[data-testid=genie-harvest]")!.click(); });
    await flush();
    expect(c.querySelector("[data-testid=genie-harvest-error]")?.textContent).toMatch(/Nhật ký/);
    expect(c.querySelector<HTMLButtonElement>("[data-testid=genie-harvest]")?.disabled).toBe(false);
  });
  it("công tắc brainHarvest cần brainAssist", () => {
    expect(parseMarketFeatures({ brainHarvest: true }).brainHarvest).toBe(false);
    expect(parseMarketFeatures({ brainAssist: true, brainHarvest: true }).brainHarvest).toBe(true);
  });
});
