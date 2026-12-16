// IH5: bảng Vai đầu vai ngược — nhãn mô tả, bảng, mở chi tiết + hình vẽ, chọn mã.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ihsBars, ihsResult } from "../../../../lib/ta-command-center/ihs/ihsFixture.test-helper";
import type { IhsDoc } from "../../../../lib/ta-command-center/ihs/ihsTypes";

const { state } = vi.hoisted(() => ({ state: { data: undefined as IhsDoc | undefined, error: undefined as Error | undefined } }));
vi.mock("../../../../hooks/useIhsFilter", () => ({ useIhsFilter: () => ({ data: state.data, error: state.error, isLoading: false, refresh: () => undefined }) }));
vi.mock("../../../../hooks/useTaSeries", () => ({ useTaSeries: () => ({ bars: ihsBars(), isLoading: false, error: undefined }) }));
vi.mock("../ScanAge", () => ({ default: () => <span>mới</span> }));

import IhsFilterPanel from "./IhsFilterPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: ReturnType<typeof createRoot>[] = [];
async function render(onSelect = vi.fn()) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => { root.render(<IhsFilterPanel onSelectTicker={onSelect} />); });
  return el;
}
const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const doc = (results = [ihsResult("DGC"), ihsResult("FPT", { status: "SETUP", statusLabel: "Chờ phá vỡ", breakout: null })]): IhsDoc => ({
  strategy: "ihs", engine: "ihs-1.0.0", evidence: { label: "Mô tả, chưa kiểm định", reason: "Chưa chạy IHS-r1." }, statusCounts: {}, kindCounts: {},
  generatedAt: "2026-12-16T09:00:00Z", dataAsOf: "2026-12-15", universeCount: 267, scannedCount: 267, resultCount: results.length, results, disclaimer: "Tham khảo.",
});
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; state.data = undefined; state.error = undefined; });

describe("IhsFilterPanel", () => {
  it("nhãn 'Mô tả, chưa kiểm định' luôn hiện, kể cả khi chưa có dữ liệu", async () => {
    const el = await render();
    expect(q(el, "ihs-label")!.textContent).toBe("Mô tả, chưa kiểm định");
    expect(q(el, "ihs-table")).toBeNull();
  });
  it("bảng: mỗi mã một dòng với trạng thái; bấm dòng -> chi tiết có hình vẽ (đường cổ, chạm, chiều cao), bấm lại -> đóng", async () => {
    state.data = doc();
    const el = await render();
    const rows = el.querySelectorAll<HTMLElement>("tr[data-ticker]");
    expect([...rows].map((r) => r.dataset.ticker)).toEqual(["DGC", "FPT"]);
    expect(rows[0].textContent).toContain("Phá vỡ");
    await act(async () => { rows[0].click(); });
    expect(q(el, "ihs-deep")).not.toBeNull();
    expect(q(el, "ihs-sketch")).not.toBeNull();
    expect(q(el, "ihs-neckline")).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="ihs-touch"]').length).toBe(2);
    expect(q(el, "ihs-sketch")!.textContent).toContain("ĐẦU");
    await act(async () => { rows[0].click(); });
    expect(q(el, "ihs-deep")).toBeNull();
  });
  it("Mở chart -> gọi onSelectTicker với mã", async () => {
    state.data = doc();
    const onSelect = vi.fn();
    const el = await render(onSelect);
    await act(async () => { el.querySelector<HTMLElement>('tr[data-ticker="DGC"]')!.click(); });
    const btn = [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes("Mở chart"))!;
    await act(async () => { btn.click(); });
    expect(onSelect).toHaveBeenCalledWith("DGC");
  });
  it("không có mã -> câu trống; lỗi Gateway -> hiện thông báo", async () => {
    state.data = doc([]);
    let el = await render();
    expect(q(el, "ihs-empty")).not.toBeNull();
    act(() => { for (const r of roots.splice(0)) r.unmount(); });
    state.data = undefined; state.error = new Error("Bộ lọc chưa bật");
    el = await render();
    expect(el.textContent).toContain("Bộ lọc chưa bật");
  });
});
