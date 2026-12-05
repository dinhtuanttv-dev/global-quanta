// HL-C1 PR3 (06/12/2026): sơ đồ chu trình trên dữ liệu Gateway thật 04/12 — jsdom không đo được bố cục -> chế độ danh sách lượt chuyển.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import fx from "../../../lib/elite10/__fixtures__/lifecycle-2026-12-04.json";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";
import type { HistSessionLite, WatchLogEntry } from "../../../lib/elite10/cockpit";
import { resolveLifecycle } from "../../../lib/elite10/lifecycle";
import LifecycleGraph from "./LifecycleGraph";

const d = fx.d04 as unknown as EliteDecision;
const log = fx.log as WatchLogEntry[], hist = fx.history.sessions as unknown as HistSessionLite[];
const text = (id: string) => (screen.getByTestId(id).textContent ?? "").replace(/\s+/g, " ");
afterEach(() => cleanup());

describe("LifecycleGraph — Sơ đồ chu trình (04/12)", () => {
  const lc = resolveLifecycle(d);
  it("4 giai đoạn, khối theo trạng thái, chú giải loại cạnh, MÔ TẢ; LLM ở Chưa giao dịch được, không ở Chờ nền", () => {
    render(<LifecycleGraph lc={lc} sessions={hist} log={log} highlight={new Set()} today={new Set()} onOpenTicker={() => {}} />);
    for (const st of ["SOURCE", "PREP", "HELD", "OUT"]) expect(screen.getByTestId(`cockpit-stage-${st}`)).toBeTruthy();
    expect(text("cockpit-map")).toMatch(/MÔ TẢ/);
    expect(text("cockpit-legend")).toMatch(/Vào danh mục.*Ra danh mục/);
    expect(screen.getByTestId("cockpit-node-ILLIQUID").textContent).toMatch(/LLM/);
    expect(screen.getByTestId("cockpit-node-WAIT_COOL").textContent).not.toMatch(/LLM/);
    expect(screen.getByTestId("cockpit-node-SECTOR_LAG").textContent).toMatch(/BFC/);
    expect(screen.queryByTestId("cockpit-svg")).toBeNull(); // jsdom: không đo được -> không vẽ đường
  });
  it("chế độ hẹp: lượt chuyển liệt kê dưới từng giai đoạn; danh sách đầy đủ có tổng cạnh / lượt; chỉ đến hết 04/12", () => {
    render(<LifecycleGraph lc={lc} sessions={hist} log={log} highlight={new Set()} today={new Set()} onOpenTicker={() => {}} />);
    expect(text("cockpit-stage-edges-PREP")).toMatch(/Chờ nền · Tăng nóng → Chờ nền · Hạ nhiệt \d+ lượt/);
    expect(text("cockpit-edge-list")).toMatch(/Danh sách lượt chuyển \(\d+ cạnh, \d+ lượt\)/);
    expect(text("cockpit-map")).toMatch(/đến hết 04\/12/);
  });
  it("bấm mã -> chi tiết, điều kiện bước kế, lộ trình; cạnh không đi qua mã bị làm mờ; mở Hồ sơ", () => {
    const open = vi.fn();
    render(<LifecycleGraph lc={lc} sessions={hist} log={log} highlight={new Set()} today={new Set()} onOpenTicker={open} />);
    fireEvent.click(screen.getByTestId("cockpit-cell-BFC"));
    expect(text("cockpit-detail")).toMatch(/BFC.*Ngành Tụt hậu \(−2\)/);
    expect(text("cockpit-detail-next")).toMatch(/RRG ≥ 1/);
    expect(text("cockpit-detail-tr")).toMatch(/\d{2}\/\d{2}/);
    const items = [...screen.getByTestId("cockpit-edge-list").querySelectorAll("li")];
    expect(items.some((li) => li.className.includes("opacity-50"))).toBe(true);
    expect(items.some((li) => !li.className.includes("opacity-50") && /BFC/.test(li.textContent ?? ""))).toBe(true);
    fireEvent.click([...screen.getByTestId("cockpit-detail").querySelectorAll("button")].find((b) => /Mở Hồ sơ/.test(b.textContent ?? ""))!);
    expect(open).toHaveBeenCalledWith("BFC");
  });
  it("chữ không nhỏ hơn 11px trong sơ đồ (E10)", () => {
    render(<LifecycleGraph lc={lc} sessions={hist} log={log} highlight={new Set()} today={new Set()} onOpenTicker={() => {}} />);
    expect(screen.getByTestId("cockpit-map").innerHTML).not.toMatch(/text-\[(?:[0-9]|10(?:\.5)?)px\]/);
  });
});
