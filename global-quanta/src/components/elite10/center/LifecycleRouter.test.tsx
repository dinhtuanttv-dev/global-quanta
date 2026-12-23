// T-190 R2: Sơ đồ chu trình kiểu bộ định tuyến trên dữ liệu Gateway thật 04/12 (cùng fixture với LifecycleGraph).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import fx from "../../../lib/elite10/__fixtures__/lifecycle-2026-12-04.json";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";
import type { HistSessionLite, WatchLogEntry } from "../../../lib/elite10/cockpit";
import { lifecycleEdges, resolveLifecycle } from "../../../lib/elite10/lifecycle";
import { RT_MAX_LINES, todayArcs } from "../../../lib/elite10/lifecycleRouter";
import LifecycleRouter from "./LifecycleRouter";

const lc = resolveLifecycle(fx.d04 as unknown as EliteDecision);
const log = fx.log as WatchLogEntry[], hist = fx.history.sessions as unknown as HistSessionLite[];
const text = (id: string) => (screen.getByTestId(id).textContent ?? "").replace(/\s+/g, " ");
const none = new Set<string>();
const mount = (today = none, onOpen = () => {}) => render(<LifecycleRouter lc={lc} sessions={hist} log={log} today={today} onOpenTicker={onOpen} />);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("LifecycleRouter", () => {
  it("4 thẻ giai đoạn, 5 bộ lọc kèm số đếm, nhãn MÔ TẢ; không đường vẽ khi jsdom không đo được", () => {
    mount();
    for (const s of ["SOURCE", "PREP", "HELD", "OUT"]) expect(screen.getByTestId(`router-card-${s}`)).toBeTruthy();
    for (const f of ["TODAY", "HELD", "WAIT", "BLOCKED", "ALL"]) expect(screen.getByTestId(`router-filter-${f}`)).toBeTruthy();
    expect(text("router-filter-ALL")).toContain(String(lc.items.size));
    expect(text("router-map")).toMatch(/MÔ TẢ/);
    expect(screen.queryByTestId("router-svg")).toBeNull();
  });

  it("không mã nào đổi phiên này → mặc định Tất cả, đĩa hiện 0 và câu giải thích; có mã đổi → mặc định Đổi phiên này, thẻ chỉ giữ các mã đó", () => {
    mount();
    expect(screen.getByTestId("router-filter-ALL").getAttribute("aria-pressed")).toBe("true");
    expect(text("router-disc-count")).toBe("0");
    expect(screen.getByTestId("router-today-none")).toBeTruthy();
    cleanup();
    const two = new Set([...lc.items.keys()].slice(0, 2));
    mount(two);
    expect(screen.getByTestId("router-filter-TODAY").getAttribute("aria-pressed")).toBe("true");
    expect(text("router-disc-count")).toBe("2");
    const sum = ["SOURCE", "PREP", "HELD", "OUT"].reduce((a, s) => a + Number(text(`router-count-${s}`)), 0);
    expect(sum).toBe(2);
  });

  it("Tất cả: hàng gập sẵn, mở hàng thấy chip; bộ lọc khác tự mở hàng; mã bị cắt chỉ hiện ở Tất cả", () => {
    mount();
    expect(screen.queryByTestId("router-cell-BFC")).toBeNull();
    fireEvent.click(screen.getByTestId("router-row-SECTOR_LAG"));
    expect(screen.getByTestId("router-cell-BFC")).toBeTruthy();
    fireEvent.click(screen.getByTestId("router-row-SECTOR_LAG"));
    expect(screen.queryByTestId("router-cell-BFC")).toBeNull();
    fireEvent.click(screen.getByTestId("router-filter-BLOCKED"));
    expect(screen.getByTestId("router-cell-BFC")).toBeTruthy();
    expect(screen.queryByTestId("router-hidden-QUEUE")).toBeNull();
  });

  it("chọn mã → đĩa hiện mã, kim chỉ đúng giai đoạn, Lộ trình + Điều kiện bước kế, mở Hồ sơ; bấm lại bỏ chọn", () => {
    const open = vi.fn();
    mount(none, open);
    fireEvent.click(screen.getByTestId("router-filter-BLOCKED"));
    fireEvent.click(screen.getByTestId("router-cell-BFC"));
    expect(text("router-disc-ticker")).toBe("BFC");
    expect(screen.getByTestId("router-needle").getAttribute("data-stage")).toBe("SOURCE");
    expect(text("router-disc")).toMatch(/Ngành Tụt hậu \(−2\)/);
    expect(text("router-next")).toMatch(/RRG ≥ 1/);
    expect(text("router-detail-tr")).toMatch(/\d{2}\/\d{2}/);
    fireEvent.click(screen.getByTestId("router-open-profile"));
    expect(open).toHaveBeenCalledWith("BFC");
    fireEvent.click(screen.getByTestId("router-cell-BFC"));
    expect(screen.queryByTestId("router-needle")).toBeNull();
  });

  it("danh sách lượt chuyển đầy đủ có tổng cạnh / lượt khớp lifecycleEdges, dải 20 phiên đúng tổng", () => {
    mount();
    const { edges } = lifecycleEdges(hist, log, lc.date, 20);
    const total = edges.reduce((a, e) => a + e.n, 0);
    expect(text("router-edge-list")).toContain(`${edges.length} cạnh, ${total} lượt`);
    expect(text("router-strip")).toContain(`${total} lượt trên ${edges.length} cạnh`);
  });

  it("khi đo được bố cục: đúng 4 đường từ đĩa + các cung phiên này, tổng ≤ 7; chỉ đường tới giai đoạn của mã chọn sáng", () => {
    const stages = ["SOURCE", "PREP", "HELD", "OUT"];
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const el = this as HTMLElement;
      const mk = (x: number, y: number, w: number, h: number) => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, x, y, toJSON() {} }) as DOMRect;
      if (el.dataset?.rtDisc !== undefined) return mk(580, 20, 240, 240);
      const st = el.dataset?.rtCard; if (st) return mk(stages.indexOf(st) * 350, 340, 330, 220);
      return mk(0, 0, 1400, 900);
    });
    const { edges } = lifecycleEdges(hist, log, lc.date, 20);
    const all = new Set(edges.flatMap((e) => e.tickers));
    const expectArcs = todayArcs(edges, all).length;
    expect(expectArcs).toBeGreaterThan(0);
    mount(all);
    expect(screen.getByTestId("router-svg")).toBeTruthy();
    const hub = document.querySelectorAll('[data-rt-line="hub"]'), arcs = document.querySelectorAll('[data-rt-line="arc"]');
    expect(hub.length).toBe(4);
    expect(arcs.length).toBe(expectArcs);
    expect(hub.length + arcs.length).toBeLessThanOrEqual(RT_MAX_LINES);
    expect([...hub].filter((n) => n.getAttribute("data-bright") === "1")).toHaveLength(0);
    fireEvent.click(screen.getByTestId("router-filter-ALL"));
    fireEvent.click(screen.getByTestId("router-row-SECTOR_LAG"));
    fireEvent.click(screen.getByTestId("router-cell-BFC"));
    const bright = [...document.querySelectorAll('[data-rt-line="hub"]')].filter((n) => n.getAttribute("data-bright") === "1");
    expect(bright).toHaveLength(1);
  });
});
