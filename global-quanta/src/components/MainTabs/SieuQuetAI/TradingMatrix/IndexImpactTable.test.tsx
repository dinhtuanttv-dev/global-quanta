import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import IndexImpactTable from "./IndexImpactTable";
import { buildBridge, concentration, moverGroups, pathSeries, reconcile } from "./indexMovers";
import type { IndexImpactDoc } from "../../../../hooks/useTradingMatrix";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let el: HTMLDivElement | null = null;
afterEach(() => { el?.remove(); el = null; });

const item = (symbol: string, points: number, industry = "Ngân hàng") => ({ symbol, industry, group: "Tài chính", close: 1, changePct: points / 2, weightPct: 3, points, value: 1e9, adjusted: null });
const doc = (status: "MATCH" | "DEVIATION"): IndexImpactDoc => ({
  version: "v", index: "VNINDEX", date: "2026-10-21", items: [item("VCB", 9.1), item("BID", 3.2), item("VHM", -2.3, "Bất động sản")],
  check: { predictedPoints: 10, actualPoints: status === "MATCH" ? 10 : 9, predictedPct: 0.6, actualPct: status === "MATCH" ? 0.6 : 0.54, diffPp: status === "MATCH" ? 0 : 0.06, status },
  coverage: { symbols: 419, of: 429, missing: ["XYZ"] }, sectors: [{ industry: "Ngân hàng", group: "Tài chính", points: 12.3, up: 2, down: 0, n: 2 }, { industry: "Bất động sản", group: "Bất động sản", points: -2.3, up: 0, down: 1, n: 1 }],
  levels: { prev: 1000, close: status === "MATCH" ? 1010 : 1009 }, vn30: { symbols: ["VCB", "VHM"], source: "SSI" },
  sharesSource: "VNDirect finfo OUTSTANDING_SHARES", sharesAsOf: "2026-10-22T03:00:00Z", sharesWarning: null, method: "c_i = …", vn30Note: "VN30 …",
});

function render(d: IndexImpactDoc, sel: string[] = [], ind: (string | null)[] = []) {
  el = document.createElement("div"); document.body.appendChild(el);
  act(() => createRoot(el!).render(<IndexImpactTable data={d} onSelect={(t) => sel.push(t)} onIndustry={(n) => ind.push(n)} />));
  return el;
}

describe("indexMovers (IM1–IM4)", () => {
  it("IM1 cầu nối: bắt đầu ở đóng cửa trước, cộng ngành, chênh lệch tính toán, kết thúc ở VN-Index thật (mức điểm)", () => {
    const b = buildBridge(doc("DEVIATION"))!;
    expect(b.start).toBe(1000);
    expect(b.steps.map((s) => s.key)).toEqual(["Ngân hàng", "Bất động sản", "__residual"]);
    expect(b.steps[0]).toMatchObject({ from: 1000, to: 1012.3 });
    b.steps.forEach((s, i) => { if (i) expect(s.from).toBeCloseTo(b.steps[i - 1].to); });
    expect(b.steps[b.steps.length - 1].to).toBeCloseTo(1009);
    expect(b.end).toBe(1009);
    expect(b.estimated).toBe(false);
    // nhiều ngành -> gộp "Ngành khác"
    const many = { ...doc("MATCH"), sectors: Array.from({ length: 13 }, (_, k) => ({ industry: `N${k}`, group: "g", points: k === 0 ? 10 - 0.12 * 12 : 0.12, up: 1, down: 0, n: 1 })) };
    const bm = buildBridge(many, 10)!;
    expect(bm.steps.filter((s) => s.kind === "sector")).toHaveLength(10);
    expect(bm.steps.find((s) => s.kind === "other")?.label).toBe("Ngành khác (3)");
    expect(bm.end).toBe(1010);
    expect(buildBridge({ ...doc("MATCH"), levels: undefined })).toBeNull();
  });
  it("IM2 hai nhóm kéo / đè (mã đè không bị mã kéo đẩy khỏi bảng), % biến động theo VN-Index thật; đối chiếu hiển thị + còn lại = tổng", () => {
    const d = doc("MATCH");
    const g = moverGroups(d, 1);
    expect(g.pull.map((x) => x.symbol)).toEqual(["VCB"]);
    expect(g.drag.map((x) => x.symbol)).toEqual(["VHM"]);
    expect(g.pull[0].share).toBeCloseTo(91);
    expect(g.pull[0].vn30).toBe(true);
    expect(moverGroups(d, 10, "Bất động sản").pull).toEqual([]);
    const r = moverGroups(d, 2).pull;
    expect(r.map((x) => x.symbol)).toEqual(["VCB", "BID"]);
    const rec = reconcile(d, r)!;
    expect(rec.shown).toBeCloseTo(12.3);
    expect(rec.rest).toBeCloseTo(-2.3);
    expect(rec.restN).toBe(1);
    expect(rec.shown + rec.rest).toBeCloseTo(rec.predicted);
    expect(rec.diff).toBeCloseTo(0);
    // chỉ số gần như đứng (< 0,5 điểm) -> không chia %
    expect(moverGroups({ ...d, check: { ...d.check!, actualPoints: 0.2 } }, 1).pull[0].share).toBeNull();
  });
  it("IM3 độ tập trung: kéo / đè, VN30 vs ngoài VN30, số mã tăng / giảm", () => {
    const c = concentration(doc("MATCH"));
    expect(c.pull).toBeCloseTo(12.3);
    expect(c.drag).toBeCloseTo(-2.3);
    expect(c.top5Share).toBeCloseTo(100);
    expect(c.vn30).toBeCloseTo(6.8);
    expect(c.nonVn30).toBeCloseTo(3.2);
    expect([c.up, c.down]).toEqual([2, 1]);
  });
  it("IM4 đường trong phiên: cần ≥ 2 ảnh chụp; 5 trụ lấy theo ảnh mới nhất", () => {
    const d = doc("MATCH");
    expect(pathSeries({ ...d, path: [{ t: "2026-10-23T02:30:00Z", total: 1, actual: 1, top: { VCB: 1 } }] })).toBeNull();
    const s = pathSeries({ ...d, path: [
      { t: "2026-10-23T02:30:00Z", total: 1, actual: 0.9, top: { VCB: 1, BID: 0.2 } },
      { t: "2026-10-23T02:35:00Z", total: 3, actual: 2.8, top: { BID: 2, VCB: 0.5, VHM: -1 } },
    ] }, 2)!;
    expect(s.total.pts.map((p) => p.v)).toEqual([1, 3]);
    expect(s.movers.map((m) => m.key)).toEqual(["BID", "VHM"]);
    expect(s.movers[1].pts).toHaveLength(1);
    expect(s.actual?.last).toBe(2.8);
  });
});

describe("IndexImpactTable", () => {
  it("đối chiếu cùng đơn vị điểm, ⓘ công thức, độ tập trung, cầu nối, bảng trụ; bấm mã chọn mã; bấm ngành lọc bảng trụ rồi mới lọc bảng giao dịch", () => {
    const sel: string[] = [], ind: (string | null)[] = [];
    const e = render(doc("MATCH"), sel, ind);
    expect(e.querySelector("[data-testid=mx-impact-check]")?.textContent).toContain("khớp (chênh 0,00 điểm)");
    expect(e.textContent).not.toContain("điểm %");
    expect(e.querySelector("[data-testid=mx-impact-method]")).toBeNull();
    act(() => (e.querySelector("[data-testid=mx-impact-info]") as HTMLButtonElement).click());
    expect(e.querySelector("[data-testid=mx-impact-method]")?.textContent).toContain("419/429 mã HOSE");
    expect(e.querySelector("[data-testid=mx-impact-conc]")?.textContent).toContain("VN30");
    expect(e.querySelector("[data-testid=mx-bridge-start]")?.textContent).toContain("1.000,00");
    expect(e.querySelector("[data-testid=mx-bridge-end]")?.textContent).toContain("1.010,00");
    expect(e.textContent).not.toContain("Còn lại");
    expect(e.querySelector("[data-testid=mx-mover-VCB]")?.textContent).toContain("+9,10");
    expect(e.querySelector("[data-testid=mx-mover-VHM]")?.textContent).toContain("−2,30");
    expect(e.querySelector("[data-testid=mx-movers-reconcile]")?.textContent).toContain("Tổng đóng góp tính được");
    act(() => (e.querySelector("[aria-label='Chọn BID']") as HTMLButtonElement).click());
    expect(sel).toEqual(["BID"]);
    act(() => (e.querySelector("[data-testid='mx-bridge-Bất động sản']") as HTMLButtonElement).click());
    expect(e.querySelector("[data-testid=mx-mover-VCB]")).toBeNull();
    expect(e.querySelector("[data-testid=mx-mover-VHM]")).not.toBeNull();
    expect(ind).toEqual([]);
    act(() => (e.querySelector("[data-testid=mx-movers-filter-board]") as HTMLButtonElement).click());
    expect(ind).toEqual(["Bất động sản"]);
    act(() => (e.querySelector("[data-testid=mx-movers-clear]") as HTMLButtonElement).click());
    expect(e.querySelector("[data-testid=mx-mover-VCB]")).not.toBeNull();
  });
  it("trong phiên: đang tải / ngoài giờ -> thông báo; có dữ liệu -> ghi rõ 'ước tính, không phải số chính thức' + đường trong phiên", () => {
    expect(render({ ...doc("MATCH"), live: true, pending: true, reason: "Đang tải giá trong phiên" }).querySelector("[data-testid=mx-impact-pending]")?.textContent).toContain("Đang tải");
    el?.remove();
    expect(render({ ...doc("MATCH"), live: false, reason: "Ngoài giờ giao dịch" }).textContent).toContain("Ngoài giờ");
    el?.remove();
    const e = render({ ...doc("MATCH"), live: true, horizon: "intraday", asOf: "2026-10-23T03:30:00Z", prevSession: "2026-10-22",
      path: [{ t: "2026-10-23T02:30:00Z", total: 4, actual: 4, top: { VCB: 3 } }, { t: "2026-10-23T03:30:00Z", total: 10, actual: 10, top: { VCB: 9.1 } }] });
    expect(e.textContent).toContain("Trong phiên");
    expect(e.querySelector("[data-testid=mx-impact-estimate]")?.textContent).toContain("không phải số chính thức");
    expect(e.querySelector("[data-testid=mx-bridge-start]")?.textContent).toContain("Đóng cửa 22/10");
    expect(e.querySelector("[data-testid=mx-path] svg")).not.toBeNull();
  });
  it("chênh > ngưỡng -> cảnh báo rõ, không che; thanh chênh lệch tính toán có mặt", () => {
    const e = render(doc("DEVIATION"));
    expect(e.querySelector("[data-testid=mx-impact-check]")?.textContent).toContain("⚠ chênh 1,00 điểm");
    expect(e.querySelector("[data-testid=mx-bridge-residual]")).not.toBeNull();
  });
});
