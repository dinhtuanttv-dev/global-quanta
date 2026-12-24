// T-229 F3 — sân khấu chuyển cờ genieFigure xuống cảnh. Cờ tắt / Gateway không báo -> setFigure(false), cảnh như main.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const feats = vi.hoisted(() => ({ value: {} as Record<string, boolean> }));
const calls = vi.hoisted(() => ({ setFigure: [] as boolean[] }));
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => feats.value }));
vi.mock("../api", () => ({ askGenie: vi.fn(), newConversationId: () => "c1", useGenieLedger: () => ({ data: null }), useGenieMood: () => ({ data: null }) }));
vi.mock("../../../lib/TabNavigationContext", () => ({ useTabNavigation: () => () => {} }));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ focusTickerInScanner: () => {} }) }));
vi.mock("../../../services/api", () => ({ currentUser: () => null }));
vi.mock("./glSmoke", () => ({ GlSmoke: class { constructor() { throw new Error("no webgl in test"); } } }));
vi.mock("./scene", () => ({
  GenieScene: class {
    constructor() {
      return new Proxy(this, { get: (_t, k) => (k === "renderer" ? "2d" : k === "fps" ? 60 : k === "setFigure" ? (on: boolean) => { calls.setFigure.push(on); } : k === "anchor" ? () => ({ x: 0, y: 0 }) : () => undefined) });
    }
  },
}));

import GenieStage from "./GenieStage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
beforeEach(() => {
  calls.setFigure.length = 0; localStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} };
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const show = () => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(<GenieStage onClose={() => {}} wishes={null} topbar={null} />); }); };

describe("GenieStage × FEATURE_GENIE_FIGURE", () => {
  it("Gateway không báo cờ: cảnh nhận setFigure(false) — như main", () => {
    feats.value = {}; show();
    expect(calls.setFigure.length).toBeGreaterThan(0); expect(calls.setFigure.every((v) => v === false)).toBe(true);
  });
  it("genieFigure = true: cảnh nhận setFigure(true)", () => {
    feats.value = { genieFigure: true }; show();
    expect(calls.setFigure[calls.setFigure.length - 1]).toBe(true);
  });
  it("genieFlight bật mà genieFigure không: vẫn đám mây hạt (Q5, hai cờ độc lập)", () => {
    feats.value = { genieFlight: true }; show();
    expect(calls.setFigure.every((v) => v === false)).toBe(true);
  });
});
