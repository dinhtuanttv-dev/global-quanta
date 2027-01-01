// Blueprint "2 tab con" (03/12/2026): tab Kỹ thuật = 1. Phân tích kỹ thuật (chart) + 2. Bộ Lọc (7 bộ lọc, lazy mount + keep-alive).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Panel nặng -> bản giả nhẹ. Bản giả bộ lọc có 2 nút để gọi onSelectTicker / onOpenVision như bảng thật.
vi.mock("./TaCommandCenterTab", () => ({
  default: ({ ticker, noteFocus }: { ticker: string; noteFocus?: { source: string } | null }) => <div data-testid="mock-chart" data-focus={noteFocus?.source ?? ""}>chart:{ticker}</div>,
}));
vi.mock("./TickerSelector", () => ({ default: () => null, DEFAULT_TA_SYMBOL: "VNINDEX" }));
vi.mock("../../../services/marketDataClient", () => ({ isMarketGatewayEnabled: () => true }));
type FilterProps = { onSelectTicker: (s: string, h?: null) => void; onOpenVision: (s: string) => void };
const { fakeFilter } = vi.hoisted(() => ({
  fakeFilter: (name: string) => ({
    default: ({ onSelectTicker, onOpenVision }: FilterProps) => (
      <div data-testid={`mock-${name}`}>
        <button type="button" data-testid={`pick-${name}`} onClick={() => onSelectTicker("FPT", null)}>chọn</button>
        <button type="button" data-testid={`vision-${name}`} onClick={() => onOpenVision("HPG")}>vision</button>
      </div>
    ),
  }),
}));
vi.mock("./PatternScannerPanel", () => fakeFilter("pattern"));
vi.mock("./AIPatternFinder/Panel", () => fakeFilter("finder"));
vi.mock("./ConvergencePanelV2", () => fakeFilter("convergence"));
vi.mock("./GoldenSepaPanel", () => fakeFilter("golden"));
vi.mock("./SepaPanel", () => fakeFilter("sepa"));
vi.mock("./TechnicalFilterPanel", () => fakeFilter("technical"));
vi.mock("./AIChartVision", () => ({ default: ({ ticker }: { ticker: string }) => <div data-testid="mock-aichart">vision:{ticker}</div> }));
vi.mock("./Cong0Panel", () => ({ default: () => null }));
vi.mock("./ihs/IhsFilterPanel", () => ({
  default: ({ onSelectTicker }: { onSelectTicker: (s: string) => void }) => (
    <div data-testid="mock-ihs"><button type="button" data-testid="pick-ihs" onClick={() => onSelectTicker("DGC")}>chọn</button></div>
  ),
}));
// Công tắc Gateway (/api/market/features): mặc định như main (Cổng 0 bật, Cycle3D tắt); từng test bật Cycle3D khi cần.
const { features } = vi.hoisted(() => ({ features: { patternFinder: false, cong0: true, cycle3d: false, journal: false, ihs: false } }));
vi.mock("../../../hooks/useMarketFeatures", () => ({ useMarketFeatures: () => features, FEATURES_DEFAULT: { cong0: true, cycle3d: false, journal: false } }));
vi.mock("./Cycle3DPanel", () => ({
  default: ({ onSelectTicker }: { onSelectTicker: (s: string) => void }) => (
    <div data-testid="mock-c3d"><button type="button" data-testid="pick-c3d" onClick={() => onSelectTicker("VNM")}>chọn</button></div>
  ),
}));

import TaVnIndexTab from "./TaVnIndexTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: ReturnType<typeof createRoot>[] = [];
async function render() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => { root.render(<TaVnIndexTab />); });
  return el;
}
const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = async (node: HTMLElement | null) => { await act(async () => { node!.click(); }); };
const key = async (node: HTMLElement | null, k: string) => {
  await act(async () => { node!.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true })); });
};

beforeEach(() => { features.patternFinder = false; features.cycle3d = false; features.ihs = false; window.history.replaceState(null, "", "/?tab=phan-tich-ky-thuat"); });
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; });

describe("TaVnIndexTab — 2 tab con", () => {
  it("PF-01: chỉ thêm bộ quét khi bật, End mở đúng panel và Home quay lại", async () => {
    features.patternFinder = true;
    const el = await render();
    await click(q(el,"ta-subtab-filters"));
    const tabs = q(el,"ta-filter-tabs")!.querySelectorAll<HTMLElement>('[role="tab"]');
    expect(tabs.length).toBe(8);
    await key(tabs[0],"End");
    expect(tabs[7].getAttribute("aria-selected")).toBe("true");
    expect(q(el,"mock-finder")).not.toBeNull();
    await key(tabs[7],"Home");
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
  });
  it("chuẩn kính tối (T-011, 01 §7): gốc tab có .ta-glass; tab con vẫn là .q-subtab (CSS đổi dáng, không đổi cấu trúc / aria)", async () => {
    const el = await render();
    const root = el.querySelector('[data-testid="ta-glass-root"]')!;
    expect(root.classList.contains("ta-glass")).toBe(true);
    expect(root.classList.contains("ta-vnindex-tab")).toBe(true);
    expect(root.querySelectorAll('.q-subtabs [role="tab"].q-subtab').length).toBe(2);
  });
  it("mặc định mở 1. Phân tích kỹ thuật; tab Bộ Lọc chưa dựng (lazy mount); link cũ không bị ghi thêm tham số", async () => {
    const el = await render();
    expect(q(el, "ta-subtab-analysis")!.getAttribute("aria-selected")).toBe("true");
    expect(q(el, "ta-subtab-filters")!.textContent).toContain("Bộ Lọc");
    expect(q(el, "ta-subtab-filters")!.textContent).toContain("7");
    expect(q(el, "ta-analysis-pane")!.style.display).toBe("");
    expect(q(el, "mock-chart")).not.toBeNull();
    expect(q(el, "ta-filters-pane")).toBeNull();
    expect(window.location.search).toBe("?tab=phan-tich-ky-thuat");
  });

  it("bấm 2. Bộ Lọc -> dựng 7 bộ lọc; quay lại tab 1 -> tab Bộ Lọc vẫn trong DOM, display:none (keep-alive)", async () => {
    const el = await render();
    await click(q(el, "ta-subtab-filters"));
    const pane = q(el, "ta-filters-pane")!;
    expect(pane).not.toBeNull();
    expect(pane.style.display).toBe("");
    expect(pane.querySelectorAll('[role="tab"][data-subtab]').length).toBe(7);
    expect(q(el, "mock-pattern")).not.toBeNull();
    expect(q(el, "ta-analysis-pane")!.style.display).toBe("none");
    expect(new URLSearchParams(window.location.search).get("sub")).toBe("filters");
    expect(new URLSearchParams(window.location.search).get("tab")).toBe("phan-tich-ky-thuat");

    await click(q(el, "ta-subtab-analysis"));
    expect(q(el, "ta-filters-pane")).toBe(pane);
    expect(pane.style.display).toBe("none");
    expect(q(el, "ta-analysis-pane")!.style.display).toBe("");
  });

  it("onSelectTicker từ bộ lọc -> về tab 1, đổi mã, hiện nút Quay lại Bộ Lọc", async () => {
    const el = await render();
    await click(q(el, "ta-subtab-filters"));
    await click(el.querySelector<HTMLElement>('[data-subtab="golden"]'));
    await click(q(el, "pick-golden"));
    expect(q(el, "ta-subtab-analysis")!.getAttribute("aria-selected")).toBe("true");
    expect(q(el, "mock-chart")!.textContent).toBe("chart:FPT");
    const bar = q(el, "ta-return-filter")!;
    expect(bar.textContent).toContain("FPT");
    expect(bar.textContent).toContain("Golden SEPA");

    await click(q(el, "ta-return-filter-back"));
    expect(q(el, "ta-subtab-filters")!.getAttribute("aria-selected")).toBe("true");
    expect(el.querySelector('[data-subtab="golden"]')!.getAttribute("aria-selected")).toBe("true");
    await click(q(el, "ta-subtab-analysis"));
    await click(q(el, "ta-return-filter-close"));
    expect(q(el, "ta-return-filter")).toBeNull();
  });

  it("onOpenVision -> AI Chart Vision ngay trong tab Bộ Lọc (không về chart)", async () => {
    const el = await render();
    await click(q(el, "ta-subtab-filters"));
    await click(q(el, "vision-pattern"));
    expect(q(el, "ta-subtab-filters")!.getAttribute("aria-selected")).toBe("true");
    expect(q(el, "ta-filters-pane")!.style.display).toBe("");
    expect(q(el, "mock-aichart")!.textContent).toBe("vision:HPG");
    expect(el.querySelector('[data-subtab="aichart"]')!.getAttribute("aria-selected")).toBe("true");
    expect(new URLSearchParams(window.location.search).get("screener")).toBe("aichart");
  });

  it("phím ← → trên thanh tab con cấp 1 chuyển tab và chuyển focus", async () => {
    const el = await render();
    q(el, "ta-subtab-analysis")!.focus();
    await key(q(el, "ta-subtab-analysis"), "ArrowRight");
    expect(q(el, "ta-subtab-filters")!.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(q(el, "ta-subtab-filters"));
    await key(q(el, "ta-subtab-filters"), "ArrowLeft");
    expect(q(el, "ta-subtab-analysis")!.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(q(el, "ta-subtab-analysis"));
    await key(q(el, "ta-subtab-analysis"), "ArrowLeft");
    expect(q(el, "ta-subtab-filters")!.getAttribute("aria-selected")).toBe("true");
  });

  it("link ?sub=filters&screener=sepa mở thẳng tab Bộ Lọc ở SEPA; screener lạ -> Pattern Scanner", async () => {
    window.history.replaceState(null, "", "/?tab=phan-tich-ky-thuat&sub=filters&screener=sepa");
    let el = await render();
    expect(q(el, "ta-filters-pane")!.style.display).toBe("");
    expect(q(el, "mock-sepa")).not.toBeNull();
    act(() => { for (const r of roots.splice(0)) r.unmount(); });
    window.history.replaceState(null, "", "/?tab=phan-tich-ky-thuat&sub=filters&screener=xyz");
    el = await render();
    expect(q(el, "mock-pattern")).not.toBeNull();
  });
});

describe("TaVnIndexTab — tab Chu kỳ 3D (Cycle3D v1.3, FEATURE_CYCLE3D)", () => {
  it("công tắc tắt: thanh tab y như main (2 tab), không có khung Chu kỳ 3D; ?sub=cycle3d rơi về tab 1", async () => {
    window.history.replaceState(null, "", "/?tab=phan-tich-ky-thuat&sub=cycle3d");
    const el = await render();
    expect(el.querySelectorAll('.q-subtabs [role="tab"]').length).toBe(2);
    expect(q(el, "ta-subtab-cycle3d")).toBeNull();
    expect(q(el, "ta-cycle3d-pane")).toBeNull();
    expect(q(el, "ta-subtab-analysis")!.getAttribute("aria-selected")).toBe("true");
  });
  it("công tắc bật: tab Chu kỳ 3D đứng CẠNH Bộ Lọc, dựng khi mở lần đầu rồi giữ; chọn mã -> chart, Quay lại về Chu kỳ 3D", async () => {
    features.cycle3d = true;
    const el = await render();
    const tabs = [...el.querySelectorAll<HTMLElement>('.q-subtabs [role="tab"]')].map((b) => b.dataset.testid);
    expect(tabs).toEqual(["ta-subtab-analysis", "ta-subtab-filters", "ta-subtab-cycle3d"]);
    expect(q(el, "ta-cycle3d-pane")).toBeNull();
    await click(q(el, "ta-subtab-cycle3d"));
    const pane = q(el, "ta-cycle3d-pane")!;
    expect(pane.style.display).toBe("");
    expect(new URLSearchParams(window.location.search).get("sub")).toBe("cycle3d");
    await click(q(el, "pick-c3d"));
    expect(q(el, "mock-chart")!.textContent).toBe("chart:VNM");
    expect(q(el, "ta-subtab-analysis")!.getAttribute("aria-selected")).toBe("true");
    expect(q(el, "ta-cycle3d-pane")).toBe(pane);
    expect(q(el, "ta-return-filter")!.textContent).toContain("Chu kỳ 3D");
    await click(q(el, "ta-return-filter-back"));
    expect(q(el, "ta-subtab-cycle3d")!.getAttribute("aria-selected")).toBe("true");
  });
  it("phím mũi tên đi vòng qua cả 3 tab khi bật", async () => {
    features.cycle3d = true;
    const el = await render();
    await key(q(el, "ta-subtab-analysis"), "ArrowLeft");
    expect(q(el, "ta-subtab-cycle3d")!.getAttribute("aria-selected")).toBe("true");
  });
  it("Bộ Lọc không còn chứa Cycle3D (chuyển sang tab riêng)", async () => {
    features.cycle3d = true;
    const el = await render();
    await click(q(el, "ta-subtab-filters"));
    expect(q(el, "ta-filters-pane")!.querySelector('[data-testid="mock-c3d"]')).toBeNull();
  });
});

describe("TaVnIndexTab — Vai đầu vai ngược trong CAN SLIM (IH5, FEATURE_IHS)", () => {
  const openCanSlim = async () => {
    window.history.replaceState(null, "", "/?tab=phan-tich-ky-thuat&sub=filters&screener=camslim");
    return render();
  };
  it("công tắc tắt: CAN SLIM y như main — không có thanh Cốc tay cầm | Vai đầu vai ngược, chỉ bảng Cốc tay cầm", async () => {
    const el = await openCanSlim();
    expect(q(el, "mock-technical")).not.toBeNull();
    expect(q(el, "cs-pattern-tabs")).toBeNull();
    expect(q(el, "mock-ihs")).toBeNull();
  });
  it("công tắc bật: thanh 2 tab, mặc định Cốc tay cầm; bấm Vai đầu vai ngược -> bảng IHS; chọn mã -> về chart", async () => {
    features.ihs = true;
    const el = await openCanSlim();
    const bar = q(el, "cs-pattern-tabs")!;
    expect(bar).not.toBeNull();
    const tabs = bar.querySelectorAll<HTMLElement>('[role="tab"]');
    expect([...tabs].map((t) => t.textContent)).toEqual(["Cốc tay cầm", "Vai đầu vai ngược"]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(q(el, "mock-technical")).not.toBeNull();
    await click(bar.querySelector<HTMLElement>('[data-cs-view="ihs"]'));
    expect(q(el, "mock-ihs")).not.toBeNull();
    expect(q(el, "mock-technical")).toBeNull();
    await click(q(el, "pick-ihs"));
    expect(q(el, "ta-subtab-analysis")!.getAttribute("aria-selected")).toBe("true");
    expect(q(el, "mock-chart")!.textContent).toBe("chart:DGC");
    expect(q(el, "mock-chart")!.dataset.focus).toBe("ihs");
  });
  it("công tắc bật, đang ở Cốc tay cầm: chọn mã -> Smart Note mở nhóm CAN SLIM như trước", async () => {
    features.ihs = true;
    const el = await openCanSlim();
    await click(q(el, "pick-technical"));
    expect(q(el, "mock-chart")!.dataset.focus).toBe("camslim");
  });
  it("công tắc bật nhưng ở bộ lọc khác: không có thanh mẫu hình", async () => {
    features.ihs = true;
    window.history.replaceState(null, "", "/?tab=phan-tich-ky-thuat&sub=filters&screener=sepa");
    const el = await render();
    expect(q(el, "cs-pattern-tabs")).toBeNull();
  });
});
