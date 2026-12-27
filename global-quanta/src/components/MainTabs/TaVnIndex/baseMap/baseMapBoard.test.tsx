// Bố cục mới của bảng Nền giá (cờ mtfBaseBoard, T-262).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSteps } from "../../../../lib/quant-core/base-map/steps";
import { fourSteps } from "../../../../lib/quant-core/base-map/testkit";
import { parseMarketFeatures } from "../../../../hooks/useMarketFeatures";
import { DEFAULT_BM_PARAMS } from "../../../../hooks/useBaseMap";
import { DEFAULT_BM_LAYERS } from "../../../../lib/ta-command-center/chart/baseMapScene";
import BaseMapBoard, { PLAN_KEY, WAYS } from "./BaseMapBoard";
import BaseMapPanel from "./BaseMapPanel";
import type { MineInput } from "./mineCalc";
import type { Mine } from "./mineStore";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const kit = fourSteps(), full = buildSteps(kit.bars, { limit: 0.15 }), NO: Mine = { risk: null, lots: {}, seen: {} };
let root: ReturnType<typeof createRoot>, host: HTMLElement;
beforeEach(() => { localStorage.clear(); vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} unobserve() {} }); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });
const tid = (s: string) => host.querySelector<HTMLElement>(`[data-testid="${s}"]`);
const input = (i: number): MineInput => { const steps = buildSteps(kit.bars.slice(0, i + 1), { limit: 0.15 }); return { ticker: "AAA", venue: "HOSE", steps, ref: [], actions: [] }; };
const show = (i: number, more: { mine?: Mine; held?: boolean; replay?: boolean } = {}) => act(() => root.render(<BaseMapBoard ticker="AAA" doc={full} i={i} venue="HOSE" marks onMarks={() => undefined} input={more.replay ? null : input(i)} mine={more.mine ?? NO} onMine={() => undefined} held={more.held ?? false} today="2024-01-01" list={{ doc: undefined, loading: false, error: false }} />));

describe("bảng Nền giá mới", () => {
  it("đang ở bước 2: giá hỏng đứng trước điều kiện đổi bước; bản đồ có hai số; chỉ hai phần tiền được đánh dấu", () => {
    show(kit.at[1] + 1);
    expect(tid("bm-wrong")!.textContent).toMatch(/^Sai khiĐóng cửa dưới 25\.250/);
    expect(tid("bm-wrong")!.compareDocumentPosition(tid("bm-change")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tid("bm-change")!.textContent).not.toContain("Giá hỏng:");
    expect([...tid("bm-map")!.querySelectorAll(".bm-n1")].map((x) => x.textContent)).toEqual(["1", "2"]);
    expect(tid("bm-map")!.querySelector(".bm-stop-n")!.textContent).toBe("25.250");
    expect(host.querySelectorAll(".bm-parts li[data-on]")).toHaveLength(2);
  });
  it("chưa có bước, vừa hỏng, và mọi phiên: luôn có chữ Sai khi, không NaN, không câu khuyên mua bán", () => {
    show(300);
    expect(tid("bm-wrong")!.textContent).toContain("Chưa có");
    show(kit.fail);
    expect(tid("bm-wrong")!.textContent).toContain("Đã hỏng ở phiên này");
    expect(tid("bm-map")!.querySelector(".bm-fail")).not.toBeNull();
    for (let i = 255; i < full.days.length; i += 7) {
      show(i);
      expect(tid("bm-wrong")).not.toBeNull();
      expect(host.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
      expect(host.textContent).not.toMatch(/nên mua|nên bán|mua ngay|bán ngay|điểm mua/i);
    }
  });
  it("bản đồ không vẽ gì sau phiên đang xem", () => {
    show(kit.at[1]);
    const a = tid("bm-map")!.innerHTML;
    act(() => root.render(<BaseMapBoard ticker="AAA" doc={buildSteps(kit.bars.slice(0, kit.at[1] + 1), { limit: 0.15 })} i={kit.at[1]} venue="HOSE" marks onMarks={() => undefined} input={input(kit.at[1])} mine={NO} onMine={() => undefined} held={false} today="2024-01-01" list={{ doc: undefined, loading: false, error: false }} />));
    expect(tid("bm-map")!.innerHTML).toBe(a);
  });
  it("tiền: nhập 200 triệu thì phần và mức lỗ đổi theo, và nhớ trên máy; nhập hỏng thì giữ số cũ", () => {
    show(kit.at[0] + 1);
    const box = host.querySelector<HTMLInputElement>("#bm-plan-n")!, type = (v: string) => act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, v); box.dispatchEvent(new Event("input", { bubbles: true })); });
    type("200");
    expect([...host.querySelectorAll(".bm-parts b")].map((x) => x.textContent)).toEqual(["10 triệu", "20 triệu", "50 triệu", "100 triệu", "20 triệu"]);
    expect(host.textContent).toContain("mức chịu lỗ dự kiến 15,6 triệu");
    expect(localStorage.getItem(PLAN_KEY)).toBe("200000000");
    type("abc");
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(localStorage.getItem(PLAN_KEY)).toBe("200000000");
    expect(WAYS[0].avg).toBeLessThan(WAYS[2].avg); // số đo T-261: chia bước chưa hơn
  });
  it("đang giữ mã thì 'Của bạn' đứng trên; đang phát lại thì không có phần tiền", () => {
    show(kit.at[1], { held: true });
    expect(tid("bm-mine")!.compareDocumentPosition(tid("bm-steps")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    show(kit.at[1]);
    expect(tid("bm-mine")!.compareDocumentPosition(tid("bm-steps")!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    show(kit.at[1], { replay: true });
    expect([tid("bm-plan"), tid("bm-mine")]).toEqual([null, null]);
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
