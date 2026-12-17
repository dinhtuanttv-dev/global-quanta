// A5 (docs/than-den/07 C9–C11, R50): cảnh báo trên thẻ, so sánh 2 thẻ ghim, gợi ý hỏi tiếp — giao diện.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardAlert } from "./CardAlert";
import { ChatThread, type ThreadExtras } from "./ChatThread";
import { addTurn, settleTurn, type Turn } from "../core/thread";
import { togglePin, type TickerCard } from "../core/compare";
import type { AskAnswer } from "../core/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(ui); }); return c; };
const rerender = (ui: ReactElement) => act(() => { root!.render(ui); });
const $ = (c: HTMLElement, id: string) => c.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = (el: HTMLElement | null) => { expect(el).not.toBeNull(); act(() => { el!.click(); }); };
const type = (el: HTMLElement | null, v: string) => {
  expect(el).not.toBeNull();
  const input = el as HTMLInputElement;
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, v); input.dispatchEvent(new Event("input", { bubbles: true })); });
};
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("CardAlert (C10)", () => {
  it("chưa đăng nhập: nút tắt kèm lý do", () => {
    const c = render(<CardAlert ticker="VPL" close={96_200} asOf="2026-12-16" loggedIn={false} save={vi.fn()} />);
    expect(($(c, "genie-alert-VPL") as HTMLButtonElement).disabled).toBe(true);
    expect($(c, "genie-alert-why-VPL")?.textContent).toContain("Cần đăng nhập");
  });

  it("gõ mức -> Xem trước -> Xác nhận mới lưu (đúng điều kiện đóng cửa); báo đã đặt", async () => {
    const save = vi.fn(async () => "server" as const);
    const c = render(<CardAlert ticker="VPL" close={96_200} asOf="2026-12-16" loggedIn save={save} />);
    click($(c, "genie-alert-VPL"));
    expect(($(c, "genie-alert-next-VPL") as HTMLButtonElement).disabled).toBe(true);
    type($(c, "genie-alert-price-VPL"), "962000");
    expect($(c, "genie-alert-err-VPL")?.textContent).toContain("quá xa");
    type($(c, "genie-alert-price-VPL"), "100.000");
    click($(c, "genie-alert-next-VPL"));
    expect($(c, "genie-alert-preview-VPL")?.textContent).toContain("đóng cửa ≥ 100.000 đ");
    expect(save).not.toHaveBeenCalled();
    await act(async () => { $(c, "genie-alert-confirm-VPL")!.click(); });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ symbol: "VPL", condition: { type: "level", price: 100_000, side: "above", close: true } }));
    expect($(c, "genie-alert-done-VPL")?.textContent).toContain("Đã đặt");
    expect($(c, "genie-alert-done-VPL")?.getAttribute("data-ok")).toBe("true");
  });

  it("trùng / lỗi: báo bằng chữ, không nói là đã đặt", async () => {
    const save = vi.fn(async () => "duplicate" as const);
    const c = render(<CardAlert ticker="VPL" close={96_200} asOf="2026-12-16" loggedIn save={save} />);
    click($(c, "genie-alert-VPL"));
    type($(c, "genie-alert-price-VPL"), "90000");
    click($(c, "genie-alert-next-VPL"));
    await act(async () => { $(c, "genie-alert-confirm-VPL")!.click(); });
    expect($(c, "genie-alert-done-VPL")?.textContent).toContain("đã có");
    expect($(c, "genie-alert-done-VPL")?.getAttribute("data-ok")).toBe("false");
  });
});

const card = (ticker: string, asOf = "2026-12-16"): TickerCard => ({
  kind: "ticker", version: "genie-card-1", ticker, asOf, sessionsBehind: 0, placeVi: "Danh mục Elite HL", close: 100_000,
  rows: [{ id: "hl", labelVi: "Elite HL", valueVi: `Hạng ${ticker === "FPT" ? 1 : 2}`, evidence: "exploratory" }],
  risk: null, sources: [{ id: "elite-decision", labelVi: "Elite HL", asOf }], focus: { ticker },
});
const ans = (c: TickerCard): AskAnswer => ({ version: "ASK-v1", intent: "TICKER", text: `${c.ticker} …`, focus: { ticker: c.ticker }, sources: [], genieState: "speaking", cards: [c] });
const turnsOf = (...cs: TickerCard[]): Turn[] => cs.reduce<Turn[]>((l, c, i) => settleTurn(addTurn(l, i + 1, `${c.ticker} thế nào?`), i + 1, { answer: ans(c) }), []);

function Harness({ turns, onFollowUp = () => {} }: { turns: Turn[]; onFollowUp?: (q: string) => void }) {
  return <Live turns={turns} onFollowUp={onFollowUp} />;
}
let pinsState: TickerCard[] = [];
function Live({ turns, onFollowUp }: { turns: Turn[]; onFollowUp: (q: string) => void }) {
  const extras: ThreadExtras = { pins: pinsState, onPin: (c) => { pinsState = togglePin(pinsState, c); rerender(<Harness turns={turns} onFollowUp={onFollowUp} />); }, followUps: ["Thị trường hôm nay?"], onFollowUp };
  return <ChatThread turns={turns} onOpen={() => {}} onPanel={() => {}} extras={extras} />;
}

describe("ChatThread + A5 (C9, C11, R50)", () => {
  afterEach(() => { pinsState = []; });

  it("ghim 2 thẻ cùng phiên -> bảng so cùng trường; mã thứ ba bị tắt kèm lý do; bỏ ghim được", () => {
    const c = render(<Harness turns={turnsOf(card("FPT"), card("VPL"), card("HPG"))} />);
    expect($(c, "genie-compare")).toBeNull();
    click($(c, "genie-pin-FPT"));
    expect($(c, "genie-compare")?.getAttribute("data-state")).toBe("one");
    click($(c, "genie-pin-VPL"));
    const cmp = $(c, "genie-compare");
    expect(cmp?.getAttribute("data-state")).toBe("ok");
    const t = cmp?.textContent ?? "";
    expect(t).toContain("Hạng 1"); expect(t).toContain("Hạng 2"); expect(t).toContain("THĂM DÒ"); expect(t).toContain("Không xếp hạng");
    expect(($(c, "genie-pin-HPG") as HTMLButtonElement).disabled).toBe(true);
    click($(c, "genie-unpin-FPT"));
    expect($(c, "genie-compare")?.getAttribute("data-state")).toBe("one");
    expect(($(c, "genie-pin-HPG") as HTMLButtonElement).disabled).toBe(false);
  });

  it("khác phiên -> không có bảng, nói rõ lý do", () => {
    const c = render(<Harness turns={turnsOf(card("FPT", "2026-12-15"), card("VPL"))} />);
    click($(c, "genie-pin-FPT")); click($(c, "genie-pin-VPL"));
    expect($(c, "genie-compare")?.getAttribute("data-state")).toBe("blocked");
    expect($(c, "genie-compare-why")?.textContent).toContain("khác phiên");
    expect(c.querySelector(".gn-cmp-table")).toBeNull();
  });

  it("gợi ý hỏi tiếp chỉ ở lượt cuối; bấm chỉ gọi điền ô hỏi", () => {
    const onFollowUp = vi.fn();
    const c = render(<Harness turns={turnsOf(card("FPT"), card("VPL"))} onFollowUp={onFollowUp} />);
    expect(c.querySelectorAll('[data-testid="genie-follow-ups"]')).toHaveLength(1);
    const turns = c.querySelectorAll('[data-testid="genie-turn"]');
    expect(turns[1].querySelector('[data-testid="genie-follow-ups"]')).not.toBeNull();
    click($(c, "genie-follow-up"));
    expect(onFollowUp).toHaveBeenCalledWith("Thị trường hôm nay?");
  });

  it("không truyền extras (A3) -> không có công cụ thẻ, không so sánh, không gợi ý", () => {
    const c = render(<ChatThread turns={turnsOf(card("FPT"))} onOpen={() => {}} onPanel={() => {}} />);
    expect($(c, "genie-pin-FPT")).toBeNull();
    expect($(c, "genie-alert-FPT")).toBeNull();
    expect($(c, "genie-follow-ups")).toBeNull();
  });
});
