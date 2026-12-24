// T-222: sân khấu nhận prop flight. Không có prop -> không dấu vết. Có prop -> bấm đèn (open đổi) khép / đánh thức máy trạng thái, Esc và X báo onReturning,
// câu đang gõ trong ô hỏi còn nguyên khi đảo chiều.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StageFlight } from "../useFlight";

vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({}) }));
vi.mock("../api", () => ({ askGenie: vi.fn(), newConversationId: () => "c1", useGenieLedger: () => ({ data: null }), useGenieMood: () => ({ data: null }) }));
vi.mock("../../../lib/TabNavigationContext", () => ({ useTabNavigation: () => () => {} }));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ focusTickerInScanner: () => {} }) }));
vi.mock("../../../services/api", () => ({ currentUser: () => null }));
vi.mock("./scene", () => ({ GenieScene: class { constructor() { throw new Error("no canvas in test"); } } }));

import GenieStage from "./GenieStage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const show = (ui: ReactElement) => { if (!root) { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); } act(() => { root!.render(ui); }); };
const $ = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const state = () => document.querySelector<HTMLElement>(".genie-stage")!.dataset.state;
const flight = (open: boolean, onReturning = vi.fn()): StageFlight => ({ open, settled: Promise.resolve(), attach: () => {}, onReturning, onTint: () => {} });

beforeEach(() => {
  localStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} };
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("GenieStage × đường bay", () => {
  it("không có prop flight: không data-flight", () => {
    show(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    expect($("genie-stage")!.hasAttribute("data-flight")).toBe(false); expect(state()).toBe("summoning");
  });
  it("bấm đèn thu rồi gọi lại giữa chừng: returning -> summoning, câu đang gõ còn nguyên", () => {
    const back = vi.fn(); show(<GenieStage onClose={() => {}} wishes={null} topbar={null} flight={flight(true, back)} />);
    const input = $("genie-input") as HTMLInputElement;
    act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "FPT thế nào?"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    show(<GenieStage onClose={() => {}} wishes={null} topbar={null} flight={flight(false, back)} />); expect(state()).toBe("returning");
    show(<GenieStage onClose={() => {}} wishes={null} topbar={null} flight={flight(true, back)} />); expect(state()).toBe("summoning");
    expect(($("genie-input") as HTMLInputElement).value).toBe("FPT thế nào?");
  });
  it("Esc và nút X: báo onReturning để cùng bay về đèn", () => {
    for (const leave of [() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })), () => $("genie-close")!.click()]) {
      const back = vi.fn(); show(<GenieStage onClose={() => {}} wishes={null} topbar={null} flight={flight(true, back)} />);
      expect(back).not.toHaveBeenCalled(); act(() => { leave(); }); expect(back).toHaveBeenCalled();
      act(() => root?.unmount()); root = null; document.body.innerHTML = "";
    }
  });
});
