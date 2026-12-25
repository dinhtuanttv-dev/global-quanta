// T-237 G1/G2/G4 — trình bày thẻ Smart Note: mức giá đứng đầu thẻ, ngày dd/mm/yyyy, cảnh báo engine, nhãn mức không đè nhau.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { NoteModel, PatternNotesDoc } from "../../../../hooks/usePatternNotes";
import { pctFromPivot, spreadLabels, svgFont, vnDay } from "../../../../lib/ta-command-center/patternNotes/noteFormat";

const S = vi.hoisted(() => ({ doc: null as unknown }));
vi.mock("../../../../hooks/usePatternNotes", async (orig) => ({
  ...(await orig<typeof import("../../../../hooks/usePatternNotes")>()),
  usePatternNotes: () => ({ data: S.doc, error: undefined, isLoading: false }),
}));
import PatternNotesBlock from "./PatternNotesBlock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; });

const model: NoteModel = {
  id: "m1", source: "patterns", sourceLabel: "Pattern Scanner", title: "Hai đáy", family: "Đảo chiều", score: 50, window: { from: "2026-09-04", to: "2026-12-25" }, template: "DOUBLE_BOTTOM", dir: "bull",
  status: "FORMING", statusLabel: "Đang hình thành", timeframe: "W",
  points: [{ label: "Đáy 1", date: "2026-09-04", price: 54038 }, { label: "Đáy 2", date: "2026-11-06", price: 55000 }],
  lines: [], levels: [{ label: "Biên hôm nay", price: 60000, kind: "pivot" }, { label: "Mục tiêu 1", price: 70155, kind: "target" }, { label: "Dừng lỗ", price: 59900, kind: "stop" }],
  zones: [], ratios: [], checks: [{ label: "Có xu hướng trước", ok: true }, { label: "Khối lượng tăng", ok: null }],
  plan: null, evidence: null, asOf: "2026-12-25", warnings: ["Ngược xu hướng chính"], partialWeek: true,
};
const doc: PatternNotesDoc = {
  symbol: "AAA", engine: "t", dataAsOf: "2026-12-25", priceBasis: null, hits: [{ source: "patterns", label: "Pattern Scanner", count: 1 }],
  models: [model], bars: { daily: [], weekly: [] }, disclaimer: "Mô tả, chưa kiểm định.",
};
function card() {
  S.doc = doc;
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el); roots.push(root);
  act(() => { root.render(<PatternNotesBlock ticker="AAA" drawnId="m1" onDraw={() => {}} onSave={() => {}} />); });
  return el.querySelector<HTMLElement>('[data-note-id="m1"]')!;
}
const by = (el: Element, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe("thẻ Smart Note (T-237 G1/G2)", () => {
  it("mức giá nằm trước hình vẽ và checklist, có % so với đường phá vỡ, ngày dd/mm/yyyy", () => {
    const el = card();
    const levels = by(el, "note-levels")!;
    expect(levels).not.toBeNull();
    expect(levels.compareDocumentPosition(by(el, "note-template-svg")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(levels.textContent).toContain("Mục tiêu 170.155+17%");
    expect([...levels.querySelectorAll("tr")][1].querySelectorAll("td")[0].textContent).toBe("Mục tiêu 1");
    expect(by(el, "note-levels-asof")!.textContent).toContain("25/12/2026");
    expect(by(el, "note-points")!.textContent).toContain("Đáy 1: 54.038 (04/09/2026)");
  });

  it("hiện chiều, tuần chưa đóng và cảnh báo của engine; checklist gập với số đếm", () => {
    const el = card();
    expect(by(el, "note-direction")!.textContent).toBe("↑ nghiêng tăng (chưa phá vỡ) · tuần chưa đóng · ⚠ 1 cảnh báo");
    expect(by(el, "note-model-warnings")!.textContent).toContain("Ngược xu hướng chính");
    expect(by(el, "note-checks")!.querySelector("summary")!.textContent).toBe("Tiêu chí: 1 đạt · 0 chưa đạt · 1 chưa xét");
  });
});

describe("noteFormat", () => {
  it("vnDay / pctFromPivot / svgFont", () => {
    expect(vnDay("2026-01-05")).toBe("05/01/2026");
    expect(pctFromPivot(88979, 55314)).toBe(61);
    expect(pctFromPivot(1, null)).toBeNull();
    expect(svgFont(11, 600)).toBe(5.5);
    expect(svgFont(11, null)).toBe(11);
  });

  it("spreadLabels: hai nhãn trùng được tách, không vượt khung", () => {
    const [a, b, c] = spreadLabels([50, 50, 2], 12, 11, 100);
    expect(Math.abs(a - b)).toBeGreaterThanOrEqual(12);
    expect(c).toBe(11);
  });
});
