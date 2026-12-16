// A3 (docs/than-den/07 C5–C7, R44–R48): lượt hỏi, thẻ, nhãn bằng chữ, độ mới, nút dẫn đường chỉ khi bấm.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { ChatThread } from "./ChatThread";
import { MAX_TURNS, addTurn, settleTurn, answerActions, type Turn } from "../core/thread";
import type { AskAnswer } from "../core/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const q = (c: HTMLElement, sel: string) => [...c.querySelectorAll<HTMLElement>(sel)];

const CARD = {
  kind: "ticker", version: "genie-card-1", ticker: "VPL", asOf: "2026-12-15", sessionsBehind: 1, placeVi: "Danh mục Elite HL", close: 103100,
  rows: [
    { id: "hl", labelVi: "Elite HL", valueVi: "Hạng 2", evidence: "exploratory", noteVi: "Quy tắc Hợp lưu HL-v1, chưa kiểm định" },
    { id: "cg", labelVi: "Cổng tiền mặt", valueVi: "CG-r1", evidence: "failed" },
    { id: "stop", labelVi: "Mức dừng", valueVi: "89.685 đ · cách giá 13,0%", evidence: "heuristic" },
  ],
  risk: { kind: "legal", textVi: "Pháp lý: Không đủ điều kiện ký quỹ" },
  sources: [{ id: "elite-decision", labelVi: "Elite HL phiên 15/12", asOf: "2026-12-15" }], focus: { tab: "tong-quan", ticker: "VPL" },
};
const ans = (over: Partial<AskAnswer> = {}): AskAnswer => ({ version: "ASK-v1", intent: "TICKER", text: "VPL đang trong danh mục Elite HL, hạng 2.", focus: { tab: "tong-quan", ticker: "VPL" },
  sources: [{ id: "elite-decision", labelVi: "Elite HL phiên 15/12", asOf: "2026-12-15" }], genieState: "speaking", tier: "C", cards: [CARD], ...over });

describe("core/thread", () => {
  it("giữ tối đa MAX_TURNS lượt; gắn trả lời đúng id; lượt đã bị đẩy ra thì bỏ qua (không gắn nhầm)", () => {
    let l: Turn[] = [];
    for (let i = 1; i <= MAX_TURNS + 2; i++) l = addTurn(l, i, `câu ${i}`);
    expect(l).toHaveLength(MAX_TURNS); expect(l[0].id).toBe(3);
    const same = settleTurn(l, 1, { answer: ans() });
    expect(same).toBe(l);
    const done = settleTurn(l, 5, { answer: ans() });
    expect(done.find((t) => t.id === 5)?.cards).toHaveLength(1);
    expect(done.filter((t) => t.answer).length).toBe(1);
  });
  it("thẻ sai dạng bị bỏ khi gắn trả lời; Gateway cũ (không cards) → rỗng", () => {
    const l = addTurn([], 1, "x");
    expect(settleTurn(l, 1, { answer: ans({ cards: [{ ...CARD, rows: [] }] }) })[0].cards).toEqual([]);
    expect(settleTurn(l, 1, { answer: ans({ cards: undefined }) })[0].cards).toEqual([]);
  });
  it("nút: mã → Mở phân tích; panel → khay / Đèn nhớ; không focus → không nút", () => {
    expect(answerActions(ans())[0]).toEqual({ kind: "open", labelVi: "Mở phân tích VPL" });
    expect(answerActions(ans({ focus: { panel: "wishes" } }))[0].kind).toBe("panel");
    expect(answerActions(ans({ focus: null }))).toEqual([]);
  });
});

describe("ChatThread", () => {
  it("lượt đang chờ chỉ ghi 'Đang trả lời…' (R47); lỗi hiện đúng chữ", () => {
    const c = render(<ChatThread turns={[{ id: 1, question: "FPT?", answer: null, cards: [], error: null }, { id: 2, question: "X", answer: null, cards: [], error: "Gateway trả HTTP 503" }]} onOpen={() => {}} onPanel={() => {}} />);
    expect(q(c, '[data-testid="genie-turn-wait"]').map((e) => e.textContent)).toEqual(["Đang trả lời…"]);
    expect(q(c, '[data-testid="genie-turn-error"]')[0].textContent).toBe("Gateway trả HTTP 503");
    expect(c.textContent).not.toMatch(/%\s*(tin cậy|kiểm chứng)/);
  });

  it("câu trả lời: cách trả lời bằng chữ, nguồn, thẻ với nhãn chữ từng dòng, KHÔNG ĐẠT hiện rõ, chậm phiên", () => {
    const turn = settleTurn(addTurn([], 1, "VPL thế nào?"), 1, { answer: ans() })[0];
    const c = render(<ChatThread turns={[turn]} onOpen={() => {}} onPanel={() => {}} />);
    expect(q(c, '[data-testid="genie-turn-tier"]')[0].textContent).toBe("Cách trả lời: AI tổng hợp, đã đối chiếu số với ghi chú");
    expect(c.textContent).toContain("Nguồn: Elite HL phiên 15/12 (15/12)");
    const card = q(c, '[data-testid="genie-card-VPL"]')[0];
    expect(card.textContent).toContain("103.100 đ");
    expect(q(card, '[data-testid="genie-ev-hl"]')[0].textContent).toBe("THĂM DÒ");
    expect(q(card, '[data-testid="genie-ev-cg"]')[0].textContent).toBe("KHÔNG ĐẠT");
    expect(q(card, '[data-testid="genie-ev-stop"]')[0].textContent).toBe("QUY TẮC KINH NGHIỆM");
    const fresh = q(card, '[data-testid="genie-card-fresh"]')[0];
    expect(fresh.textContent).toBe("Giá đóng cửa phiên 15/12 · chậm 1 phiên"); expect(fresh.dataset.stale).toBe("true");
    expect(q(card, '[data-testid="genie-card-risk"]')[0].textContent).toContain("Pháp lý: Không đủ điều kiện ký quỹ");
  });

  it("không tự dẫn đường: onOpen chỉ chạy khi bấm nút (C6); nút panel gọi onPanel", () => {
    const onOpen = vi.fn(), onPanel = vi.fn();
    const t1 = settleTurn(addTurn([], 1, "VPL?"), 1, { answer: ans() })[0];
    const t2 = settleTurn(addTurn([], 2, "Điều ước"), 2, { answer: ans({ intent: "WISHES", focus: { panel: "wishes" }, cards: [] }) })[0];
    const c = render(<ChatThread turns={[t1, t2]} onOpen={onOpen} onPanel={onPanel} />);
    expect(onOpen).not.toHaveBeenCalled();
    const [b1, b2] = q(c, '[data-testid="genie-turn-open"]');
    act(() => b1.click()); expect(onOpen).toHaveBeenCalledWith({ tab: "tong-quan", ticker: "VPL" });
    act(() => b2.click()); expect(onPanel).toHaveBeenCalledWith("wishes");
  });
});
