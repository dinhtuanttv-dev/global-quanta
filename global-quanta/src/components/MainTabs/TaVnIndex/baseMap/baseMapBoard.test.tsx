// Bố cục mới của bảng Nền giá (cờ mtfBaseBoard, T-262).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSteps } from "../../../../lib/quant-core/base-map/steps";
import { fourSteps } from "../../../../lib/quant-core/base-map/testkit";
import { parseMarketFeatures } from "../../../../hooks/useMarketFeatures";
import { DEFAULT_BM_PARAMS } from "../../../../hooks/useBaseMap";
import { DEFAULT_BM_LAYERS } from "../../../../lib/ta-command-center/chart/baseMapScene";
import BaseMapBoard, { IndexBoard, PLAN_KEY, WAYS } from "./BaseMapBoard";
import BaseMapPanel from "./BaseMapPanel";
import type { MineInput } from "./mineCalc";
import type { Mine } from "./mineStore";
import { buildBaseMap } from "../../../../lib/quant-core/base-map/engine";
import { MRNA, PICTURE_DAY, upTo } from "../../../../lib/quant-core/base-map/testkit";
import { buildStepMap, partIn, placeLabels, planResult, priceTicks, spreadAxis } from "./stepMapModel";
import { holdingOf, lotRows } from "./mineCalc";
import type { HeldLot } from "../../../../lib/quant-core/base-map/birth";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const kit = fourSteps(), full = buildSteps(kit.bars, { limit: 0.15 }), NO: Mine = { risk: null, lots: {}, seen: {} };
let root: ReturnType<typeof createRoot>, host: HTMLElement;
beforeEach(() => { localStorage.clear(); vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} }); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });
const tid = (s: string) => host.querySelector<HTMLElement>(`[data-testid="${s}"]`);
const input = (i: number): MineInput => { const steps = buildSteps(kit.bars.slice(0, i + 1), { limit: 0.15 }); return { ticker: "AAA", venue: "HOSE", steps, ref: [], actions: [] }; };
const show = (i: number, more: { mine?: Mine; held?: boolean; replay?: boolean } = {}) => act(() => root.render(<BaseMapBoard ticker="AAA" doc={full} i={i} venue="HOSE" marks onMarks={() => undefined} input={more.replay ? null : input(i)} mine={more.mine ?? NO} onMine={() => undefined} held={more.held ?? false} today="2024-01-01" list={{ doc: undefined, loading: false, error: false }} />));

const lot = (o: Partial<HeldLot> = {}): HeldLot => ({ id: "a", qty: 1000, price: 27_500, bought: kit.bars[kit.at[1]].date, plan: "step", stop0: 25_250, basis: "2030-01-01", ...o });
const type = (sel: string, v: string) => act(() => { const e = host.querySelector<HTMLInputElement>(sel)!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); });

describe("bản đồ bước · phần tính (T-266)", () => {
  it("đủ 4 bước: khung vùng hẹp, mức bị vượt, nhịp lùi, giá vào đúng nến của luật; không dùng nến sau phiên đang xem", () => {
    const i = kit.at[3] + 2, m = buildStepMap(full, i, "HOSE", null, "active"), h = (a: number, z: number) => Math.max(...full.bars.slice(a, z + 1).map((b) => b.high)), l = (a: number, z: number) => Math.min(...full.bars.slice(a, z + 1).map((b) => b.low));
    expect(m.steps.map((s) => s.i + m.from)).toEqual(kit.at);
    const [b1, b2, b3, b4] = m.steps;
    expect(b1.box ?? b1.level).toBeUndefined();
    expect(b2.box).toMatchObject({ hi: h(kit.at[1] - 10, kit.at[1] - 1), lo: l(kit.at[1] - 10, kit.at[1] - 1), label: "Vùng hẹp" });
    expect(full.bars[kit.at[2]].close).toBeGreaterThan(b3.level!); expect(b3.level).toBe(h(kit.at[2] - 120, kit.at[2] - 1));
    expect(full.bars[kit.at[3]].close).toBeGreaterThan(b4.level!); expect(1 - b4.box!.lo / b4.level!).toBeGreaterThanOrEqual(0.05);
    expect(b1.entry).toBe(full.bars[kit.at[0] + 1].open); expect(b1.times!).toBeGreaterThan(2);
    expect(buildStepMap(buildSteps(kit.bars.slice(0, i + 1), { limit: 0.15 }), i, "HOSE", null, "active")).toEqual(m);
    expect(buildStepMap(full, kit.at[3], "HOSE", null, "active").steps[3].entry).toBe(full.bars[kit.at[3]].close); // chưa có phiên sau
  });
  it("tiền theo thang: đúng số học, đã trừ phí", () => {
    const steps = [{ i: 0, times: 1, entry: 100 }, { i: 1, times: 1, entry: 110 }];
    expect(planResult(steps, 100e6, 90)).toBeCloseTo(5e6 * ((90 * 0.996) / (100 * 1.002) - 1) + 10e6 * ((90 * 0.996) / (110 * 1.002) - 1), 3);
    expect([0, 1, 2, 3, 4].map(partIn)).toEqual([0, 5, 15, 40, 90]);
  });
  it("nhãn không che đường giá khi còn chỗ, không đè nhau, không ra ngoài", () => {
    const price = Array.from({ length: 200 }, (_, k) => ({ x: k * 4, y: 260 - (k < 60 ? 0 : Math.min(120, (k - 60) * 4)) })), pts = [price[60], price[70], price[95]], out = placeLabels(pts, price, { w: 158, h: 44 }, { left: 4, right: 800, top: 2 });
    out.forEach((t, a) => { expect(t.x).toBeGreaterThanOrEqual(4); expect(t.x + t.w).toBeLessThanOrEqual(800); expect(t.y).toBeGreaterThanOrEqual(2);
      expect(price.filter((p) => p.x > t.x && p.x < t.x + t.w && p.y > t.y && p.y < t.y + t.h)).toEqual([]);
      out.slice(a + 1).forEach((u) => expect(t.x < u.x + u.w && u.x < t.x + t.w && t.y < u.y + u.h && u.y < t.y + t.h).toBe(false)); });
  });
  it("trục giá: tối đa 5 vạch; giá hiện tại và giá hỏng luôn còn, vạch thường nhường chỗ", () => {
    for (const [a, b] of [[9_000, 12_800], [189_000, 269_000], [43_000, 84_000]]) { const t = priceTicks(a, b); expect(t.length).toBeGreaterThan(1); expect(t.length).toBeLessThanOrEqual(5); expect(t.every((x) => x >= a && x <= b)).toBe(true); }
    const out = spreadAxis([{ y: 100, rank: 3, id: "now" }, { y: 104, rank: 2, id: "stop" }, { y: 102, rank: 0, id: "tick" }]);
    expect(out.map((x) => x.id).sort()).toEqual(["now", "stop"]); expect(Math.abs(out[0].y - out[1].y)).toBeGreaterThanOrEqual(17);
  });
});

describe("bảng Nền giá mới", () => {
  it("đang ở bước 2: ba ô số đứng trước hình; hình có hai số, một khung, giá hỏng; danh sách bước cho điện thoại", () => {
    show(kit.at[1] + 1);
    expect(tid("bm-in")!.textContent).toContain("15 triệu"); expect(tid("bm-wrong")!.textContent).toContain("25.250"); expect(tid("bm-loss")!.textContent).toMatch(/−[\d,]+ triệu/);
    expect(tid("bm-wrong")!.compareDocumentPosition(tid("bm-map")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([...tid("bm-map")!.querySelectorAll(".bm-n1")].map((x) => x.textContent)).toEqual(["1", "2"]);
    expect(tid("bm-map")!.textContent).toContain("Vùng hẹp"); expect(tid("bm-map")!.textContent).toContain("+10, tổng 15 triệu");
    expect(tid("bm-steplist")!.querySelectorAll("li")).toHaveLength(2);
    expect((tid("bm-plan") as HTMLDetailsElement).open).toBe(true);
  });
  it("chưa có bước mà đang có nền: hiện nền, pivot, cắt lỗ tham chiếu; phần chia tiền gập và ghi là mô phỏng", () => {
    const bars = upTo(MRNA, PICTURE_DAY).map((b) => ({ ...b, open: b.open * 1000, high: b.high * 1000, low: b.low * 1000, close: b.close * 1000, volume: b.volume })), doc = buildSteps(bars, { limit: 0.15 });
    let base = buildBaseMap(bars, { tf: "D" }), i = bars.length - 1;
    for (; i > 300 && !(base.current && !doc.days[i].stage && !doc.days[i].ended); i--) base = buildBaseMap(bars.slice(0, i), { tf: "D" });
    if (i !== bars.length - 1) i = base.dates.length - 1;
    expect(base.current).not.toBeNull();
    act(() => root.render(<BaseMapBoard ticker="BBB" doc={doc} i={i} venue={null} marks onMarks={() => undefined} base={base} input={{ ticker: "BBB", venue: null, steps: buildSteps(bars.slice(0, i + 1), { limit: 0.15 }), ref: [], actions: [] }} mine={NO} onMine={() => undefined} held={false} today="2026-12-20" list={{ doc: undefined, loading: false, error: false }} />));
    expect(tid("bm-steps")!.dataset.view).toBe("base");
    expect(tid("bm-pivot")!.textContent).toContain("Pivot"); expect(tid("bm-map")!.textContent).toContain(base.current!.label);
    const plan = tid("bm-plan") as HTMLDetailsElement;
    expect(plan.open).toBe(false); expect(plan.textContent).toContain("mã này chưa có bước");
    expect(host.textContent).not.toMatch(/3\/4 tới 4\/5|chưa có chỗ tính tiền mất/);
  });
  it("mọi phiên: luôn có ô giá hỏng, không NaN, không câu khuyên mua bán; phiên hỏng nói rõ là đã hỏng", () => {
    for (let i = 255; i < full.days.length; i += 7) { show(i); expect(tid("bm-wrong")).not.toBeNull(); expect(host.innerHTML).not.toMatch(/NaN|undefined|Infinity/); expect(host.textContent).not.toMatch(/nên mua(?!\.)|nên bán|mua ngay|bán ngay|điểm mua/i); }
    show(kit.fail);
    expect(tid("bm-wrong")!.textContent).toContain("Đã hỏng phiên này"); expect(tid("bm-map")!.querySelector(".bm-fail")).not.toBeNull(); expect(tid("bm-loss")!.textContent).toContain("Kết quả theo giá đóng cửa");
  });
  it("tiền: nhập 200 triệu thì ô số, nhãn trên hình và từng phần đổi theo; ngoài phạm vi thì báo và nói rõ đang tính theo số nào", () => {
    show(kit.at[0] + 1); type("#bm-plan-n", "200");
    expect([...host.querySelectorAll(".bm-parts b")].map((x) => x.textContent)).toEqual(["10 triệu", "20 triệu", "50 triệu", "100 triệu", "20 triệu"]);
    expect(tid("bm-in")!.textContent).toContain("10 triệu"); expect(host.textContent).toContain("mức chịu lỗ dự kiến 15,6 triệu"); expect(localStorage.getItem(PLAN_KEY)).toBe("200000000");
    for (const v of ["0,5", "2000000", "abc"]) { type("#bm-plan-n", v); expect(host.querySelector("#bm-plan-n")!.getAttribute("aria-invalid")).toBe("true"); expect(host.querySelector("[role=alert]")!.textContent).toContain("vẫn theo 200 triệu"); expect(localStorage.getItem(PLAN_KEY)).toBe("200000000"); }
    type("#bm-plan-n", "50"); expect(host.querySelector("[role=alert]")).toBeNull();
    expect(WAYS[0].avg).toBeLessThan(WAYS[2].avg); // số đo T-261: chia bước chưa hơn
  });
  it("đang giữ lệnh: ba ô theo lệnh thật và 'Của bạn' đứng trên; phát lại thì không có phần tiền", () => {
    const mine: Mine = { ...NO, lots: { AAA: [lot()] } }, i = kit.at[1] + 1, h = holdingOf(input(i), lotRows(input(i), mine.lots.AAA));
    show(i, { held: true, mine });
    expect(tid("bm-in")!.textContent).toContain("1.000 cổ"); expect(tid("bm-loss")!.textContent).toContain(`${Math.abs(h.atStop / 1e6).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} triệu`);
    expect(tid("bm-mine")!.compareDocumentPosition(tid("bm-steps")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    show(kit.at[1], { replay: true });
    expect([tid("bm-plan"), tid("bm-mine")]).toEqual([null, null]);
  });
  it("có lệnh cần nhập lại sau ngày quyền: nói mới tính một phần, không báo còn mua thêm được bao nhiêu", () => {
    const i = kit.at[1] + 5, mine: Mine = { ...NO, risk: 50e6, lots: { AAA: [lot(), lot({ id: "b", basis: "2020-01-01" })] } }, a = { ...input(i), actions: [kit.bars[i].date] };
    const go = (m: Mine) => act(() => root.render(<BaseMapBoard ticker="AAA" doc={full} i={i} venue="HOSE" marks onMarks={() => undefined} input={a} mine={m} onMine={() => undefined} held today="2024-01-01" list={{ doc: undefined, loading: false, error: false }} />));
    go(mine);
    expect(tid("bm-partial")!.textContent).toContain("Mới tính 1 trên 2 lệnh"); expect(tid("bm-mine")!.textContent).not.toContain("Dưới giới hạn"); expect(tid("bm-in")!.textContent).toContain("Chưa tính 1 lệnh");
    go({ ...mine, lots: { AAA: [lot()] } });
    expect(tid("bm-partial")).toBeNull(); expect(tid("bm-mine")!.textContent).toContain("Dưới giới hạn");
  });
});

describe("chỉ số dùng bố cục mới (T-268)", () => {
  const bars = Array.from({ length: 420 }, (_, k) => { const c = k < 300 ? 1000 + k * 3 : 1900 - Math.min(60, k - 300) * 5 + Math.max(0, k - 360) * 2 + (k % 3), date = new Date(Date.UTC(2025, 0, 1) + k * 86400000).toISOString().slice(0, 10); return { date, open: c, high: c + 6.11, low: c - 6.37, close: c + 0.14, volume: 5e8 }; });
  const go = (n: number) => { const cut = bars.slice(0, n), doc = buildSteps(cut), base = buildBaseMap(cut, { tf: "D", priceBasis: "INDEX_POINTS" }); act(() => root.render(<IndexBoard doc={doc} i={doc.dates.length - 1} base={base} />)); return base; };
  it("đang có nền: pivot và mức theo dõi giữ hai số lẻ, không làm tròn theo bước giá cổ phiếu; không có tiền, không có bước", () => {
    const base = go(420);
    expect(base.current).not.toBeNull();
    const vi2 = (x: number) => x.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
    expect(tid("bm-pivot")!.textContent).toContain(vi2(base.current!.pivot)); if (base.stop.now != null) expect(tid("bm-wrong")!.textContent).toContain(vi2(base.stop.now));
    expect(tid("bm-map")!.textContent).toContain(base.current!.label); expect(tid("bm-map")!.querySelectorAll(".bm-n1")).toHaveLength(0);
    expect([tid("bm-plan"), tid("bm-mine")]).toEqual([null, null]); expect(tid("bm-lead-index")!.textContent).toContain("Chọn một mã");
    expect(host.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
  });
  it("chưa có nền: vẫn là bố cục mới với điểm hiện tại và đỉnh, đáy 52 tuần", () => {
    const base = go(300); expect(base.current).toBeNull();
    expect(tid("bm-steps")!.dataset.view).toBe("none"); expect(tid("bm-close")).not.toBeNull(); expect(tid("bm-high")).not.toBeNull(); expect(host.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
  });
});

it("khung bảng: bố cục mới gập chi tiết và cài đặt, đủ mọi phần cũ; bố cục cũ không có phần gập", () => {
  const panel = (folded: boolean) => act(() => root.render(<BaseMapPanel folded={folded} foot={<p data-testid="foot" />} symbol="AAA" timeframe="D" docs={null} layers={DEFAULT_BM_LAYERS} onToggleLayer={() => undefined} params={DEFAULT_BM_PARAMS} onParamsChange={() => undefined} />));
  panel(false);
  const ids = () => [...host.querySelectorAll("[data-testid]")].map((x) => x.getAttribute("data-testid")).filter((x) => !/fold|foot/.test(x!)).sort(), old = ids();
  expect([tid("bm-fold-detail"), tid("foot")]).toEqual([null, null]);
  panel(true);
  expect(ids()).toEqual(old);
  expect([tid("bm-fold-detail"), tid("bm-fold-settings")].map((x) => (x as HTMLDetailsElement).open)).toEqual([false, false]);
  expect(tid("foot")).not.toBeNull();
});

it("cờ: cần cả Nền giá và thang 4 bước", () => {
  const on = (o: object) => parseMarketFeatures(o).mtfBaseBoard;
  expect([on({}), on({ mtfBaseBoard: true }), on({ mtfBaseMap: true, mtfBaseBoard: true }), on({ mtfBaseMap: true, mtfBaseSteps: true, mtfBaseBoard: true })]).toEqual([false, false, false, true]);
});
