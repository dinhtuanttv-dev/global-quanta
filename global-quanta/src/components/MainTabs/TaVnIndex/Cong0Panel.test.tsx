// Cổng 0 v0.4 · giao diện Bộ Lọc hai phần (mục 3.3): bảng phần 1, nhãn kết nối ở phần 2, công tắc chỉ làm nổi / làm mờ (AC-29).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import Cong0Panel, { Cong0Table } from "./Cong0Panel";
import { Cong0JoinCell, cong0JoinOf, cong0RowClass, FrameAgreeToggle, FrameArrows, isFrameAgree } from "./Cong0Cells";
import { Cong0FramesBlock } from "./Cong0DetailCard";
import { analyzeCong0 } from "../../../lib/quant-core/cong0";
import { synthBars } from "../../../lib/quant-core/cong0/synthetic";
import { setCong0Focus } from "../../../hooks/useCong0";
import type { Cong0SummaryRow } from "../../../lib/quant-core/cong0/output";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; setCong0Focus({ phase: null, ticker: null }); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const mount = (node: React.ReactNode) => { const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el); act(() => root!.render(node)); return el; };

const row = (p: Partial<Cong0SummaryRow> = {}): Cong0SummaryRow => ({
  ma: "AAA", asOf: "2026-12-11", pha: "P3", phaTam: null, soNen: 4, batThuong: false, giaiDoan: "S2", phaLech: false,
  vung: { muc: "VUA", doSau: 2.1, tuoi: 6, tam: false },
  suKien: { nhan: "M2", ngay: "2026-12-09", cachPhien: 2, goc: "Phù hợp", cuoi: "Phù hợp" }, suKienMuaGanDay: true, suKienMuaPhuHop: true,
  co: { nz: [], mauHinh: [], thanhKhoanThap: false, ketGia: false }, khung: { m: "TANG", w: "TANG", d: "GIAM", dongThuan: "DIEU_CHINH_TRONG_XU_HUONG_TANG" }, ...p,
});

describe("Bộ Lọc phần 1 · bảng Cổng 0", () => {
  it("hiện pha, vùng, mũi tên Tháng · Tuần · Ngày, sự kiện, mức phù hợp và cờ", () => {
    const el = mount(<Cong0Table rows={[row(), row({ ma: "BBB", pha: "P5", vung: null, suKien: null, suKienMuaGanDay: false, co: { nz: ["NZ-3"], mauHinh: ["MH-VDV-DINH"], thanhKhoanThap: true, ketGia: false }, khung: { m: "GIAM", w: "GIAM", d: "NGANG", dongThuan: "DONG_THUAN_GIAM" } })]} />);
    const t = el.textContent ?? "";
    for (const s of ["AAA", "P3", "vùng Vừa 2.1 ATR · 6p", "↑↑↓", "M2 · 2p trước", "Phù hợp", "BBB", "P5", "↓↓→", "NZ-3 · MH-VDV-DINH · thanh khoản thấp"]) expect(t).toContain(s);
    expect(el.querySelectorAll('[data-testid="cong0-row"]').length).toBe(2);
  });
});

describe("Bộ Lọc phần 2 · nhãn kết nối", () => {
  it("P3 trong vùng với Pattern Scanner là Hợp lưu; với SEPA là Lệch; ngày khác là dữ liệu khác ngày", () => {
    expect(cong0JoinOf("pattern", row(), "2026-12-11")).toBe("HOP_LUU");
    expect(cong0JoinOf("sepa", row(), "2026-12-11")).toBe("LECH");
    expect(cong0JoinOf("pattern", row(), "2026-12-10")).toBe("KHAC_NGAY");
    expect(cong0JoinOf("pattern", undefined, "2026-12-11")).toBeNull();
    const el = mount(<Cong0JoinCell filter="convergence" row={row()} filterAsOf="2026-12-11" />);
    expect(el.querySelector('[data-testid="cong0-join"]')!.textContent).toBe("Hợp lưu");
  });
  it("công tắc chỉ làm nổi hoặc làm mờ, không có lớp ẩn; chọn pha ở phần 1 làm nổi mã cùng pha", () => {
    for (const l of ["HOP_LUU", "THUAN_PHA", "LECH", "KHAC_NGAY", null] as const) {
      const c = cong0RowClass(true, l);
      expect(c).not.toMatch(/hidden|display|invisible/);
    }
    expect(cong0RowClass(true, "LECH")).toBe("opacity-50");
    // Q-17 (đã chốt 11/12/2026): mã Lệch được làm mờ NGAY CẢ KHI chưa bật nút — trước 12/12 chỉ mờ khi bật "Thuận pha v0.4"
    expect(cong0RowClass(false, "LECH")).toBe("opacity-50");
    expect(cong0RowClass(false, "HOP_LUU")).toBe("");
    expect(cong0RowClass(false, null, "P2", "P2")).toContain("shadow");
    expect(cong0RowClass(true, "LECH", "P2", "P5")).toBe("opacity-50");
  });
});

const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const fresh = (node: React.ReactNode) => <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{node}</SWRConfig>;

describe("Bộ Lọc · nâng cấp khi tích hợp (12/12/2026)", () => {
  it("nút Đồng thuận khung chỉ tô nổi mã có Tháng và Tuần cùng tăng (giao diện mẫu), không ẩn, không đổi nhãn kết nối", () => {
    const up = row({ khung: { m: "TANG", w: "TANG", d: "TANG", dongThuan: "DONG_THUAN_TANG" } });
    expect(isFrameAgree(up)).toBe(true);
    expect(isFrameAgree(row())).toBe(true); // m = w = TĂNG, d GIẢM (điều chỉnh trong xu hướng tăng) vẫn tính
    expect(isFrameAgree(row({ khung: { m: "GIAM", w: "GIAM", d: "GIAM", dongThuan: "DONG_THUAN_GIAM" } }))).toBe(false);
    expect(isFrameAgree(row({ khung: { m: "TANG", w: "NGANG", d: "TANG", dongThuan: "TUAN_CHUNG_THANG_TANG" } }))).toBe(false);
    expect(cong0RowClass(false, null, null, null, true, true)).toContain("shadow");
    expect(cong0RowClass(false, null, null, null, true, false)).toBe("");
    expect(cong0RowClass(false, "LECH", null, null, true, true)).toContain("opacity-50"); // vẫn mờ, vẫn hiện
    expect(cong0JoinOf("sepa", up, "2026-12-11")).toBe(cong0JoinOf("sepa", row({ khung: up.khung }), "2026-12-11"));
    let v = false;
    const el = mount(<FrameAgreeToggle on={false} onChange={(x) => { v = x; }} count={3} />);
    expect(el.textContent).toContain("Đồng thuận khung · 3");
    act(() => (el.querySelector('[data-testid="cong0-agree-toggle"]') as HTMLButtonElement).click());
    expect(v).toBe(true);
  });
  it("cột Khung T·T·N có nhãn ngắn; mã thiếu 23 tháng hiện Chưa đủ dữ liệu và vẫn nằm trong bảng", () => {
    const short = row({ ma: "NEW", khung: { m: null, w: "TANG", d: "TANG", dongThuan: "CHUA_DU_DU_LIEU" } });
    const el = mount(<Cong0Table rows={[row(), short]} />);
    expect(el.querySelectorAll('[data-testid="cong0-row"]').length).toBe(2);
    expect(el.textContent).toContain("Điều chỉnh trong tăng");
    expect(el.textContent).toContain("·↑↑");
    expect(el.textContent).toContain("Chưa đủ dữ liệu");
    const lone = mount(<FrameArrows row={row()} />);
    expect(lone.textContent).toBe("↑↑↓"); // ô phần 2: chỉ mũi tên
  });
  it("thẻ Đa khung: hướng, độ dốc, trên / dưới MA20 từng khung, nhãn và dòng chỉ mô tả (mục 7A.7)", () => {
    const rec = analyzeCong0(synthBars({ seed: 11, repeat: 3 }), { ma: "TH" }).latest()!;
    const el = mount(<Cong0FramesBlock rec={rec} />);
    const t = el.textContent ?? "";
    for (const s of ["Đa khung", "Tháng", "Tuần", "Ngày", "Độ dốc", "So với MA20", "Chỉ mô tả cho tới khi qua H-MTF"]) expect(t).toContain(s);
    expect(el.querySelectorAll('[data-testid="cong0-frames-table"] tbody tr').length).toBe(3);
    expect(t).toMatch(/trên MA20|dưới MA20/);
  });
  it("bảng phần 1 mở thẻ chi tiết từ /api/market/cong0/:symbol", async () => {
    const rec = analyzeCong0(synthBars({ seed: 11, repeat: 3 }), { ma: "AAA" }).latest()!;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ record: rec, summary: null, evidence: "MO_TA", ruleVersion: "0.4" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const el = mount(fresh(<Cong0Table rows={[row()]} />));
    act(() => (el.querySelector('[data-testid="cong0-detail-toggle"]') as HTMLButtonElement).click());
    await flush();
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("/api/market/cong0/AAA");
    expect(el.querySelector('[data-testid="cong0-detail"]')).not.toBeNull();
    expect(el.textContent).toContain("Bằng chứng: MÔ TẢ");
  });
  it("hai chiều: chip pha ở phần 1 đặt tiêu điểm pha (phần 2 làm nổi); chọn mã ở phần 2 thì phần 1 cuộn tới dòng mã", async () => {
    const rows = [row(), row({ ma: "BBB", pha: "P5", vung: null, suKienMuaPhuHop: false })];
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ engine: "cong0", ruleVersion: "0.4", cfgHash: "sha256:x", generatedAt: "", asOf: "2026-12-11", evidence: "MO_TA", rows, skipped: [], tuyenBo: "Mức phù hợp cấu trúc … không phải khuyến nghị." }), { status: 200 })));
    const spy = vi.fn();
    Element.prototype.scrollIntoView = spy;
    const el = mount(fresh(<Cong0Panel />));
    await flush();
    expect(el.querySelectorAll('[data-testid="cong0-row"]').length).toBe(2);
    act(() => (el.querySelector('[data-testid="cong0-phase-P5"]') as HTMLButtonElement).click());
    expect(el.querySelector('[data-testid="cong0-phase-P5"]')!.getAttribute("aria-pressed")).toBe("true");
    expect(cong0RowClass(false, null, "P5", "P5")).toContain("shadow"); // dòng P5 ở phần 2 được làm nổi
    act(() => (el.querySelector('[data-testid="cong0-phase-P5"]') as HTMLButtonElement).click()); // bỏ chọn pha
    act(() => setCong0Focus({ ticker: "BBB" })); // giống bấm mã BBB ở một bảng phần 2 (toggle -> setCong0Focus)
    expect(spy).toHaveBeenCalled();
    expect((spy.mock.contexts[spy.mock.contexts.length - 1] as HTMLElement).textContent).toContain("BBB");
  });
});

describe("Bộ Lọc phần 1 · cột Kết nối phần 2", () => {
  it("liệt kê bộ lọc đang bắt mã; Chờ mô hình khi có sự kiện mua phù hợp nhưng không bộ lọc nào bắt; thiếu bản quét thì để trống", () => {
    const el = mount(<Cong0Table rows={[
      row({ ma: "AAA", ketNoi: { boLoc: ["sepa", "golden"], choMoHinh: false } }),
      row({ ma: "BBB", ketNoi: { boLoc: [], choMoHinh: true } }),
      row({ ma: "CCC" }),
    ]} />);
    const cells = [...el.querySelectorAll('[data-testid="cong0-part2"]')].map((c) => c.textContent);
    expect(cells).toEqual(["SEPA Minervini · Golden SEPA", "Chờ mô hình", "—"]);
  });
});

describe("Bộ Lọc phần 1 · công tắc FEATURE_CONG0", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  // Trước khi /features trả lời, giao diện coi như mặc định của main (Cổng 0 bật) để Gateway cũ không làm mất bảng; có thể có MỘT lượt
  // gọi /cong0-summary trước đó. Khi Gateway báo tắt thì bảng ẩn.
  it("Gateway báo cong0=false (FEATURE_CONG0=0): bảng phần 1 không hiện", async () => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (u: string) => { calls.push(String(u)); return new Response(JSON.stringify({ cong0: false, cycle3d: false }), { status: 200 }); }));
    const el = document.createElement("div"); document.body.appendChild(el);
    const r = createRoot(el);
    await act(async () => { r.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><Cong0Panel /></SWRConfig>); });
    await act(async () => { await new Promise((res) => setTimeout(res, 20)); });
    expect(el.querySelector('[data-testid="cong0-panel"]')).toBeNull();
    expect(calls.some((u) => u.includes("/api/market/features"))).toBe(true);
    expect(calls.filter((u) => u.includes("/cong0-summary")).length).toBeLessThanOrEqual(1);
    act(() => r.unmount());
  });
  it("Gateway cũ chưa có /features (404) -> mặc định như main: bảng phần 1 vẫn hiện", async () => {
    vi.stubGlobal("fetch", vi.fn(async (u: string) => String(u).includes("/features") ? new Response("{}", { status: 404 })
      : new Response(JSON.stringify({ engine: "cong0", ruleVersion: "0.4", cfgHash: "x", generatedAt: "", asOf: "2026-12-11", evidence: "MO_TA", rows: [], skipped: [], tuyenBo: "" }), { status: 200 })));
    const el = document.createElement("div"); document.body.appendChild(el);
    const r = createRoot(el);
    await act(async () => { r.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><Cong0Panel /></SWRConfig>); });
    await act(async () => { await new Promise((res) => setTimeout(res, 20)); });
    expect(el.querySelector('[data-testid="cong0-panel"]')).not.toBeNull();
    act(() => r.unmount());
  });
});
