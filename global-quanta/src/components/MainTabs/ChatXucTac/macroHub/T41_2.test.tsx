// T41-2 (docs/vi-mo-giao-dien/02_KE_HOACH_T041.md): lỗi = GlassAlert + Thử lại đúng khoá; thẻ thiếu giữ khung; ⓘ chung ở dòng trạng thái.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import type { MacroSeriesResponse } from "./macroHubData";

const M = vi.hoisted(() => ({ swr: {} as Record<string, { data?: unknown; error?: Error; isLoading?: boolean }>, calls: [] as string[], tb: {} as { data?: unknown; error?: Error } }));
vi.mock("swr", () => ({ default: (key: string[]) => ({ isLoading: false, ...(M.swr[key[0]] ?? {}), mutate: async () => { M.calls.push(key[0]); } }), mutate: async (k: string) => { M.calls.push(`global:${k}`); } }));
vi.mock("../../../../services/marketDataClient", () => ({ fetchMarketJson: async () => ({}), marketUrl: (p: string) => `GW${p}` }));
vi.mock("../../../../hooks/useTopbar", () => ({ useTopbar: () => ({ isLoading: false, enabled: true, ...M.tb }) }));

import MacroPulse from "./MacroPulse";
import MacroStatus from "./MacroStatus";
import MacroUpcoming from "./MacroUpcoming";
import DomesticBrief from "./DomesticBrief";

const ser = (rows: { id: string; n: number; pts?: boolean }[]): MacroSeriesResponse => ({ asOf: "2026-12-17T08:00:00Z", series: rows.map(({ id, n, pts = true }) => ({ id, nameVi: id, role: "factor" as const, n, last: n ? "2026-11" : null, points: pts && n ? [{ period: "2026-10", value: 10 }, { period: "2026-11", value: 11 }] : [] })) });
const LIVE = { asOf: "2026-12-17", today: "2026-12-17", series: {}, overdue: [] };
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`);
afterEach(() => { cleanup(); M.swr = {}; M.calls = []; M.tb = {}; });
const click = async (id: string) => { await act(async () => { fireEvent.click(screen.getByTestId(id)); }); };

describe("Lỗi + Thử lại (T41-2)", () => {
  it("số tháng lỗi, chưa có dữ liệu → GlassAlert; Thử lại gọi đúng 1 lần khoá macro-pulse", async () => {
    M.swr = { "macro-pulse": { error: new Error("HTTP 502") }, "macro-live": { data: LIVE } };
    render(<MacroPulse />);
    const box = screen.getByTestId("pulse-error");
    expect(box.getAttribute("role")).toBe("alert");
    expect(box.className).toContain("ta-alert");
    expect(box.textContent).toContain("HTTP 502");
    await click("pulse-error-retry");
    expect(M.calls).toEqual(["macro-pulse"]);
  });
  it("làm mới lỗi khi còn bộ đệm → vẫn hiện thẻ + cảnh báo 'dữ liệu lần trước'", () => {
    M.swr = { "macro-pulse": { data: ser([{ id: "CPI", n: 200 }]), error: new Error("504") }, "macro-live": { data: LIVE } };
    render(<MacroPulse />);
    expect(screen.getByTestId("pulse-refresh-error").textContent).toContain("dữ liệu lần trước");
    expect(screen.getByTestId("pulse-CPI")).toBeTruthy();
  });
  it("giá ngày lỗi → Thử lại chỉ gọi khoá macro-live", async () => {
    M.swr = { "macro-pulse": { data: ser([{ id: "CPI", n: 200 }]) }, "macro-live": { error: new Error("HTTP 500") } };
    render(<MacroPulse />);
    await click("pulse-live-failed-retry");
    expect(M.calls).toEqual(["macro-live"]);
  });
  it("lịch lỗi → GlassAlert + Thử lại khoá macro-upcoming", async () => {
    M.swr = { "macro-upcoming": { error: new Error("HTTP 503") } };
    render(<MacroUpcoming limit={4} onMore={() => {}} />);
    expect(screen.getByTestId("macro-upcoming-preview-error").textContent).toContain("Không tải được lịch vĩ mô");
    await click("macro-upcoming-preview-error-retry");
    expect(M.calls).toEqual(["macro-upcoming"]);
  });
});

describe("Bản tin trong nước lỗi (T41-2)", () => {
  it("số liệu phiên lỗi, chưa có câu nào → GlassAlert; Thử lại gọi lại đúng khoá topbar", async () => {
    M.tb = { error: new Error("Gateway trả HTTP 503") };
    render(<DomesticBrief />);
    expect(screen.getByTestId("domestic-brief-error").textContent).toContain("HTTP 503");
    await click("domestic-brief-error-retry");
    expect(M.calls).toEqual(["global:GW/api/market/topbar"]);
  });
});

describe("Thẻ trống (T41-2)", () => {
  it("luôn đủ 6 khung theo thứ tự; thiếu → 'Chưa có số liệu kỳ này' + lý do thật", () => {
    M.swr = { "macro-pulse": { data: ser([{ id: "CPI", n: 200 }, { id: "EX", n: 200 }, { id: "FED", n: 0 }]) }, "macro-live": { data: LIVE } };
    render(<MacroPulse />);
    const ids = [...document.querySelectorAll('article[data-testid^="pulse-"]')].map((e) => e.getAttribute("data-testid"));
    expect(ids).toEqual(["pulse-CPI", "pulse-EX", "pulse-empty-VNINDEX", "pulse-empty-DXY", "pulse-empty-FED", "pulse-empty-OIL"]);
    expect(q("pulse-empty-FED")!.textContent).toContain("Chưa có số liệu kỳ này");
    expect(q("pulse-empty-FED")!.textContent).toContain("Nguồn chưa có số liệu tự động");
    expect(q("pulse-empty-OIL")!.textContent).toContain("Gateway không trả chuỗi này");
    expect(q("pulse-empty-OIL")!.textContent).toContain("Dầu Brent");
  });
});

describe("ⓘ chung ở dòng trạng thái (T41-2)", () => {
  it("đóng: không aria-controls; mở: 7 mục giải thích; Escape đóng + trả tiêu điểm", () => {
    M.swr = { "macro-pulse": { data: ser([{ id: "CPI", n: 200 }]) }, "macro-live": { data: LIVE } };
    render(<MacroStatus />);
    const b = screen.getByTestId("macro-status-info");
    expect(b.getAttribute("aria-controls")).toBeNull();
    fireEvent.click(b);
    expect(document.getElementById(b.getAttribute("aria-controls")!)).toBe(q("macro-status-legend"));
    expect(q("macro-status-legend")!.querySelectorAll("dt").length).toBe(7);
    expect(q("macro-status-legend")!.textContent).toContain("không phải tín hiệu mua bán");
    act(() => { b.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect(q("macro-status-legend")).toBeNull();
    expect(document.activeElement).toBe(b);
  });
  it("MacroPulse, MacroStatus, DomesticBrief dùng chung hook khoá SWR (không khai báo useSWR riêng)", () => {
    const rd = (f: string) => readFileSync(join(process.cwd(), "src/components/MainTabs/ChatXucTac/macroHub", f), "utf8");
    for (const f of ["MacroPulse.tsx", "MacroStatus.tsx", "DomesticBrief.tsx"]) { expect(rd(f)).toMatch(/useMacroSeries\(\)/); expect(rd(f)).not.toMatch(/useSWR</); }
  });
});
