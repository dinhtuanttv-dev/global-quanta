// T-222: đèn nổi với cờ genieFlight tắt / bật. Tắt -> y như main (mở bảng thì đèn biến mất, không tải bộ vẽ).
// Bật -> đèn ở lại; bấm / G / Esc / sân khấu tự khép đều quy về cùng một đường bay; bấm dồn chỉ đổi chiều.
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { StageFlight } from "./useFlight";

const F = { on: false };
const fx = vi.hoisted(() => ({ made: 0, plays: [] as number[], host: null as null | { onSettled(): void; onLanded(): void; tier: string; tint(): { hue: number; grey: boolean }; figure?: () => boolean; land?: (k: number) => void } }));
vi.mock("../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => ({ genieFlight: F.on }) }));
vi.mock("../../hooks/useTopbar", () => ({ useTopbar: () => ({ data: null }) }));
vi.mock("./api", () => ({ useGenieWishes: () => ({ data: null }), isNewWishes: () => false, SEEN_KEY: "seen" }));
vi.mock("./stage/flightFx", () => ({ FlightDirector: class { constructor(h: never) { fx.made++; fx.host = h; } setStage() {} play(d: number) { fx.plays.push(d); } dispose() {} } }));
let stage: { flight?: StageFlight; onClose: () => void } | null = null;
vi.mock("./stage/GenieStage", () => ({ default: (p: { flight?: StageFlight; onClose: () => void }) => { stage = p; return <div data-testid="genie-stage" ref={p.flight?.attach} />; } }));

import GenieLamp from "./GenieLamp";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
const render = (ui: ReactElement) => { const c = document.createElement("div"); document.body.appendChild(c); root = createRoot(c); act(() => { root!.render(ui); }); };
const $ = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const flush = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });
const tap = async () => { act(() => { $("genie-lamp")!.click(); }); await flush(); };
const key = async (k: string) => { act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); }); await flush(); };
const phase = () => $("genie-lamp")?.dataset.flight;
let reduce = false;

beforeEach(() => {
  F.on = true; reduce = false; stage = null; fx.made = 0; fx.plays = []; fx.host = null; localStorage.clear();
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

describe("GenieLamp × FEATURE_GENIE_FLIGHT", () => {
  it("cờ tắt: như main — đèn không có data-flight, mở bảng thì đèn biến mất, sân khấu không nhận flight, không dựng bộ vẽ", async () => {
    F.on = false; render(<GenieLamp />);
    expect($("genie-lamp")!.hasAttribute("data-flight")).toBe(false); expect($("genie-lamp")!.hasAttribute("aria-expanded")).toBe(false);
    await tap();
    expect($("genie-stage")).not.toBeNull(); expect($("genie-lamp")).toBeNull(); expect(stage!.flight).toBeUndefined(); expect(fx.made).toBe(0);
    act(() => stage!.onClose()); expect($("genie-stage")).toBeNull(); expect($("genie-lamp")).not.toBeNull();
  });

  it("bấm mở, bấm lại thu: đèn ở lại suốt, sân khấu chỉ gỡ khi đã bay hết vào đèn", async () => {
    render(<GenieLamp />); await tap();
    expect(phase()).toBe("opening"); expect(fx.plays).toEqual([1]); expect(stage!.flight!.open).toBe(true); expect($("genie-lamp")!.getAttribute("aria-expanded")).toBe("true");
    act(() => fx.host!.onSettled()); expect(phase()).toBe("open");
    await tap(); expect(phase()).toBe("closing"); expect(fx.plays).toEqual([1, -1]); expect(stage!.flight!.open).toBe(false); expect($("genie-stage")).not.toBeNull();
    act(() => fx.host!.onLanded()); expect(phase()).toBe("landed"); expect($("genie-stage")).toBeNull();
  });

  it("bấm dồn khi đang bay: đổi chiều trên cùng một bộ vẽ, không gắn lại sân khấu", async () => {
    render(<GenieLamp />); await tap(); const node = $("genie-stage");
    await tap(); await tap(); await tap(); await tap();
    expect(fx.made).toBe(1); expect(fx.plays).toEqual([1, -1, 1, -1, 1]); expect(phase()).toBe("opening"); expect($("genie-stage")).toBe(node);
  });

  it("phím G bật / thu; Esc lúc đang bay ra thì quay về", async () => {
    render(<GenieLamp />); await key("g"); expect(phase()).toBe("opening");
    await key("Escape"); expect(phase()).toBe("closing"); await key("G"); expect(phase()).toBe("opening"); expect(fx.plays).toEqual([1, -1, 1]);
  });

  it("sân khấu tự khép (nút X, dẫn đường, hết giờ) cũng bay về đèn", async () => {
    render(<GenieLamp />); await tap(); act(() => fx.host!.onSettled());
    act(() => stage!.flight!.onReturning()); expect(phase()).toBe("closing"); act(() => stage!.flight!.onReturning()); expect(fx.plays).toEqual([1, -1]);
    act(() => stage!.onClose()); expect(phase()).toBe("landed"); expect($("genie-stage")).toBeNull();
  });

  it("màu Thần đèn: bay ra theo lửa đèn, thu về theo khói đang hiện trong bảng; chuyến sau lại đọc từ đèn", async () => {
    render(<GenieLamp />); await tap(); expect(fx.host!.tint()).toEqual({ hue: 42, grey: false }); // chưa có độ rộng -> vàng đồng, như lửa đèn
    act(() => { stage!.flight!.onTint({ hue: 12, grey: false }); fx.host!.onSettled(); }); await tap(); expect(fx.host!.tint()).toEqual({ hue: 12, grey: false });
    act(() => fx.host!.onLanded()); await tap(); expect(fx.host!.tint()).toEqual({ hue: 42, grey: false });
  });

  it("giảm chuyển động (hệ điều hành hoặc nút Tắt hoạt ảnh): mở / đóng ngay, không dựng bộ vẽ", async () => {
    reduce = true; render(<GenieLamp />); await tap(); expect(phase()).toBe("open"); expect($("genie-stage")!.style.visibility).toBe("");
    await tap(); expect(phase()).toBe("landed"); expect($("genie-stage")).toBeNull();
    reduce = false; localStorage.setItem("gq:genie:prefs", JSON.stringify({ still: true })); await tap(); expect(phase()).toBe("open"); expect(fx.made).toBe(0);
  });

  it("T-229 F5 mức hạ cánh: bảng đăng ký giữa chuyến nhận số hiện tại, theo bộ vẽ báo; mở hẳn = 1, về đèn = 0", async () => {
    render(<GenieLamp />); await tap();
    const got: number[] = []; act(() => stage!.flight!.onLand!((k) => got.push(k)));
    expect(got).toEqual([0]); expect(fx.host!.figure!()).toBe(true);
    act(() => { fx.host!.land!(0.4); fx.host!.onSettled(); }); expect(got).toEqual([0, 0.4, 1]);
    await tap(); act(() => fx.host!.onLanded()); expect(got[got.length - 1]).toBe(0);
  });
  it("T-229 F5 giảm chuyển động: mở ngay rồi bảng mới đăng ký — vẫn nhận 1 (nhân vật hiện, không kẹt ở 0)", async () => {
    reduce = true; render(<GenieLamp />); await tap(); expect(phase()).toBe("open");
    const got: number[] = []; act(() => stage!.flight!.onLand!((k) => got.push(k)));
    expect(got).toEqual([1]);
  });
  it("T-229 F5 bảng không đăng ký (cờ genieFigure tắt): bộ vẽ không hạ vào nhân vật", async () => {
    render(<GenieLamp />); await tap(); expect(fx.host!.figure!()).toBe(false);
  });
  it("cờ đổi khi bảng đang mở: không tự đóng, giữ kiểu mở lúc bấm", async () => {
    F.on = false; render(<GenieLamp />); await tap(); F.on = true; act(() => { root!.render(<GenieLamp />); });
    expect($("genie-stage")).not.toBeNull(); expect(stage!.flight).toBeUndefined();
  });
});
