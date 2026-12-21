// T-106 (docs/than-den/08 mục 11): giao diện hỏi sách trong AI Thần đèn — nguồn hai loại của bậc D (Obsidian / tab), chữ hiện dần, bậc + model,
// "Kiến thức chờ duyệt" (Duyệt / Sửa / Bỏ hai bước, 403 cho người không phải chủ). Bậc khác và cờ tắt y như cũ.
import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AskAnswer } from "../core/types";
import { obsidianUrl, sourceItems, readVault, saveVault, DEFAULT_VAULT, VAULT_KEY, tierModelVi } from "../core/sources";
import { addTurn, settleTurn } from "../core/thread";
import { parseMarketFeatures, FEATURES_DEFAULT } from "../../../hooks/useMarketFeatures";

const api = vi.hoisted(() => ({ listPendingCards: vi.fn(), approveCard: vi.fn(), editCard: vi.fn(), rejectCard: vi.fn() }));
vi.mock("../../../lib/obsidian/brainKnowledgeApi", async (orig) => ({ ...(await orig<object>()), ...api }));
import { ChatThread } from "./ChatThread";
import { KnowledgeReview } from "./KnowledgeReview";
import { RevealText } from "./RevealText";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); act(() => { createRoot(c).render(ui); }); return c; };
const q = (c: HTMLElement, sel: string) => [...c.querySelectorAll<HTMLElement>(sel)];
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

const D: AskAnswer = { version: "ASK-v1", intent: "BRAIN", tier: "D", model: "gemini-test", dropped: 0, genieState: "speaking", focus: { tab: "quyet-dinh" },
  text: "Theo sách Wyckoff VSA, trang 41, pha tích luỹ có 5 pha [1]. Hôm nay VPL hạng 2 [2].",
  sources: [
    { n: 1, kind: "note", id: "brain:60-Tai-lieu/2026/Wyckoff VSA (abc123).md", path: "60-Tai-lieu/2026/Wyckoff VSA (abc123).md", heading: "Trang 41", page: 41, evidence: "MÔ TẢ", labelVi: "Wyckoff VSA, trang 41", asOf: "2026-12-20" },
    { n: 2, kind: "tab", id: "tool:elite_ticker", tool: "elite_ticker", tab: "quyet-dinh", labelVi: "Tab Quyết định · elite_ticker", asOf: "2026-12-21" },
  ] };

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ""; });

describe("core/sources", () => {
  it("obsidian:// mở đúng ghi chú dưới Global Quanta/, bỏ đuôi .md, mã hoá dấu cách / dấu tiếng Việt; đường dẫn lạ → không liên kết", () => {
    expect(obsidianUrl("global-quanta-brain", "60-Tai-lieu/2026/Wyckoff VSA (abc123).md"))
      .toBe(`obsidian://open?vault=global-quanta-brain&file=${encodeURIComponent("Global Quanta/60-Tai-lieu/2026/Wyckoff VSA (abc123)")}`);
    expect(obsidianUrl("Kho của tôi", "Global Quanta/85-Kien-thuc/Sách/Spring.md")).toContain("vault=Kho%20c%E1%BB%A7a%20t%C3%B4i");
    for (const bad of ["../x.md", "/abs.md", "10-Ma/VPL.txt", "", null]) expect(obsidianUrl("v", bad)).toBeNull();
  });
  it("nguồn hai loại: ghi chú có liên kết Obsidian + nhãn bằng chứng / ngày; tab mang tên tab; nguồn bản cũ vẫn hiện, không liên kết", () => {
    const it2 = sourceItems(D.sources, "v");
    expect(it2.map((s) => [s.n, s.kind, s.book, Boolean(s.href), s.tab])).toEqual([[1, "note", true, true, null], [2, "tab", false, false, "quyet-dinh"]]);
    expect(it2[0].metaVi).toBe("MÔ TẢ, dữ liệu 20/12"); expect(it2[1].labelVi).toBe("Tab Quyết định · elite_ticker");
    expect(sourceItems([{ id: "a", labelVi: "Elite HL", asOf: null }], "v")[0]).toMatchObject({ n: 1, kind: "note", href: null });
  });
  it("tên kho Obsidian lưu ở máy; trống → mặc định; bậc D ghi bậc + model bằng chữ", () => {
    expect(readVault()).toBe(DEFAULT_VAULT);
    expect(saveVault("  Kho sách ")).toBe("Kho sách"); expect(localStorage.getItem(VAULT_KEY)).toBe("Kho sách"); expect(readVault()).toBe("Kho sách");
    expect(saveVault("")).toBe(DEFAULT_VAULT); expect(localStorage.getItem(VAULT_KEY)).toBeNull();
    expect(tierModelVi("D", "gemini-test")).toBe("Bậc D · gemini-test"); expect(tierModelVi("C", "x")).toBeNull();
  });
  it("công tắc: brainAssist / brainScholar mặc định tắt, chỉ bật khi Gateway trả đúng true", () => {
    expect(FEATURES_DEFAULT.brainAssist).toBe(false); expect(FEATURES_DEFAULT.brainScholar).toBe(false);
    expect(parseMarketFeatures({ brainAssist: true, brainScholar: "1" })).toMatchObject({ brainAssist: true, brainScholar: false });
  });
});

describe("ChatThread bậc D", () => {
  const turnsOf = (a: AskAnswer) => settleTurn(addTurn([], 1, "Theo sách, pha tích luỹ có mấy pha?"), 1, { answer: a });
  it("nguồn đánh số: ghi chú sách mở bằng Obsidian, tab mở khi bấm (không tự dẫn đường); bậc + model; câu đủ cho trình đọc màn hình", () => {
    const onOpen = vi.fn();
    const c = render(<ChatThread turns={turnsOf(D)} onOpen={onOpen} onPanel={() => {}} reduced />);
    expect(q(c, '[data-testid="genie-source"]').map((x) => x.textContent?.replace(/\s+/g, " ").trim())).toEqual(["[1]Wyckoff VSA, trang 41 MÔ TẢ, dữ liệu 20/12", "[2]Tab Quyết định · elite_ticker dữ liệu 21/12"]);
    const link = q(c, '[data-testid="genie-source-note"]')[0] as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe(obsidianUrl(DEFAULT_VAULT, "60-Tai-lieu/2026/Wyckoff VSA (abc123).md"));
    expect(onOpen).not.toHaveBeenCalled();
    act(() => q(c, '[data-testid="genie-source-tab"]')[0].click());
    expect(onOpen).toHaveBeenCalledWith({ tab: "quyet-dinh" });
    expect(q(c, '[data-testid="genie-turn-model"]')[0].textContent).toBe("Bậc D · gemini-test");
    expect(q(c, '[data-testid="genie-turn-tier"]')[0].textContent).toBe("Cách trả lời: Trợ lý chủ dự án, đã đối chiếu số với nguồn");
    expect(q(c, '[data-testid="genie-reveal"] .sr-only')[0].textContent).toBe(D.text);
    expect(q(c, '[data-testid="genie-reveal"]')[0].dataset.done).toBe("true");
  });
  it("đổi tên kho Obsidian một lần: liên kết dùng tên mới", () => {
    const c = render(<ChatThread turns={turnsOf(D)} onOpen={() => {}} onPanel={() => {}} reduced />);
    act(() => q(c, '[data-testid="genie-vault-edit"]')[0].click());
    const input = q(c, '[data-testid="genie-vault-input"]')[0] as HTMLInputElement;
    act(() => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!; set.call(input, "Kho sach"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    act(() => q(c, '[data-testid="genie-vault-save"]')[0].click());
    expect((q(c, '[data-testid="genie-source-note"]')[0] as HTMLAnchorElement).getAttribute("href")).toContain("vault=Kho%20sach");
    expect(localStorage.getItem(VAULT_KEY)).toBe("Kho sach");
  });
  it("chữ hiện dần khi không giảm chuyển động, rồi đủ câu", () => {
    vi.useFakeTimers();
    const c = render(<RevealText text={D.text} />);
    const vis = () => q(c, '[data-testid="genie-reveal"] [aria-hidden]')[0].textContent ?? "";
    expect(vis()).toBe("");
    act(() => { vi.advanceTimersByTime(400); });
    expect(vis().length).toBeGreaterThan(0); expect(vis().length).toBeLessThan(D.text.length);
    act(() => { vi.advanceTimersByTime(3000); });
    expect(vis()).toBe(D.text); expect(q(c, '[data-testid="genie-reveal"]')[0].dataset.done).toBe("true");
  });
  it("bậc C: không có danh sách nguồn hai loại, không chữ hiện dần (y như A3)", () => {
    const c = render(<ChatThread turns={turnsOf({ ...D, tier: "C", model: undefined })} onOpen={() => {}} onPanel={() => {}} />);
    expect(q(c, '[data-testid="genie-sources"]')).toHaveLength(0); expect(q(c, '[data-testid="genie-reveal"]')).toHaveLength(0);
    expect(q(c, ".gn-a-text")[0].textContent).toBe(D.text);
  });
});

describe("KnowledgeReview", () => {
  const CARD = (k: number) => ({ path: `85-Kien-thuc/_cho-duyet/Sách thử/Thẻ ${k}.md`, book: "Sách thử", concept: `Thẻ ${k}`, kind: "dinh-nghia" as const, statement: `Nội dung ${k}.`, conditions: null, pages: [k, k + 1], status: "cho-duyet", createdAt: "2026-12-21" });
  it("liệt kê thẻ (sách, trang, loại); Duyệt bỏ thẻ khỏi hàng; Bỏ cần bấm hai lần; Sửa lưu và giữ thẻ ở hàng chờ", async () => {
    api.listPendingCards.mockResolvedValue({ cards: [CARD(1), CARD(2), CARD(3)] });
    api.approveCard.mockResolvedValue({}); api.rejectCard.mockResolvedValue({ removed: true });
    api.editCard.mockImplementation(async (_p: string, e: { concept: string; statement: string }) => ({ ...CARD(3), ...e }));
    const c = render(<KnowledgeReview />);
    await flush();
    expect(q(c, '[data-testid="genie-knowledge-card"]')).toHaveLength(3);
    expect(q(c, ".gn-know-meta")[0].textContent).toBe("Sách thử · trang 1–2 · Định nghĩa");
    await act(async () => { q(c, '[data-testid="genie-knowledge-approve"]')[0].click(); });
    expect(api.approveCard).toHaveBeenCalledWith(CARD(1).path);
    expect(q(c, '[data-testid="genie-knowledge-card"]')).toHaveLength(2);
    act(() => q(c, '[data-testid="genie-knowledge-reject"]')[0].click());
    expect(api.rejectCard).not.toHaveBeenCalled();
    await act(async () => { q(c, '[data-testid="genie-knowledge-reject-confirm"]')[0].click(); });
    expect(api.rejectCard).toHaveBeenCalledWith(CARD(2).path);
    act(() => q(c, '[data-testid="genie-knowledge-edit"]')[0].click());
    const ta = q(c, '[data-testid="genie-knowledge-statement"]')[0] as HTMLTextAreaElement;
    act(() => { const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!; set.call(ta, "Nội dung đã sửa."); ta.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => { q(c, '[data-testid="genie-knowledge-save"]')[0].click(); });
    expect(api.editCard).toHaveBeenCalledWith(CARD(3).path, { concept: "Thẻ 3", statement: "Nội dung đã sửa." });
    expect(q(c, ".gn-know-text")[0].textContent).toBe("Nội dung đã sửa.");
    expect(q(c, '[data-testid="genie-knowledge-note"]')[0].textContent).toBe("Đã sửa, thẻ vẫn chờ duyệt.");
  });
  it("không phải chủ dự án (403) → nói rõ, không có thẻ; hàng trống → nói rõ", async () => {
    api.listPendingCards.mockRejectedValueOnce(Object.assign(new Error("x"), { status: 403 }));
    const c = render(<KnowledgeReview />);
    await flush();
    expect(q(c, '[data-testid="genie-knowledge-error"]')[0].textContent).toBe("Chỉ chủ dự án xem và duyệt được thẻ kiến thức.");
    api.listPendingCards.mockResolvedValueOnce({ cards: [] });
    const c2 = render(<KnowledgeReview />);
    await flush();
    expect(q(c2, '[data-testid="genie-knowledge-empty"]')).toHaveLength(1);
  });
});
