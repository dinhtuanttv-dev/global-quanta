// T-135: Học — tạo bài theo chủ đề, chỉ chấm khi đã chọn đủ, hiện điểm và trang đọc lại; thẻ ôn: mở câu sách rồi Nhớ / Quên; công tắc.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

const api = vi.hoisted(() => ({ newQuiz: vi.fn(), answerQuiz: vi.fn(), getDue: vi.fn(), reviewCard: vi.fn() }));
vi.mock("../../../lib/obsidian/brainStudyApi", () => api);
import { StudyPanel } from "./StudyPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const flush = async () => { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); };
const CARD = { rel: "85-Kien-thuc/W/Spring.md", concept: "Spring", statement: "Spring phá đáy rồi quay lại", conditions: null, book: "Wyckoff VSA", pages: [41], box: 0 };
afterEach(() => { vi.clearAllMocks(); document.body.innerHTML = ""; });

describe("StudyPanel", () => {
  it("kiểm tra theo chủ đề; chấm khi đã chọn đủ; điểm và trang đọc lại", async () => {
    api.getDue.mockResolvedValue({ today: "2026-12-21", due: 0, unseen: 1, cards: [] });
    api.newQuiz.mockResolvedValue({ id: "q1", topic: "VSA", questions: [{ q: "Câu nào đúng với “Spring”?", options: ["a", "b", "c", "d"] }, { q: "Câu nào đúng với “Test”?", options: ["e", "f", "g", "h"] }] });
    api.answerQuiz.mockResolvedValue({ score: 1, total: 2, results: [{ ...CARD, right: true, picked: 1, answer: 1 }, { ...CARD, concept: "Test", right: false, picked: 0, answer: 2 }], reread: [{ book: "Wyckoff VSA", pages: [42], concept: "Test" }] });
    const c = render(<StudyPanel />);
    await flush();
    const inp = c.querySelector<HTMLInputElement>("[data-testid=genie-study-topic]")!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(inp, "VSA"); inp.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-study-start]")?.click(); });
    await flush();
    expect(api.newQuiz).toHaveBeenCalledWith("VSA", 5);
    const submit = c.querySelector<HTMLButtonElement>("[data-testid=genie-quiz-submit]")!;
    expect(submit.disabled).toBe(true);
    await act(async () => { c.querySelector<HTMLInputElement>("[data-testid=genie-quiz-0-1]")?.click(); c.querySelector<HTMLInputElement>("[data-testid=genie-quiz-1-0]")?.click(); });
    expect(submit.disabled).toBe(false);
    await act(async () => { submit.click(); });
    await flush();
    expect(api.answerQuiz).toHaveBeenCalledWith("q1", [1, 0]);
    expect(c.textContent).toContain("Đúng 1/2 câu.");
    expect(c.querySelector("[data-testid=genie-quiz-reread]")?.textContent).toContain("Wyckoff VSA, trang 42 (Test)");
  });
  it("thẻ ôn: mở câu sách rồi Nhớ; công tắc brainStudy", async () => {
    api.getDue.mockResolvedValue({ today: "2026-12-21", due: 1, unseen: 0, cards: [CARD] });
    api.reviewCard.mockResolvedValue({ ok: true, box: 1, due: "2026-12-22" });
    const c = render(<StudyPanel />);
    await flush();
    expect(c.textContent).not.toContain("Spring phá đáy");
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-due-show]")?.click(); });
    expect(c.textContent).toContain("Spring phá đáy");
    await act(async () => { c.querySelector<HTMLButtonElement>("[data-testid=genie-due-yes]")?.click(); });
    await flush();
    expect(api.reviewCard).toHaveBeenCalledWith(CARD.rel, true);
    expect(parseMarketFeatures({}).brainStudy).toBe(false);
    expect(parseMarketFeatures({ brainStudy: true }).brainStudy).toBe(true);
  });
});
