// T-197: sân khấu AI Thần đèn với cờ genieAurora tắt / bật. Tắt -> y như main (không nút ngọc, không data-aurora).
// Bật -> mọi nút cũ của thanh vẫn còn, thêm nút ngọc; viên kính mở / Esc chỉ thu gọn viên kính.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const F = { genieAurora: false };
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ genieChatV2: false, genieVoice: false, brainScholar: false, brainInbox: false, brainRulebook: false, brainSelfImprove: false, brainStudy: false, journal: false, genieAurora: F.genieAurora }) }));
vi.mock("../api", () => ({ askGenie: vi.fn(), newConversationId: () => "c1", useGenieLedger: () => ({ data: null }), useGenieMood: () => ({ data: null }) }));
vi.mock("../../../lib/TabNavigationContext", () => ({ useTabNavigation: () => () => {} }));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ focusTickerInScanner: () => {} }) }));
vi.mock("../../../services/api", () => ({ currentUser: () => null }));
vi.mock("./scene", () => ({ GenieScene: class { constructor() { throw new Error("no canvas in test"); } } }));
// Không tải mã thật của Zalo trong test: giả "đã tải", Zalo không chèn khung (trạng thái dừng ở loading).
vi.mock("../core/aurora", async (orig) => ({ ...(await orig<typeof import("../core/aurora")>()), loadZaloSdk: () => new Promise<boolean>(() => {}) }));

import GenieStage from "./GenieStage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const hd = (window as unknown as { happyDOM?: { settings: { disableIframePageLoading: boolean } } }).happyDOM;
if (hd) hd.settings.disableIframePageLoading = true;
let root: Root | null = null;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(ui); }); return c; };
const $ = (c: ParentNode, id: string) => c.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const OLD_HEAD = ["genie-mood-btn", "genie-ledger-btn", "genie-sound-btn", "genie-close"];
const headLabels = (c: HTMLElement) => [...c.querySelectorAll(".genie-head .genie-btn")].map((b) => b.getAttribute("aria-label") ?? b.textContent);

beforeEach(() => {
  localStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} };
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("GenieStage × FEATURE_GENIE_AURORA", () => {
  it("cờ tắt: không nút ngọc, không viên kính, không data-aurora; thanh cũ đủ nút", () => {
    F.genieAurora = false;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    expect($(c, "genie-aurora-gem")).toBeNull();
    expect($(c, "genie-aurora")).toBeNull();
    expect($(c, "genie-stage")!.querySelector(".genie-stage")!.hasAttribute("data-aurora")).toBe(false);
    for (const id of OLD_HEAD) expect($(c, id)).not.toBeNull();
  });

  it("cờ bật: thanh cũ GIỐNG HỆT khi tắt + nút ngọc; bấm ngọc mở viên kính, bấm lại thu gọn", () => {
    F.genieAurora = false;
    const off = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    const before = headLabels(off);
    act(() => root?.unmount()); document.body.innerHTML = "";
    F.genieAurora = true;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    expect(headLabels(c)).toEqual(before);
    expect($(c, "genie-stage")!.querySelector(".genie-stage")!.getAttribute("data-aurora")).toBe("on");
    expect($(c, "genie-aurora")).toBeNull();
    act(() => { $(c, "genie-aurora-gem")!.click(); });
    expect($(c, "genie-aurora")).not.toBeNull();
    for (const id of OLD_HEAD) expect($(c, id)).not.toBeNull();
    act(() => { $(c, "genie-aurora-gem")!.click(); });
    expect($(c, "genie-aurora")).toBeNull();
  });

  it("lối tắt trong viên kính bật đúng panel cũ (nút ở thanh trên sáng theo)", () => {
    F.genieAurora = true;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    act(() => { $(c, "genie-aurora-gem")!.click(); });
    act(() => { $(c, "genie-aurora-mood")!.click(); });
    expect($(c, "genie-mood-btn")!.getAttribute("aria-pressed")).toBe("true");
    act(() => { $(c, "genie-aurora-mood")!.click(); });
    expect($(c, "genie-mood-btn")!.getAttribute("aria-pressed")).toBe("false");
  });

  it("Esc khi viên kính mở: chỉ thu gọn viên kính, KHÔNG đóng Thần đèn", () => {
    F.genieAurora = true;
    const onClose = vi.fn();
    const c = render(<GenieStage onClose={onClose} wishes={null} topbar={null} />);
    act(() => { $(c, "genie-aurora-gem")!.click(); });
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect($(c, "genie-aurora")).toBeNull();
    expect($(c, "genie-aurora-gem")!.getAttribute("aria-expanded")).toBe("false");
  });

  it("phím V mở viên kính, nhưng gõ chữ v trong ô hỏi thì không", () => {
    F.genieAurora = true;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    const input = $(c, "genie-input")!;
    act(() => { input.dispatchEvent(new KeyboardEvent("keydown", { key: "v", bubbles: true })); });
    expect($(c, "genie-aurora")).toBeNull();
    act(() => { document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "v", bubbles: true })); });
    expect($(c, "genie-aurora")).not.toBeNull();
  });

  it("Thu nhỏ góc: viên kính thu gọn, TV phát ở góc, ngọc có chấm đỏ; tắt TV thì hết", () => {
    F.genieAurora = true;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    act(() => { $(c, "genie-aurora-gem")!.click(); });
    act(() => { $(c, "genie-aurora-pip-cover")!.click(); });
    expect($(c, "genie-aurora")).toBeNull();
    expect($(c, "genie-aurora-pipbox")).not.toBeNull();
    expect($(c, "genie-aurora-live")).not.toBeNull();
    act(() => { $(c, "genie-aurora-pip-close")!.click(); });
    expect($(c, "genie-aurora-pipbox")).toBeNull();
    expect($(c, "genie-aurora-live")).toBeNull();
  });

  it("Zalo · Chat ngay tại đây: gắn khung chat Zalo OA vào trang; đóng khung hoặc đóng viên kính vẫn giữ / gỡ đúng", () => {
    F.genieAurora = true;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    expect(document.querySelector(".zalo-chat-widget")).toBeNull();
    act(() => { $(c, "genie-aurora-gem")!.click(); });
    act(() => { $(c, "genie-aurora-zalo")!.click(); });
    act(() => { $(c, "genie-aurora-zalo-embed")!.click(); });
    const w = document.querySelector<HTMLElement>(".zalo-chat-widget");
    expect(w).not.toBeNull();
    expect(w!.getAttribute("data-oaid")).toBe("4010132723232997194");
    expect($(c, "genie-aurora-zalo-status")!.getAttribute("data-status")).toBe("loading");
    // thu gọn viên kính: khung chat vẫn ở góc (đang chat dở)
    act(() => { $(c, "genie-aurora-collapse")!.click(); });
    expect(document.querySelector(".zalo-chat-widget")).not.toBeNull();
    // mở lại, đóng khung chat -> gỡ hẳn
    act(() => { $(c, "genie-aurora-gem")!.click(); });
    act(() => { $(c, "genie-aurora-zalo")!.click(); });
    act(() => { $(c, "genie-aurora-zalo-embed-close")!.click(); });
    expect(document.querySelector(".zalo-chat-widget")).toBeNull();
  });
});
