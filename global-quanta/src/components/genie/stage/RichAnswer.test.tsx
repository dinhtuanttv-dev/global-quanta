// T-122 (phương án A PR A5): kết luận + danh sách, mã bấm được, mã cuộc hỏi; công tắc tắt → như trước.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import type { AskAnswer } from "../core/types";
import { addTurn, settleTurn } from "../core/thread";
import { RichAnswer } from "./RichAnswer";
import { ChatThread } from "./ChatThread";
import { answerBlocks, tickerParts } from "../core/richText";
import { newConversationId } from "../api";
import { parseMarketFeatures } from "../../../hooks/useMarketFeatures";

describe("richText", () => {
  it("answerBlocks: dòng đầu là kết luận, các dòng sau là ý (bỏ gạch đầu dòng)", () => {
    expect(answerBlocks("Kết luận [1].\n- Ý một [1].\n• Ý hai [2].\n\n2) Ý ba [3].")).toEqual({ lead: "Kết luận [1].", items: ["Ý một [1].", "Ý hai [2].", "Ý ba [3]."] });
    expect(answerBlocks("Một dòng [1].")).toEqual({ lead: "Một dòng [1].", items: [] });
  });
  it("tickerParts: mã 3 ký tự thành nút, thuật ngữ (VSA, RSI, USD…) và số giữ nguyên chữ", () => {
    expect(tickerParts("HPG và FPT tăng, RSI của VSA cao, giá 25.000 USD [1].")).toEqual([
      { ticker: "HPG" }, { text: " và " }, { ticker: "FPT" }, { text: " tăng, RSI của VSA cao, giá 25.000 USD [1]." }]);
    expect(tickerParts("không có mã")).toEqual([{ text: "không có mã" }]);
  });
  it("newConversationId: đúng dạng Gateway nhận (8–64 ký tự A-Za-z0-9_-), mỗi lần khác nhau", () => {
    const a = newConversationId(), b = newConversationId();
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(a).not.toBe(b);
  });
  it("công tắc: brainAssistMemory / brainAssistUi chỉ bật khi brainAssist bật; mặc định tắt", () => {
    expect(parseMarketFeatures({}).brainAssistUi).toBe(false);
    expect(parseMarketFeatures({ brainAssistUi: true, brainAssistMemory: true })).toMatchObject({ brainAssistUi: false, brainAssistMemory: false });
    expect(parseMarketFeatures({ brainAssist: true, brainAssistUi: true, brainAssistMemory: true })).toMatchObject({ brainAssistUi: true, brainAssistMemory: true });
  });
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const D: AskAnswer = { version: "ASK-v1", intent: "BRAIN", tier: "D", model: "claude-test", dropped: 0, genieState: "speaking", focus: null,
  text: "HPG dẫn Top 20 [1].\n- FPT đứng thứ hai [1].", sources: [{ n: 1, kind: "tab", id: "tool:alpha_top20", tab: "top20", labelVi: "Top 20 alpha", asOf: "2026-12-19" }] };

describe("ChatThread + rich", () => {
  it("tắt → chữ hiện dần như trước, không nút mã; bật → danh sách và nút mã mở đúng mã", () => {
    const off = render(<ChatThread turns={settleTurn(addTurn([], 1, "Top 20?"), 1, { answer: D })} reduced onOpen={() => {}} onPanel={() => {}} />);
    expect(off.querySelector("[data-testid=genie-reveal]")).toBeTruthy();
    expect(off.querySelector("[data-testid=genie-answer-ticker]")).toBeNull();
    const onOpen = vi.fn();
    const on = render(<ChatThread turns={settleTurn(addTurn([], 1, "Top 20?"), 1, { answer: D })} reduced rich onOpen={onOpen} onPanel={() => {}} />);
    expect(on.querySelectorAll("[data-testid=genie-rich] li")).toHaveLength(1);
    const tk = [...on.querySelectorAll<HTMLButtonElement>("[data-testid=genie-answer-ticker]")];
    expect(tk.map((b) => b.textContent)).toEqual(["HPG", "FPT"]);
    act(() => { tk[1].click(); });
    expect(onOpen).toHaveBeenCalledWith({ ticker: "FPT" });
  });
});

describe("RichAnswer", () => {
  it("hiện kết luận + danh sách; bấm mã gọi onTicker đúng mã", () => {
    const onTicker = vi.fn();
    const c = render(<RichAnswer text={"Ba trường phái cùng hướng ở HPG [1].\n- Wyckoff pha C [1].\n- FPT yếu hơn [2]."} onTicker={onTicker} />);
    expect(c.querySelectorAll("[data-testid=genie-rich] li")).toHaveLength(2);
    const tks = [...c.querySelectorAll<HTMLButtonElement>("[data-testid=genie-answer-ticker]")];
    expect(tks.map((b) => b.textContent)).toEqual(["HPG", "FPT"]);
    act(() => { tks[1].click(); });
    expect(onTicker).toHaveBeenCalledWith("FPT");
    expect(tks[0].getAttribute("aria-label")).toBe("Mở mã HPG");
  });
});
