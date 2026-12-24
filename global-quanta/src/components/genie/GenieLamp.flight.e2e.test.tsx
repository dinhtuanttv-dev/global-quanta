// T-222: ghép thật — đèn + hook + bộ chạy đường bay + sân khấu + máy trạng thái (chỉ giả dữ liệu và canvas). Đồng hồ thật nên mất vài giây.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ genieFlight: true }) }));
vi.mock("../../hooks/useTopbar", () => ({ useTopbar: () => ({ data: null }) }));
vi.mock("./api", () => ({ useGenieWishes: () => ({ data: null }), isNewWishes: () => false, SEEN_KEY: "seen", askGenie: vi.fn(), newConversationId: () => "c1", useGenieLedger: () => ({ data: null }), useGenieMood: () => ({ data: null }) }));
vi.mock("../../lib/TabNavigationContext", () => ({ useTabNavigation: () => () => {} }));
vi.mock("../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ focusTickerInScanner: () => {} }) }));
vi.mock("../../services/api", () => ({ currentUser: () => null }));

import GenieLamp from "./GenieLamp";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const $ = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const until = async (ok: () => boolean, ms = 6000) => { for (let t = 0; t < ms && !ok(); t += 50) await wait(50); expect(ok()).toBe(true); };
const phase = () => $("genie-lamp")!.dataset.flight;
const tap = () => act(() => { $("genie-lamp")!.click(); });

beforeEach(() => {
  localStorage.clear(); vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} };
  const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(<GenieLamp />); });
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("một vòng đủ: bay ra, gõ dở câu hỏi, thu rồi gọi lại giữa chừng (câu hỏi còn nguyên), Esc thu hẳn, tiêu điểm về đèn", async () => {
  tap(); await until(() => $("genie-stage") != null); expect($("genie-flight")).not.toBeNull();
  await until(() => phase() === "open"); expect($("genie-flight")).toBeNull();
  const input = $("genie-input") as HTMLInputElement, panel = document.querySelector<HTMLElement>(".genie-stage")!;
  expect($("genie-stage")!.style.visibility).toBe(""); expect(panel.style.transform).toBe(""); expect(document.activeElement).toBe(input);
  act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "FPT thế nào?"); input.dispatchEvent(new Event("input", { bubbles: true })); });

  tap(); await wait(400); expect(phase()).toBe("closing"); expect(panel.dataset.state).toBe("returning");
  tap(); await until(() => phase() === "open"); expect($("genie-input")).toBe(input); expect(input.value).toBe("FPT thế nào?"); expect(panel.dataset.state).not.toBe("returning");

  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })); });
  await until(() => phase() === "landed"); expect($("genie-stage")).toBeNull(); expect($("genie-flight")).toBeNull();
  await until(() => document.activeElement === $("genie-lamp"));
}, 20_000);
