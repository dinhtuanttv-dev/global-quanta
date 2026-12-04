// "Mẫu Wyckoff" trong Bộ lọc Hợp lưu (docs/wyckoff-pro/30): lọc thuần, không đổi điểm / thứ tự, nhãn thử nghiệm, khối chuyên sâu.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { staleSpringSeries } from "../../../../lib/quant-core/__fixtures__/wyckoffSeries";
import { convergenceAt } from "../../../../lib/quant-core/convergence";
import type { WyScreen, WyScreenFrame } from "../../../../lib/quant-core/wyckoffPro/screen";
import type { ConvergenceDoc, ConvergenceRow } from "../../../../hooks/useConvergenceV2";
import { WY_FILTER_ALL, wyProMatches } from "./WyckoffProScreen";

const bars = staleSpringSeries(0).map((b) => ({ ...b, open: b.open * 1000, high: b.high * 1000, low: b.low * 1000, close: b.close * 1000, value: 1e10 }));
const conv = convergenceAt(bars)!;
const fr = (o: Partial<WyScreenFrame> = {}): WyScreenFrame => ({ kind: "undetermined", side: null, phase: "B", status: "active", start: "2026-06-01", end: null, support: 10, resistance: 12, last: null, match: null, ...o });
const scr = (o: Partial<WyScreen> = {}): WyScreen => ({ version: "wy-screen-1", engine: "wy-pro-1.0", asOf: "2026-12-04", D: fr(), W: fr(), dw: "open", weeks: 150, ...o });
const ACC1 = scr({ D: fr({ kind: "accumulation", side: "long", phase: "D", match: { id: "acc-1", short: "Tích luỹ #1", matched: 5, total: 6, next: "LPS" } }), dw: "same" });
const DIST2 = scr({ D: fr({ kind: "distribution", side: "short", phase: "C", match: { id: "dist-2", short: "Phân phối #2", matched: 2, total: 5, next: "SOW" } }), dw: "opposite" });
const row = (ticker: string, score: number, wyckoffPro: WyScreen | null | undefined): ConvergenceRow => ({
  ticker, name: ticker, sector: "X", status: conv.status, grade: conv.grade, side: conv.side, date: conv.dataAsOf,
  metrics: { score, close: conv.close, side: conv.side }, components: conv.components, zone: conv.zone, levels: conv.levels,
  wyckoff: conv.wyckoff, liquidityCapacity: conv.liquidity.capacity, plan: null, version: conv.version, wyckoffPro,
});
const doc: ConvergenceDoc = {
  strategy: "convergence", engine: "convergence-v2/H1", generatedAt: "2026-12-04T08:45:00Z", dataAsOf: conv.dataAsOf,
  universeCount: 3, scannedCount: 3, resultCount: 3,
  results: [row("AAA", 70, ACC1), row("BBB", 60, DIST2), row("CCC", 50, scr())],
  evidence: { label: "PENDING", reason: "chờ", all: { n: 0 } }, skipped: [], disclaimer: "",
};
vi.mock("../../../../hooks/useConvergenceV2", () => ({ useConvergenceV2: () => ({ data: doc, error: undefined, isLoading: false, refresh: () => {} }) }));
vi.mock("../../../../hooks/useTaSeries", () => ({ useTaSeries: () => ({ bars, isLoading: false, error: undefined, priceBasis: "ADJUSTED_CUMULATIVE", corporateActions: [], warnings: [], quality: {} }) }));
vi.mock("../../../../hooks/useVolumeAnalysis", () => ({ useVolumeAnalysis: () => ({ data: undefined }) }));
const { default: ConvergencePanelV2 } = await import("../ConvergencePanelV2");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
function render(ui: React.ReactElement) {
  const el = document.createElement("div"); document.body.appendChild(el);
  root = createRoot(el); act(() => root!.render(ui)); return el;
}
const pick = (el: Element, id: string, v: string) => act(() => {
  const s = el.querySelector(`[data-testid="${id}"]`) as HTMLSelectElement;
  s.value = v; s.dispatchEvent(new Event("change", { bubbles: true }));
});
const tickers = (el: Element) => [...el.querySelectorAll('[data-testid="convergence-row"]')].map((r) => r.querySelector("button")!.textContent);

describe("wyProMatches", () => {
  it("bộ lọc tắt → giữ mọi dòng, kể cả bản quét cũ chưa có wyckoffPro", () => {
    expect(wyProMatches(undefined, WY_FILTER_ALL)).toBe(true);
    expect(wyProMatches(null, WY_FILTER_ALL)).toBe(true);
  });
  it("lọc theo mẫu / có mẫu / pha / Ngày↔Tuần / ngưỡng khớp", () => {
    expect(wyProMatches(ACC1, { ...WY_FILTER_ALL, schematic: "acc-1" })).toBe(true);
    expect(wyProMatches(DIST2, { ...WY_FILTER_ALL, schematic: "acc-1" })).toBe(false);
    expect(wyProMatches(scr(), { ...WY_FILTER_ALL, schematic: "any" })).toBe(false);
    expect(wyProMatches(DIST2, { ...WY_FILTER_ALL, phase: "C" })).toBe(true);
    expect(wyProMatches(DIST2, { ...WY_FILTER_ALL, dw: "same" })).toBe(false);
    expect(wyProMatches(ACC1, { ...WY_FILTER_ALL, minFit: 0.75 })).toBe(true);
    expect(wyProMatches(DIST2, { ...WY_FILTER_ALL, minFit: 0.5 })).toBe(false);
    expect(wyProMatches(null, { ...WY_FILTER_ALL, phase: "B" })).toBe(false);
    expect(wyProMatches(ACC1, { ...WY_FILTER_ALL, tf: "W", phase: "D" })).toBe(false);
  });
  it("T-010: lọc Ngày↔Tuần không phụ thuộc khung đang chọn (khung Tuần + \"Không có\" giữ mã không có cấu trúc Tuần)", () => {
    const noW = scr({ W: null, dw: "none" });
    expect(wyProMatches(noW, { ...WY_FILTER_ALL, tf: "W", dw: "none" })).toBe(true);
    expect(wyProMatches(noW, { ...WY_FILTER_ALL, tf: "W", dw: "none", phase: "B" })).toBe(false);
    expect(wyProMatches(ACC1, { ...WY_FILTER_ALL, tf: "W", dw: "same" })).toBe(true);
  });
});

describe("Bộ lọc Hợp lưu × Mẫu Wyckoff", () => {
  it("có thanh lọc + cột thử nghiệm; lọc không đổi điểm và thứ tự", () => {
    const el = render(<ConvergencePanelV2 onSelectTicker={() => {}} />);
    expect(el.querySelector('[data-testid="wypro-filters"]')?.textContent).toContain("không tính điểm");
    expect(el.querySelectorAll('[data-testid="wypro-cell"]')).toHaveLength(3);
    expect(tickers(el)).toEqual(["AAA", "BBB", "CCC"]);
    const scores = () => [...el.querySelectorAll('[data-testid="convergence-row"]')].map((r) => r.querySelector("span.font-mono.font-bold")?.textContent);
    expect(scores()).toEqual(["70", "60", "50"]);
    pick(el, "wypro-schematic", "any");
    expect(tickers(el)).toEqual(["AAA", "BBB"]);
    expect(scores()).toEqual(["70", "60"]);
    pick(el, "wypro-dw", "same");
    expect(tickers(el)).toEqual(["AAA"]);
    expect(el.querySelector('[data-testid="wypro-count"]')?.textContent).toBe("1 mã");
  });
  it("bảng chuyên sâu có khối Mẫu Wyckoff: mẫu, bước tiếp theo, cảnh báo WY-r1, giải thích khác Wyckoff v2", () => {
    const el = render(<ConvergencePanelV2 onSelectTicker={() => {}} />);
    act(() => (el.querySelector('[aria-label="Phân tích chuyên sâu AAA"]') as HTMLElement).click());
    const deep = el.querySelector('[data-testid="wypro-deep"]')!.textContent!;
    expect(deep).toContain("Tích luỹ #1");
    expect(deep).toContain("khớp 5/6");
    expect(deep).toContain("LPS");
    expect(deep).toContain("WY-r1 KHÔNG ĐẠT");
    expect(deep).toContain("Wyckoff v2 (vùng nén)");
  });
  it("T-010: nhãn \"open\" nói một trong hai khung chưa rõ phía", () => {
    const el = render(<ConvergencePanelV2 onSelectTicker={() => {}} />);
    act(() => (el.querySelector('[aria-label="Phân tích chuyên sâu CCC"]') as HTMLElement).click());
    expect(el.querySelector('[data-testid="wypro-deep"]')!.textContent).toContain("Ngày hoặc Tuần chưa rõ phía");
  });
});
