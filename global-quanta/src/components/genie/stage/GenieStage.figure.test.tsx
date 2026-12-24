// T-229 F3 — sân khấu chuyển cờ genieFigure xuống cảnh. Cờ tắt / Gateway không báo -> setFigure(false), cảnh như main.
// F4 — sân khấu chuyển giọng diễn (moodClass theo độ rộng, có vùng trễ), ngoài giờ, bậc máy và tương tác (wake) xuống cảnh.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const feats = vi.hoisted(() => ({ value: {} as Record<string, boolean> }));
const calls = vi.hoisted(() => ({ setFigure: [] as boolean[], log: [] as unknown[][] }));
const moodV = vi.hoisted(() => ({ value: null as unknown }));
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => feats.value }));
vi.mock("../api", () => ({ askGenie: vi.fn(), newConversationId: () => "c1", useGenieLedger: () => ({ data: null }), useGenieMood: () => ({ data: moodV.value }) }));
vi.mock("../../../lib/TabNavigationContext", () => ({ useTabNavigation: () => () => {} }));
vi.mock("../../../store/useAppStore", () => ({ useAppStore: (sel: (s: unknown) => unknown) => sel({ focusTickerInScanner: () => {} }) }));
vi.mock("../../../services/api", () => ({ currentUser: () => null }));
vi.mock("./glSmoke", () => ({ GlSmoke: class { constructor() { throw new Error("no webgl in test"); } } }));
vi.mock("./scene", () => ({
  GenieScene: class {
    constructor() {
      return new Proxy(this, { get: (_t, k) => (k === "renderer" ? "2d" : k === "fps" ? 60 : k === "setFigure" ? (on: boolean) => { calls.setFigure.push(on); } : k === "anchor" ? () => ({ x: 0, y: 0 }) : (...a: unknown[]) => { calls.log.push([k, ...a]); }) });
    }
  },
}));

import GenieStage from "./GenieStage";
import type { StageFlight } from "../useFlight";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
beforeEach(() => {
  calls.setFigure.length = 0; calls.log.length = 0; moodV.value = null; flightProp = undefined; localStorage.clear();
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class { observe() {} disconnect() {} };
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
let flightProp: StageFlight | undefined;
const el = () => <GenieStage onClose={() => {}} wishes={null} topbar={null} flight={flightProp} />;
const show = () => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(el()); }); };
const rerender = () => act(() => { root!.render(el()); });
const last = (k: string) => { const hit = calls.log.filter((c) => c[0] === k); return hit.length ? hit[hit.length - 1][1] : undefined; };
/** Mood giả đủ trường cho smokeParams / moodLine; chỉ breadth và state là thứ F4 đọc. */
const moodOf = (breadth: number | null, state: "live" | "closed" | "offline" = "live") => ({
  version: "t", label: "t", updatedAt: "2026-12-24T08:00:00Z", hue: 42, turbulence: 1, density: 1, motion: 1, state,
  inputs: { breadth: { value: breadth, measureVi: "", advances: null, declines: null }, turbulence: { value: null, measureVi: "" }, density: { value: null, measureVi: "", cutoff: null, deviationPct: null } },
});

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

describe("GenieStage × giọng diễn nhân vật (F4)", () => {
  it("chưa có mood: Đi ngang, không ngoài giờ", () => {
    feats.value = { genieFigure: true }; show();
    expect(last("setMoodClass")).toBe("flat"); expect(last("setClosed")).toBe(false);
  });
  it("độ rộng 0,65 → Tăng; 0,35 → Giảm; 0,5 → Đi ngang", () => {
    feats.value = { genieFigure: true };
    moodV.value = moodOf(0.65); show(); expect(last("setMoodClass")).toBe("up");
    moodV.value = moodOf(0.35); rerender(); expect(last("setMoodClass")).toBe("down");
    moodV.value = moodOf(0.5); rerender(); expect(last("setMoodClass")).toBe("flat");
  });
  it("vùng trễ: đang Tăng, độ rộng xuống 0,58 vẫn Tăng; vào thẳng 0,58 thì Đi ngang", () => {
    feats.value = { genieFigure: true };
    moodV.value = moodOf(0.62); show(); expect(last("setMoodClass")).toBe("up");
    moodV.value = moodOf(0.58); rerender(); expect(last("setMoodClass")).toBe("up");
    act(() => root?.unmount()); root = null; calls.log.length = 0;
    moodV.value = moodOf(0.58); show(); expect(last("setMoodClass")).toBe("flat");
  });
  it("ngoài giờ (closed) → setClosed(true); trong phiên → false", () => {
    feats.value = { genieFigure: true };
    moodV.value = moodOf(0.5, "closed"); show(); expect(last("setClosed")).toBe(true);
    moodV.value = moodOf(0.5, "live"); rerender(); expect(last("setClosed")).toBe(false);
  });
  it("bậc máy được chuyển xuống cảnh; chạm / gõ phím trong bảng đánh thức", () => {
    feats.value = { genieFigure: true }; show();
    expect(["high", "medium", "low"]).toContain(last("setQuality"));
    const stage = document.querySelector("[data-testid=genie-stage]")!;
    const n0 = calls.log.filter((c) => c[0] === "wake").length;
    act(() => { stage.dispatchEvent(new Event("pointerdown", { bubbles: true })); stage.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true })); });
    expect(calls.log.filter((c) => c[0] === "wake").length).toBe(n0 + 2);
  });
});

describe("GenieStage × đường bay hạ vào nhân vật (F5)", () => {
  const mkFlight = () => ({ open: true, settled: new Promise<void>(() => {}), attach: () => {}, onReturning: vi.fn(), onTint: () => {}, onLand: vi.fn() });
  it("có đường bay + genieFigure: đăng ký mức hạ cánh, cảnh bắt đầu ở 0 rồi theo đúng số đường bay báo", () => {
    const f = mkFlight(); flightProp = f; feats.value = { genieFlight: true, genieFigure: true }; show();
    expect(last("setFlightReveal")).toBe(0);
    const cb = f.onLand.mock.calls[f.onLand.mock.calls.length - 1][0] as (k: number) => void;
    expect(typeof cb).toBe("function");
    cb(0.6); expect(last("setFlightReveal")).toBe(0.6);
    feats.value = { genieFlight: true, genieFigure: false }; rerender(); // tắt cờ giữa chừng: huỷ đăng ký, cảnh về tự mọc
    expect(f.onLand).toHaveBeenLastCalledWith(null); expect(last("setFlightReveal")).toBe(null);
    feats.value = { genieFlight: true, genieFigure: true }; rerender();
    act(() => root?.unmount()); root = null;
    expect(f.onLand).toHaveBeenLastCalledWith(null); // đóng bảng: đường bay không còn gọi vào cảnh đã huỷ
  });
  it("có đường bay mà genieFigure tắt: không đăng ký, cảnh tự mọc như cũ (null)", () => {
    const f = mkFlight(); flightProp = f; feats.value = { genieFlight: true }; show();
    expect(f.onLand.mock.calls.every((c) => c[0] === null)).toBe(true); expect(last("setFlightReveal")).toBe(null);
  });
  it("không có đường bay (genieFigure bật): cảnh tự mọc từ đèn (null)", () => {
    feats.value = { genieFigure: true }; show();
    expect(last("setFlightReveal")).toBe(null);
  });
});
