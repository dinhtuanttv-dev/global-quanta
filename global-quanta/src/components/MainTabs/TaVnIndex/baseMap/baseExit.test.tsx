// Cuộc đua hai mốc, đồng hồ thoát lệnh, thủng khi hàng còn khoá trong bảng Nền giá (T-270, cờ mtfBaseExit).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../../hooks/useMarketFeatures";
import type { HeldLot } from "../../../../lib/quant-core/base-map/birth";
import { buildBaseMap } from "../../../../lib/quant-core/base-map/engine";
import { raceOf } from "../../../../lib/quant-core/base-map/exit";
import { buildSteps } from "../../../../lib/quant-core/base-map/steps";
import { FPT, MRNA } from "../../../../lib/quant-core/base-map/testkit";
import type { Bar } from "../../../../lib/quant-core/math";
import BaseMapBoard from "./BaseMapBoard";
import type { Mine } from "./mineStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot>, host: HTMLElement;
beforeEach(() => { localStorage.clear(); vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} }); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });
const tid = (s: string) => host.querySelector<HTMLElement>(`[data-testid="${s}"]`), text = (s: string) => tid(s)!.textContent!;
const dong = (all: Bar[]) => all.map((b) => ({ ...b, open: b.open * 1000, high: b.high * 1000, low: b.low * 1000, close: b.close * 1000 }));
const make = (b: Bar[]) => ({ b, doc: buildSteps(b, { limit: 0.07 }), base: buildBaseMap(b, { tf: "D" }), i: b.length - 1 }), REAL = make(dong(MRNA));
const show = (m: typeof REAL, o: { exit?: boolean; lots?: HeldLot[]; doc?: typeof REAL.doc; replay?: boolean; ticker?: string } = {}) => act(() => root.render(<BaseMapBoard ticker={o.ticker ?? "BBB"} doc={o.doc ?? m.doc} i={m.i} venue="HOSE" marks onMarks={() => undefined} base={m.base} life exit={o.exit} input={o.replay ? null : { ticker: "BBB", venue: "HOSE", steps: m.doc, ref: [], actions: [] }} mine={{ risk: null, lots: o.lots ? { BBB: o.lots } : {}, seen: {} } as Mine} onMine={() => undefined} held={!!o.lots} today="2030-01-01" list={{ doc: undefined, loading: false, error: false }} />));
const slide = (v: number) => act(() => { const e = host.querySelector<HTMLInputElement>("#bm-buy-day")!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, String(v)); e.dispatchEvent(new Event("input", { bubbles: true })); });
const NEW = ["bm-race", "bm-clock", "bm-lock"];

it("cờ tắt: giống hệt khi không truyền cờ, không có phần mới", () => {
  show(REAL); const old = host.innerHTML; show(REAL, { exit: false });
  expect(host.innerHTML).toBe(old); expect(NEW.map(tid)).toEqual([null, null, null]);
  show(REAL, { exit: true }); expect(NEW.every((x) => tid(x))).toBe(true);
});
it("cuộc đua: mỗi lần phá vỡ nền một dòng, số trên hình khớp số trong bảng, kết quả khớp phần tính", () => {
  const broke = REAL.base.bases.filter((b) => b.kind === "base"); expect(broke.length).toBeGreaterThan(0);
  show(REAL, { exit: true }); const rows = [...tid("bm-race")!.querySelectorAll("tbody tr")].map((x) => x.textContent!), nums = [...tid("bm-race-map")!.querySelectorAll(".bm-n1")].map((x) => Number(x.textContent));
  expect(rows).toHaveLength(broke.length); expect(nums).toEqual(broke.map((_, k) => k + 1)); expect(rows.map((x) => parseInt(x))).toEqual([...nums].reverse());
  const states = broke.map((b) => raceOf(REAL.b, REAL.b.findIndex((x) => x.date === b.endDate)).state); expect([...tid("bm-race-map")!.querySelectorAll("[data-race]")].map((x) => (x as HTMLElement).dataset.race)).toEqual(states);
});
it("không nhìn trước khi phát lại: đưa cả chuỗi nến hay cắt tới phiên đang xem đều ra một kết quả", () => {
  const all = dong(FPT), m = make(all.slice(0, all.length - 60)), draw = (doc: typeof m.doc) => { show(m, { exit: true, doc, replay: true }); return NEW.map((x) => tid(x)?.outerHTML ?? null); };
  const cut = draw(m.doc); expect(cut[1]).not.toBeNull(); expect(draw(buildSteps(all, { limit: 0.07 }))).toEqual(cut);
});
it("lệnh giả định: kéo ngày mua, đổi mức bán; mua phiên tới thì không có hình và nói rõ là tạm tính", () => {
  show(REAL, { exit: true }); const cut = () => Number(/Mức bán([\d.]+)/.exec(text("bm-cut"))![1].replace(/\./g, "")), entry = REAL.b[REAL.i + 1 - 10].open, press = (t: string) => act(() => [...tid("bm-clock")!.querySelectorAll("button")].find((b) => b.textContent === t)!.click());
  expect(cut()).toBeGreaterThanOrEqual(entry * 0.92 - 1); expect(cut()).toBeLessThan(entry * 0.93); press("5%"); expect(cut()).toBeGreaterThanOrEqual(entry * 0.95 - 1); expect(tid("bm-clock-map")).not.toBeNull();
  slide(40); expect(text("bm-buy-out")).toContain("Mua phiên tới"); expect(tid("bm-clock-map")).toBeNull(); expect(text("bm-out")).toContain("Giá mua giả định"); expect(text("bm-free")).toContain("Chiều ");
  show(REAL, { exit: true, ticker: "CCC" }); expect(text("bm-buy-out")).not.toContain("Mua phiên tới"); // đổi mã: về ngày mua mặc định
});
it("có lệnh thật: đồng hồ theo lệnh đó, thủng khi còn khoá thì chờ T+2; đang phát lại thì về lệnh giả định", () => {
  const k = REAL.b.findIndex((b, j) => j > 100 && j < REAL.i - 5 && b.close < b.open * 0.97), b = REAL.b[k]; expect(k).toBeGreaterThan(0);
  const lots: HeldLot[] = [{ id: "a", qty: 1000, price: b.open, bought: b.date, plan: "own", stop0: Math.round(b.open * 0.98), basis: "2099-01-01" }, { id: "b", qty: 300, price: REAL.b[REAL.i].close, bought: REAL.b[REAL.i].date, plan: "own", stop0: 1, basis: "2099-01-01" }];
  show(REAL, { exit: true, lots }); expect(text("bm-clock")).toContain("Theo lệnh bạn đã ghi"); expect(host.querySelector("#bm-buy-day")).toBeNull(); expect(text("bm-clock")).toContain("thủng khi hàng còn khoá");
  expect(text("bm-out")).toContain(Math.round(REAL.b[k + 2].close).toLocaleString("vi-VN"));
  act(() => [...tid("bm-clock")!.querySelectorAll("button")].find((x) => x.textContent!.startsWith("300"))!.click()); expect(text("bm-clock")).toContain("hàng còn khoá tới chiều"); expect(text("bm-out")).toContain("Đang");
  show(REAL, { exit: true, lots, replay: true }); expect(host.querySelector("#bm-buy-day")).not.toBeNull();
});
it("cờ: cần hạn sống", () => {
  const all = { mtfBaseMap: true, mtfBaseSteps: true, mtfBaseBoard: true }, on = (o: object) => parseMarketFeatures(o).mtfBaseExit;
  expect([on({ mtfBaseExit: true }), on({ ...all, mtfBaseExit: true }), on({ ...all, mtfBaseLife: true }), on({ ...all, mtfBaseLife: true, mtfBaseExit: true })]).toEqual([false, false, false, true]);
});
