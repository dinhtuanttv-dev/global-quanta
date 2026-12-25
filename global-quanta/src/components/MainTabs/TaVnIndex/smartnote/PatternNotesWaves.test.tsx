// T-231 S3 — thẻ Smart Note của mô hình Pattern Scanner: đếm sóng Elliott sau cờ FEATURE_PSV2_EW (tắt: y như main).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NoteModel, PatternNotesDoc } from "../../../../hooks/usePatternNotes";

const S = vi.hoisted(() => ({ ew: false, models: [] as unknown[] }));
vi.mock("../../../../hooks/useMarketFeatures", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/useMarketFeatures")>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, psv2Ew: S.ew }) };
});
vi.mock("../../../../hooks/usePatternNotes", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/usePatternNotes")>();
  const bars = Array.from({ length: 80 }, (_, k) => {
    const d = new Date(Date.UTC(2020, 0, 1 + k)).toISOString().slice(0, 10);
    return [d, 90, 101, 79, 90, 1000] as [string, number, number, number, number, number];
  });
  return { ...real, usePatternNotes: () => ({ data: { symbol: "AAA", engine: "x", dataAsOf: "2020-03-20", priceBasis: null, hits: [{ source: "patterns", label: "Pattern Scanner", count: S.models.length }],
    models: S.models, bars: { daily: bars, weekly: [] }, disclaimer: "minh hoạ" } as unknown as PatternNotesDoc, error: undefined, isLoading: false }) };
});
import PatternNotesBlock from "./PatternNotesBlock";

const tri = (prices: number[], dir: "bull" | "bear" = "bull"): NoteModel => ({
  id: "patterns:D:SYM_TRIANGLE:2020-01-01", source: "patterns", sourceLabel: "Pattern Scanner v2", template: "SYM_TRIANGLE", title: "Tam giác đối xứng", family: "Tam giác",
  timeframe: "D", dir, status: "FORMING", statusLabel: "Đang hình thành", score: 50, window: { from: "2020-01-01", to: "2020-03-01" },
  points: prices.map((price, k) => ({ label: k % 2 ? `Đáy ${(k + 1) / 2}` : `Đỉnh ${k / 2 + 1}`, date: new Date(Date.UTC(2020, 0, 1 + k * 8)).toISOString().slice(0, 10), price })),
  lines: [], zones: [], levels: [], ratios: [], checks: [], plan: null, evidence: null,
} as NoteModel);
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; });
async function renderBlock() {
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el); roots.push(root);
  await act(async () => { root.render(<PatternNotesBlock ticker="AAA" drawnId={null} onDraw={() => {}} onSave={() => {}} />); });
  return el;
}
const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const caption = (el: HTMLElement) => [...el.querySelectorAll("figcaption")].map((x) => x.textContent ?? "");

describe("PatternNotesBlock × FEATURE_PSV2_EW", () => {
  beforeEach(() => { S.ew = false; S.models = []; });

  it("tắt: không có thẻ Đếm sóng, nhãn Đỉnh/Đáy, mẫu Pring như cũ", async () => {
    S.models = [tri([100, 80, 95, 84, 91, 87])];
    const el = await renderBlock();
    expect(q(el, "note-waves")).toBeNull();
    expect(q(el, "note-waves-mismatch")).toBeNull();
    expect(q(el, "note-points")!.textContent).toMatch(/^Đỉnh 1: 100/);
    expect(caption(el)).toContain("Mô hình mẫu — Tam giác đối xứng");
  });

  it("bật + khớp luật: thẻ Đếm sóng A–E, mẫu Elliott, điểm ghi sóng kèm tên cũ", async () => {
    S.ew = true; S.models = [tri([100, 80, 95, 84, 91, 87])];
    const el = await renderBlock();
    const card = q(el, "note-waves")!;
    expect(card).not.toBeNull();
    expect(q(card, "note-waves-seq")!.textContent).toBe("A · B · C · D · E");
    expect(card.textContent).toMatch(/mô tả, chưa kiểm định/);
    expect(card.textContent).toMatch(/Sóng D không vượt điểm khởi đầu sóng C · trang 31/);
    expect(q(card, "note-waves-invalid")!.textContent).toMatch(/Vô hiệu đếm sóng/);
    expect(caption(el)).toContain("Mô hình mẫu — Tam giác thu hẹp (đối xứng) · hướng lên");
    expect(q(el, "note-points")!.textContent).toMatch(/A \(Đáy 1\): 80/);
  });

  it("bật + không khớp luật: giải thích luật vi phạm, giữ Đỉnh/Đáy, mẫu Pring lật theo hướng xuống", async () => {
    S.ew = true; S.models = [tri([1582, 1933, 1776, 1895, 1651, 1874, 1677], "bear")];
    const el = await renderBlock();
    expect(q(el, "note-waves")).toBeNull();
    expect(q(el, "note-waves-mismatch")!.textContent).toMatch(/không khớp Tam giác thu hẹp/);
    expect(q(el, "note-points")!.textContent).toMatch(/^Đỉnh 1: 1\.582/);
    expect(caption(el)).toContain("Mô hình mẫu — Tam giác đối xứng");
    expect(q(el, "note-template-svg")).not.toBeNull();
  });
});
