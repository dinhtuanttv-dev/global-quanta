// Hạn sống, vị trí trong nền và sổ đời nền trong bảng Nền giá (T-269, cờ mtfBaseLife).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../../hooks/useMarketFeatures";
import type { HeldLot } from "../../../../lib/quant-core/base-map/birth";
import { buildBaseMap } from "../../../../lib/quant-core/base-map/engine";
import { baseLife } from "../../../../lib/quant-core/base-map/life";
import { buildSteps } from "../../../../lib/quant-core/base-map/steps";
import { FPT, fourSteps } from "../../../../lib/quant-core/base-map/testkit";
import type { Stage4 } from "../../../../lib/quant-core/mtf3/structure";
import BaseMapBoard, { IndexBoard } from "./BaseMapBoard";
import type { Mine } from "./mineStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NO: Mine = { risk: null, lots: {}, seen: {} };
let root: ReturnType<typeof createRoot>, host: HTMLElement;
beforeEach(() => { localStorage.clear(); vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} }); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });
const tid = (s: string) => host.querySelector<HTMLElement>(`[data-testid="${s}"]`);
const date = (k: number) => new Date(Date.UTC(2024, 0, 1) + k * 864e5).toISOString().slice(0, 10);
/** Tăng 300 phiên, rồi rơi nhanh và đi ngang thấp: nền còn sống nhưng MA150 sắp dốc xuống. */
const bars = (n: number) => Array.from({ length: n }, (_, k) => { const c = k < 300 ? 20_000 + k * 50 : Math.max(29_000, 34_950 - (k - 299) * 150); return { date: date(k), open: c, high: c + 100, low: c - 100, close: c, volume: 1e6 }; });
const make = (n: number, stages?: Stage4[]) => { const b = bars(n), doc = buildSteps(b, { limit: 0.07 }), base = buildBaseMap(b, { tf: "D", priceBasis: "ADJUSTED_CUMULATIVE", stages }); return { b, doc, base, i: doc.dates.length - 1 }; };
type M = ReturnType<typeof make>;
/** Phiên đầu tiên mà nền còn tối đa `max` phiên. */
const dying = (max: number) => { for (let n = 330; n < 460; n++) { const m = make(n); if (!m.base.current) continue; const l = baseLife(m.b.map((x) => x.close), m.b[n - 1].close, m.base.config); if (l != null && l <= max) return { ...m, l, n }; } throw new Error("không dựng được nền sắp mất"); };
const stock = (m: M, life: boolean | undefined) => act(() => root.render(<BaseMapBoard ticker="BBB" doc={m.doc} i={m.i} venue="HOSE" marks onMarks={() => undefined} base={m.base} life={life} input={{ ticker: "BBB", venue: "HOSE", steps: m.doc, ref: [], actions: [] }} mine={NO} onMine={() => undefined} held={false} today="2026-12-20" list={{ doc: undefined, loading: false, error: false }} />));
const drag = (v: number) => act(() => { const e = host.querySelector<HTMLInputElement>("#bm-try-price")!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, String(v)); e.dispatchEvent(new Event("input", { bubbles: true })); });

describe("nền sắp mất", () => {
  it("cổ phiếu: tiêu đề nói vị trí và hạn, hình có vạch mất nền, cắt lỗ không còn là số lớn", () => {
    const m = dying(12); stock(m, true);
    expect(host.querySelector(".bm-say")!.textContent).toMatch(/^(Nền \d+|Pivot).*: giá gần đáy, sắp hết hạn$/);
    expect(tid("bm-life")!.textContent).toContain(`Mất ở phiên thứ ${m.l}`); expect(tid("bm-life")!.dataset.soon).toBe("true"); expect(tid("bm-life")!.textContent).toMatch(/Khoảng \d\d\/\d\d\./);
    expect(tid("bm-dies")!.textContent).toBe(`Mất ở phiên ${m.l}`); expect([tid("bm-map"), host.querySelector(".bm-three")]).toEqual([null, null]);
    expect(host.innerHTML).not.toMatch(/NaN|undefined|Infinity/); expect(host.textContent).not.toMatch(/nên mua|nên bán|mua ngay|bán ngay|điểm mua/i);
  });
  it("kéo giá lên gần đỉnh nền thì hạn dài ra theo đúng phép tính; đường cắt lỗ chỉ hiện khi bấm và theo từng phiên", () => {
    const m = dying(12), c = m.b.map((x) => x.close), p = m.base.current!.pivot; stock(m, true);
    const before = tid("bm-try-out")!.textContent; expect(before).toContain(`mất ở phiên thứ ${m.l}`);
    drag(p * 0.98);
    const out = tid("bm-try-out")!.textContent!, shown = Number(out.split(" ")[0].replace(/\./g, "")), l = baseLife(c, shown, m.base.config);
    expect(l ?? 999).toBeGreaterThan(m.l); expect(out).toContain(l == null ? "còn trên 150 phiên" : `mất ở phiên thứ ${l}`);
    expect(tid("bm-stop-line")).toBeNull();
    act(() => host.querySelector<HTMLButtonElement>(".bm-refs button")!.click());
    expect(tid("bm-stop-line")!.getAttribute("d")!.split(/[ML]/).length).toBeGreaterThan(20);
  });
  it("chỉ số: cùng phần trên, giữ hai số lẻ; không có tiền", () => {
    const m = dying(12); act(() => root.render(<IndexBoard doc={m.doc} i={m.i} base={m.base} life />));
    expect(host.querySelector(".bm-say")!.textContent).toContain("điểm gần đáy, sắp hết hạn"); expect(tid("bm-dies")).not.toBeNull(); expect(tid("bm-wrong")!.textContent).toContain("Mức theo dõi"); expect(tid("bm-mine")).toBeNull();
  });
});
it("nền mất rồi: bảng không còn nền nhưng sổ vẫn ghi", () => {
  const { n, l } = dying(12), m = make(n + l); expect(m.base.current).toBeNull(); expect(m.base.bases).toHaveLength(0);
  stock(m, true);
  expect(tid("bm-life")).toBeNull(); const row = tid("bm-ledger")!.querySelector('tr[data-fate="lost"]')!;
  expect(row.textContent).toContain("Mất"); expect(row.textContent).toContain("thấp hơn"); expect(tid("bm-ledger")!.textContent).toContain("0 phá lên, 1 mất");
});
it("giai đoạn lấy theo Cấu trúc MTF: không tính hạn theo MA150, không vẽ phần giả định", () => {
  const { n } = dying(12), m = make(n, Array<Stage4>(n).fill("S2")); expect(m.base.current).not.toBeNull(); stock(m, true);
  expect(tid("bm-life")!.textContent).toContain("Chưa tính được"); expect([tid("bm-dies"), host.querySelector("#bm-try-price"), host.querySelector(".bm-ahead")]).toEqual([null, null, null]);
});
it("đang phát lại giữa chuỗi: sổ và hạn chỉ dùng nến tới phiên đó", () => {
  const doc = buildSteps(FPT, { limit: 0.07 }); let i = -1;
  for (let k = 400; k < FPT.length && i < 0; k += 7) if (buildBaseMap(FPT.slice(0, k + 1), { tf: "D" }).current && !doc.days[k].stage && !doc.days[k].ended) i = k;
  expect(i).toBeGreaterThan(0);
  const cut = FPT.slice(0, i + 1), base = buildBaseMap(cut, { tf: "D" }), draw = (d: typeof doc) => { act(() => root.render(<BaseMapBoard ticker="FPT" doc={d} i={i} venue="HOSE" marks onMarks={() => undefined} base={base} life input={null} mine={NO} onMine={() => undefined} held={false} today="2026-12-20" list={{ doc: undefined, loading: false, error: false }} />)); return tid("bm-steps")!.outerHTML + tid("bm-ledger")!.outerHTML; };
  expect(draw(doc)).toBe(draw(buildSteps(cut, { limit: 0.07 }))); expect(tid("bm-life")).not.toBeNull();
});
it("cờ tắt: giống hệt khi không truyền cờ, không có phần mới", () => {
  const m = dying(12); stock(m, undefined); const old = host.innerHTML; stock(m, false);
  expect(host.innerHTML).toBe(old); expect([tid("bm-life"), tid("bm-ledger"), tid("bm-life-map")]).toEqual([null, null, null]); expect(host.textContent).toContain("Đang có nền:");
});
it("nhiều lệnh khác giá hỏng: ghi số mức thay vì một giá, và từng lệnh có kết quả riêng cộng lại đúng tổng", () => {
  const kit = fourSteps(), i = kit.at[1] + 1, steps = buildSteps(kit.bars.slice(0, i + 1), { limit: 0.15 }), close = steps.bars[i].close;
  const lot = (o: Partial<HeldLot>): HeldLot => ({ id: "a", qty: 1000, price: 27_500, bought: kit.bars[kit.at[1]].date, plan: "own", stop0: 25_250, basis: "2030-01-01", ...o });
  const go = (life: boolean, lots: HeldLot[]) => act(() => root.render(<BaseMapBoard ticker="AAA" doc={steps} i={i} venue="HOSE" marks onMarks={() => undefined} life={life} input={{ ticker: "AAA", venue: "HOSE", steps, ref: [], actions: [] }} mine={{ ...NO, lots: { AAA: lots } }} onMine={() => undefined} held today="2030-01-01" list={{ doc: undefined, loading: false, error: false }} />));
  const two = [lot({}), lot({ id: "b", qty: 500, stop0: 24_000 })]; expect(close).toBeGreaterThan(25_250);
  go(false, two); expect(tid("bm-wrong")!.textContent).toContain("25.250"); expect(tid("bm-lot-result")).toBeNull();
  go(true, two); expect(tid("bm-wrong")!.textContent).toContain("2 mức"); expect(tid("bm-wrong")!.textContent).toContain("25.250, 24.000"); expect(tid("bm-loss")!.textContent).toContain("mỗi lệnh bán đúng mức của nó");
  const each = [...host.querySelectorAll('[data-testid="bm-lot-result"]')].map((x) => Number(/mất ([\d,]+) triệu/.exec(x.textContent!)![1].replace(",", "."))), total = Number(/−([\d,]+) triệu/.exec(tid("bm-loss")!.textContent!)![1].replace(",", "."));
  expect(each).toHaveLength(2); expect(Math.abs(each[0] + each[1] - total)).toBeLessThanOrEqual(0.11);
  go(true, [two[0]]); expect(tid("bm-wrong")!.textContent).toContain("25.250"); expect(tid("bm-wrong")!.textContent).not.toContain("mức,");
});
it("cờ: cần bố cục mới", () => {
  const on = (o: object) => parseMarketFeatures(o).mtfBaseLife;
  expect([on({ mtfBaseLife: true }), on({ mtfBaseMap: true, mtfBaseSteps: true, mtfBaseLife: true }), on({ mtfBaseMap: true, mtfBaseSteps: true, mtfBaseBoard: true }), on({ mtfBaseMap: true, mtfBaseSteps: true, mtfBaseBoard: true, mtfBaseLife: true })]).toEqual([false, false, false, true]);
});
