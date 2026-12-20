// T-098 — bảng Wyckoff hợp nhất: 7 khối A–G, 6 câu × 3 chip, nút lớp đúng khoá, không còn khối SMC / VSA, không từ khuyến nghị, kiểm định nêu KHÔNG ĐẠT.
import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WyckoffPanelV2 from "../../src/components/MainTabs/TaVnIndex/WyckoffPanelV2";
import type { WyckoffResult } from "../../src/lib/ta-command-center/detectors/wyckoffDetector";
import type { OhlcvBar } from "../../src/lib/ta-command-center/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });
beforeEach(() => { localStorage.clear(); vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404, json: async () => ({}) }))); });
const mount = async (ui: React.ReactElement) => {
  const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el);
  await act(async () => { root!.render(ui); });
  return el;
};
const q = (el: ParentNode, id: string) => el.querySelector(`[data-testid="${id}"]`);
const click = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); };
const day = (i: number) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
function bars(n = 400): OhlcvBar[] {
  let x = 100, s = 5;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  return Array.from({ length: n }, (_, i) => { const o = x; x *= 1 + (rnd() - 0.5) * 0.03; return { date: day(i), open: o, high: Math.max(o, x) * 1.004, low: Math.min(o, x) * 0.996, close: x, volume: 1_000_000 * (0.5 + rnd()) }; });
}
const ev = (event: string, date: string, i: number, conf: number | null = i) => ({ event, date, index: i, label: event, confirmedIndex: conf, confirmedDate: conf === null ? null : date });
const v2 = (o: Partial<WyckoffResult> = {}): WyckoffResult => ({
  phase: "accumulation", confidenceScore: 50, rangeHigh: 120, rangeLow: 100, rangeStartDate: "2024-03-01", rangeEndDate: null,
  events: [ev("SC", "2024-03-01", 1), ev("AR", "2024-03-10", 5), ev("Spring", "2024-05-02", 40, null)] as never, springDate: null, testDate: null, markupDate: null, declineDate: null,
  dataQuality: "ESTIMATED", engine: "v2", status: "active", wyckoffPhase: "C", asOf: "2025-02-04", checks: [{ label: "KL cạn", ok: true }, { label: "Có Test", ok: false }] as never, caveats: ["Mẫu nhỏ"], ...o,
}) as WyckoffResult;
const props = (over: Record<string, unknown> = {}) => ({
  ticker: "SIM", timeframe: "D", dailyBars: bars(), result: v2(), compare: null, layers: { wyckoff: false, wyckoffPro: true, wyckoffProFailed: false }, onToggleLayer: vi.fn(), ...over,
});

describe("T-098 · WyckoffPanelV2", () => {
  it("7 khối A–G, 6 câu × 3 chip, nêu KHÔNG ĐẠT, không từ khuyến nghị / NaN", async () => {
    const el = await mount(<WyckoffPanelV2 {...props()} />);
    for (const k of "abcdefg") expect(q(el, `qa-block-wy2-${k}`), k).not.toBeNull();
    expect(q(el, "wy2-answers")!.querySelectorAll("article").length).toBe(6);
    expect(q(el, "wy2-answers")!.querySelectorAll(".qa-pill").length).toBe(18);
    const t = (el.textContent ?? "").replace(/\s+/g, " ");
    expect(t).toMatch(/KHÔNG ĐẠT/); expect(t).toMatch(/MÔ TẢ/);
    expect(t).not.toMatch(/\b(MUA|BÁN)\b|TÍN HIỆU/); expect(t).not.toMatch(/NaN|undefined|Infinity/);
    expect(q(el, "wy2-pro")).not.toBeNull(); expect(q(el, "wy2-events")).not.toBeNull(); expect(q(el, "wy2-validation")).not.toBeNull();
  });
  it("không còn khối SMC / VSA riêng; sự kiện chờ xác nhận được ghi rõ", async () => {
    const el = await mount(<WyckoffPanelV2 {...props()} />);
    expect(q(el, "smc-panel")).toBeNull(); expect(q(el, "vsa-panel")).toBeNull();
    expect(q(el, "wy2-events")!.textContent).toMatch(/chờ xác nhận/);
    expect(el.textContent).toMatch(/SMC và VSA không còn là khối riêng/);
  });
  it("nút lớp gọi đúng khoá và phản ánh trạng thái bật", async () => {
    const p = props();
    const el = await mount(<WyckoffPanelV2 {...p} />);
    expect(q(el, "wy2-layer-wyckoffPro")!.getAttribute("aria-pressed")).toBe("true");
    expect(q(el, "wy2-layer-wyckoff")!.getAttribute("aria-pressed")).toBe("false");
    await click(q(el, "wy2-layer-wyckoff")); await click(q(el, "wy2-layer-wyckoffProFailed"));
    expect(p.onToggleLayer).toHaveBeenNthCalledWith(1, "wyckoff"); expect(p.onToggleLayer).toHaveBeenNthCalledWith(2, "wyckoffProFailed");
  });
  it("chưa có kết quả v2: vẫn đủ 6 câu, khối B báo đang chờ, không vỡ", async () => {
    const el = await mount(<WyckoffPanelV2 {...props({ result: null, dailyBars: bars(30) })} />);
    expect(q(el, "wy2-answers")!.querySelectorAll("article").length).toBe(6);
    expect(el.textContent).toMatch(/Đang chờ kết quả phân tích/); expect(el.textContent).toMatch(/Chưa có dữ liệu \(cần ≥ 60 phiên Ngày\)/);
  });
  it("tĩnh: tệp panel không dùng cỡ chữ < 11px, gradient hay màu cứng", () => {
    const src = readFileSync(path.resolve(__dirname, "../../src/components/MainTabs/TaVnIndex/WyckoffPanelV2.tsx"), "utf8");
    expect(src).not.toMatch(/text-\[(?:[0-9]|10)px\]|gradient|#[0-9a-fA-F]{6}\b/);
  });
});
