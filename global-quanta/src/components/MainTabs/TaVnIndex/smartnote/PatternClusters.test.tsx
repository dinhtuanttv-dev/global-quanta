// T-233 R2 — Smart Note gom mô hình chồng nhau (cờ FEATURE_SN_V3): thẻ bộ lọc + chip Pring Insight. Tắt: y như main.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NoteModel, PatternNotesDoc, } from "../../../../hooks/usePatternNotes";
import type { PringInsightDoc } from "../../../../hooks/usePringInsight";
import type { PringInsightShape } from "../../../../lib/ta-command-center/chart/pringScene";

const S = vi.hoisted(() => ({ models: [] as unknown[], doc: null as unknown, explain: [] as unknown[][], explainImpl: null as null | ((s: string, ids: string[]) => Promise<unknown>) }));
vi.mock("../../../../hooks/useMarketFeatures", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/useMarketFeatures")>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, pringInsight: true, pringInsightV2: true }) };
});
vi.mock("../../../../hooks/usePatternNotes", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/usePatternNotes")>();
  return { ...real, explainPatternModels: (sym: string, ids: string[]) => { S.explain.push([sym, ids]); return S.explainImpl ? S.explainImpl(sym, ids) : Promise.reject(new Error("chưa cấu hình")); },
    usePatternNotes: () => ({ data: { symbol: "AAA", engine: "x", dataAsOf: "2026-12-20", priceBasis: null, hits: [{ source: "patterns", label: "Pattern Scanner", count: S.models.length }],
    models: S.models, bars: { daily: [], weekly: [] }, disclaimer: "minh hoạ" } as unknown as PatternNotesDoc, error: undefined, isLoading: false }) };
});
vi.mock("../../../../hooks/usePringInsight", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/usePringInsight")>();
  return { ...real, usePringInsight: () => ({ data: S.doc, error: undefined, isLoading: false }) };
});
import PatternNotesBlock from "./PatternNotesBlock";
import PringInsightBlock from "./PringInsightBlock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; });
async function mount(node: React.ReactElement) {
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el); roots.push(root);
  await act(async () => { root.render(node); });
  return el;
}
const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);

const note = (id: string, o: Partial<NoteModel> = {}): NoteModel => ({
  id, source: "patterns", sourceLabel: "Pattern Scanner v2", template: "SYM_TRIANGLE", title: "Tam giác đối xứng", family: "Tam giác",
  timeframe: "D", dir: "bull", status: "FORMING", statusLabel: "Đang hình thành", score: 50, window: { from: "2026-10-01", to: "2026-12-01" },
  points: [], lines: [], zones: [], levels: [], ratios: [], checks: [], plan: null, evidence: null, ...o,
} as NoteModel);
// Ba tam giác đối xứng gần như cùng đoạn nến (hai hướng) + một nêm riêng.
const NOTES = [
  note("A"),
  note("B", { dir: "bear", window: { from: "2026-10-05", to: "2026-12-01" } }),
  note("W", { template: "RISING_WEDGE", title: "Nêm tăng", window: { from: "2026-06-01", to: "2026-07-01" } }),
  note("C", { dir: "bear", window: { from: "2026-10-01", to: "2026-11-25" } }),
];
const ids = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>("li[data-note-id]")].map((x) => x.dataset.noteId);

describe("Thẻ bộ lọc — gom mô hình chồng nhau", () => {
  beforeEach(() => { S.models = NOTES; });

  it("tắt (mặc định): 4 thẻ như main, không có nút biến thể", async () => {
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} />);
    expect(ids(el)).toEqual(["A", "B", "W", "C"]);
    expect(q(el, "note-cluster-toggle")).toBeNull();
  });

  it("bật: một thẻ đại diện A + '2 biến thể', nêm giữ riêng; bấm mở hiện B, C dạng biến thể", async () => {
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} cluster />);
    expect(ids(el)).toEqual(["A", "W"]);
    expect(q(el, "note-cluster")?.dataset.clusterSize).toBe("3");
    expect(q(el, "note-cluster-toggle")?.textContent).toContain("2 biến thể chồng nhau");
    await act(async () => { q(el, "note-cluster-toggle")!.click(); });
    expect(ids(el)).toEqual(["A", "B", "C", "W"]);
    expect([...el.querySelectorAll<HTMLElement>('li[data-note-variant="1"]')].map((x) => x.dataset.noteId)).toEqual(["B", "C"]);
  });

  it("bật: biến thể đang vẽ trên chart tự hiện (không mất thẻ người dùng đã chọn)", async () => {
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId="C" onDraw={() => {}} onSave={() => {}} cluster />);
    expect(ids(el)).toContain("C");
  });
});

describe("SN-PIN — nút ghim trên thẻ mô hình", () => {
  beforeEach(() => { S.models = [note("A"), note("W1", { template: "RISING_WEDGE", title: "Nêm tăng", window: { from: "2026-06-01", to: "2026-08-01" } })]; });

  it("không truyền onPin (cờ tắt): không có nút ghim, không có nhãn Đã ghim", async () => {
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} />);
    expect(q(el, "note-pin")).toBeNull();
    expect(q(el, "note-pinned-badge")).toBeNull();
  });

  it("ghim thẻ đang mở -> onPin(mô hình); thẻ đã ghim có nhãn + nút Bỏ ghim -> onPin(null)", async () => {
    const got: (string | null)[] = [];
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} pinnedId={null} onPin={(m) => got.push(m ? m.id : null)} />);
    const btn = q(el, "note-pin")!;
    expect(btn.textContent).toContain("Ghim lên chart");
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    await act(async () => { btn.click(); });
    expect(got).toEqual(["A"]);
    const el2 = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} pinnedId="A" onPin={(m) => got.push(m ? m.id : null)} />);
    expect(el2.querySelectorAll('[data-testid="note-pinned-badge"]').length).toBe(1);
    expect(el2.querySelector('[data-note-id="A"] [data-testid="note-pinned-badge"]')).not.toBeNull();
    const b2 = q(el2, "note-pin")!;
    expect(b2.textContent).toContain("Bỏ ghim");
    expect(b2.getAttribute("aria-pressed")).toBe("true");
    await act(async () => { b2.click(); });
    expect(got).toEqual(["A", null]);
  });
});

describe("Độ chuẩn hình (R3) — sắp xếp + thẻ đầu", () => {
  const lv = [{ label: "Phá vỡ", kind: "pivot", price: 100 }, { label: "Mục tiêu 1", kind: "target", price: 120 }, { label: "Dừng lỗ", kind: "stop", price: 90 }] as NoteModel["levels"];
  const good = [{ label: "a", ok: true }, { label: "b", ok: true }, { label: "c", ok: true }, { label: "d", ok: false }];
  const MODELS = [
    note("FAIL", { status: "FAILED", statusLabel: "Thất bại", levels: lv, checks: good, window: { from: "2025-01-01", to: "2025-02-01" } }),
    note("LOW", { template: "RISING_WEDGE", levels: lv, checks: [{ label: "a", ok: false }, { label: "b", ok: true }], window: { from: "2025-03-01", to: "2025-04-01" } }),
    note("BEST", { template: "FLAG", title: "Cờ", levels: lv, checks: good, window: { from: "2025-05-01", to: "2025-06-01" } }),
  ];
  beforeEach(() => { S.models = MODELS; });

  it("tắt: thứ tự Gateway, không có thẻ đầu, không có chip Chuẩn hình", async () => {
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} />);
    expect(ids(el)).toEqual(["FAIL", "LOW", "BEST"]);
    expect(q(el, "note-top-shape")).toBeNull();
    expect(q(el, "note-shape")).toBeNull();
    expect(q(el, "note-ai-explain")).toBeNull();
  });

  it("R4 bật: nút AI chỉ gửi id 3 mô hình đầu theo thứ tự chuẩn hình; hiện câu + nhãn + số câu bị bỏ", async () => {
    S.explain = [];
    S.explainImpl = async (sym, ids) => ({ symbol: sym, ids, sentences: ["Cờ đạt 3/4 tiêu chí sách."], dropped: { banned: 1, numbers: 1 }, model: "gemini-x", dataAsOf: "2026-12-20", at: "x", label: "AI diễn giải từ số đã tính · Mô tả, chưa kiểm định" });
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} shape />);
    expect(q(el, "note-ai-explain-result")).toBeNull();
    expect(S.explain.length).toBe(0);
    await act(async () => { q(el, "note-ai-explain-btn")!.click(); });
    expect(S.explain).toEqual([["AAA", ["BEST", "LOW", "FAIL"]]]);
    expect(q(el, "note-ai-explain-result")!.textContent).toContain("Cờ đạt 3/4 tiêu chí sách.");
    expect(q(el, "note-ai-explain-result")!.textContent).toContain("Mô tả, chưa kiểm định");
    expect(q(el, "note-ai-explain-dropped")!.textContent).toContain("đã bỏ 2 câu");
  });

  it("R4: lỗi từ Gateway hiện tại chỗ, nút vẫn bấm lại được", async () => {
    S.explainImpl = async () => { throw new Error("Đã hết lượt AI diễn giải hôm nay trên Gateway."); };
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} shape />);
    await act(async () => { q(el, "note-ai-explain-btn")!.click(); });
    expect(q(el, "note-ai-explain-error")!.textContent).toContain("hết lượt");
    expect((q(el, "note-ai-explain-btn") as HTMLButtonElement).disabled).toBe(false);
  });

  it("bật: còn hiệu lực + điểm cao lên đầu, thất bại xuống cuối; thẻ đầu ghi từng thành phần và nhãn mô tả", async () => {
    const el = await mount(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} shape />);
    expect(ids(el)).toEqual(["BEST", "LOW", "FAIL"]);
    const top = q(el, "note-top-shape")!;
    expect(top.textContent).toContain("Cờ");
    expect(q(el, "note-top-shape-parts")!.textContent).toContain("Tiêu chí sách: 3/4 đạt");
    expect(q(el, "note-top-shape-parts")!.textContent).toContain("đúng chiều");
    expect(top.textContent).toContain("không phải xác suất thắng");
    expect(top.textContent).toContain("Mô tả, chưa kiểm định");
    expect([...el.querySelectorAll('[data-testid="note-shape"]')].map((x) => x.textContent)).toEqual(["Chuẩn hình 85/100 · còn hiệu lực", "Chuẩn hình 70/100 · còn hiệu lực", "Chuẩn hình 85/100 · thất bại / hết hiệu lực"]);
  });
});

const shape = (key: string, o: Partial<PringInsightShape> = {}): PringInsightShape => ({
  key, kind: "forming", type: "SYM_TRIANGLE", label: "Tam giác đối xứng", dir: "bull", role: "continuation", stateLabel: "Đang hình thành",
  startDate: "2026-10-01", endDate: "2026-12-01", points: [], lines: [], breakout: null, failLevel: null, targets: [24000],
  levelNow: 22100, distancePct: -2, invalidation: 20500, apexBarsAhead: 5, scenario: { trigger: 22100, target: 24000, invalidation: 20500 }, ...o,
} as PringInsightShape);
const model = { engine: "pring-forecast/PCF-1", horizon: 60, dataTo: "2024-12-31", n: 1, label: "Mô tả, chưa kiểm định", skill: { holdout: "2022..2024", train: "2014..2021", nTrain: 1, nTest: 1, brierSkill9: 0.03, brierSkillDir: 0.008, logLossGain: 0.08 } };
const DOC = {
  symbol: "AAA", label: "Mô tả, chưa kiểm định", dataAsOf: "2026-12-20", priceBasis: "ADJUSTED", eligibleNow: true,
  context: { bullTrap: null, bearTrap: null, whipsaw: null, chain: [] }, baseline: { excessPct: 0 },
  forecast: { forming: [], next: null, model }, consensus: null, ob: { zones: [], verdict: null, ready: true },
  geometry: { dataAsOf: "2026-12-20", mainKey: "F1", patterns: [
    shape("F1"), shape("F2", { dir: "bear", role: "reversal", startDate: "2026-10-05" }), shape("F3", { dir: "bear", role: "reversal", endDate: "2026-11-25" }),
    shape("D1", { type: "DOUBLE_TOP", label: "Đỉnh đôi", dir: "bear", startDate: "2026-05-01", endDate: "2026-06-10" }),
  ] },
} as unknown as PringInsightDoc;
const chips = (el: HTMLElement) => [...(q(el, "pring-main-list")?.querySelectorAll("button[aria-pressed]") ?? [])].filter((b) => b.getAttribute("data-testid") !== "pring-variants-toggle");

describe("Chip Pring Insight — gom mô hình chồng nhau", () => {
  beforeEach(() => { S.doc = DOC; });

  it("tắt: 4 chip như main", async () => {
    const el = await mount(<PringInsightBlock ticker="AAA" onMarkers={() => {}} timeframe="D" />);
    expect(chips(el)).toHaveLength(4);
    expect(q(el, "pring-variants-toggle")).toBeNull();
  });

  it("bật: 2 chip (tam giác +2, đỉnh đôi); nút 'Hiện 2 biến thể' mở đủ 4 chip", async () => {
    const el = await mount(<PringInsightBlock ticker="AAA" onMarkers={() => {}} timeframe="D" cluster />);
    expect(chips(el)).toHaveLength(2);
    expect(q(el, "pring-chip-variants")?.textContent).toBe("+2");
    expect(q(el, "pring-variants-toggle")?.textContent).toBe("Hiện 2 biến thể chồng nhau");
    await act(async () => { q(el, "pring-variants-toggle")!.click(); });
    expect(chips(el)).toHaveLength(4);
    expect(q(el, "pring-chip-variants")).toBeNull();
  });
});
