// T-198: giọng đọc Chirp 3: HD sau cờ genieTts. Tắt → giọng trình duyệt đọc NGUYÊN VĂN như main, không gọi Gateway.
// Bật → gửi lời đã soạn cho tai (mã đánh vần, dấu % thành chữ) tới /api/genie/tts; Gateway lỗi → quay về giọng trình duyệt.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const F = { genieTts: false };
const ANSWER = { version: 1, intent: "TICKER", text: "FPT đang trong danh mục (-2,4%).\n- Mức dừng 118.000", focus: null, sources: [], genieState: "speaking" };
const askGenie = vi.fn(async () => ANSWER);
const fetchGenieTts = vi.fn(async (_t: string, _s: AbortSignal) => new Blob(["mp3"]));
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ genieChatV2: false, genieVoice: false, brainScholar: false, brainInbox: false, brainRulebook: false, brainSelfImprove: false, brainStudy: false, journal: false, genieAurora: false, genieTts: F.genieTts }) }));
vi.mock("../api", () => ({ askGenie: (...a: unknown[]) => askGenie(...(a as [])), newConversationId: () => "c1", useGenieLedger: () => ({ data: null }), useGenieMood: () => ({ data: null }) }));
vi.mock("../ttsApi", () => ({ fetchGenieTts: (t: string, s: AbortSignal) => fetchGenieTts(t, s) }));
vi.mock("../../../lib/TabNavigationContext", () => ({ useTabNavigation: () => () => {} }));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ focusTickerInScanner: () => {} }) }));
vi.mock("../../../services/api", () => ({ currentUser: () => null }));
vi.mock("./scene", () => ({ GenieScene: class { constructor() { throw new Error("no canvas in test"); } } }));

import GenieStage from "./GenieStage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(ui); }); return c; };
const spoken: string[] = [];
const played: string[] = [];

beforeEach(() => {
  localStorage.clear(); localStorage.setItem("gq:genie:prefs", JSON.stringify({ muted: false }));
  spoken.length = 0; played.length = 0; askGenie.mockClear(); fetchGenieTts.mockClear();
  fetchGenieTts.mockImplementation(async () => new Blob(["mp3"]));
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} };
  (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = class { text: string; lang = ""; rate = 1; pitch = 1; voice = null; onend: null | (() => void) = null; onerror = null; onboundary = null; constructor(t: string) { this.text = t; } };
  Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: (u: { text: string }) => spoken.push(u.text), cancel: () => {}, getVoices: () => [] } });
  // Phần tử audio giả: ghi lại lần phát, không bao giờ "ended" (đủ để kiểm đường đi).
  (globalThis as { Audio?: unknown }).Audio = class { src = ""; onended = null; onerror = null; play() { played.push(this.src); return Promise.resolve(); } pause() {} };
  URL.createObjectURL ??= (() => "blob:x") as never;
  URL.revokeObjectURL ??= (() => {}) as never;
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const ask = async (c: HTMLElement) => {
  const btn = [...c.querySelectorAll<HTMLButtonElement>(".genie-hints button")].find((b) => b.textContent === "Thị trường hôm nay?")!;
  await act(async () => { btn.click(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
};

describe("GenieStage × FEATURE_GENIE_TTS", () => {
  it("cờ tắt: giọng trình duyệt đọc nguyên văn câu trả lời, không gọi Gateway giọng đọc (y như main)", async () => {
    F.genieTts = false;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    await ask(c);
    expect(askGenie).toHaveBeenCalled();
    expect(spoken).toContain(ANSWER.text);
    expect(fetchGenieTts).not.toHaveBeenCalled();
  });

  it("cờ bật: gửi lời đã soạn cho tai (đánh vần mã, '(-2,4%)' → 'giảm … phần trăm', chỉ đọc kết luận) và phát MP3, không dùng giọng trình duyệt", async () => {
    F.genieTts = true;
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    await ask(c);
    const texts = fetchGenieTts.mock.calls.map((x) => x[0]);
    expect(texts.join(" ")).toContain("ép pê tê đang trong danh mục, giảm 2,4 phần trăm.");
    expect(texts.join(" ")).toContain("Chi tiết tôi để trên màn hình.");
    expect(texts.join(" ")).not.toContain("118.000");
    expect(played.length).toBeGreaterThan(0);
    expect(spoken).not.toContain(ANSWER.text);
  });

  it("cờ bật nhưng Gateway lỗi trước khi phát → quay về giọng trình duyệt đọc câu trả lời", async () => {
    F.genieTts = true;
    fetchGenieTts.mockImplementation(async () => { throw new Error("tts 503"); });
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    await ask(c);
    expect(fetchGenieTts).toHaveBeenCalled();
    expect(spoken).toContain(ANSWER.text);
  });

  it("cờ bật nhưng đang tắt tiếng → không gọi Gateway, không đọc", async () => {
    F.genieTts = true;
    localStorage.setItem("gq:genie:prefs", JSON.stringify({ muted: true }));
    const c = render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />);
    await ask(c);
    expect(fetchGenieTts).not.toHaveBeenCalled();
    expect(spoken).toEqual([]);
  });
});
