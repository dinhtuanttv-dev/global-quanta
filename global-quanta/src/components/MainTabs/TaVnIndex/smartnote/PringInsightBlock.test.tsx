// Pring Insight PI-1 (T-049): khối Smart Note — cờ tắt không gọi mạng và không hiện; cờ bật hiện đủ 5 phần kèm mức bằng chứng.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PringInsightDoc } from "../../../../hooks/usePringInsight";
import { pringChainMarkers } from "../../../../hooks/usePringInsight";

const h = vi.hoisted(() => ({ on: false, calls: [] as unknown[] }));
vi.mock("../../../../hooks/useMarketFeatures", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/useMarketFeatures")>();
  return { ...real, useMarketFeatures: () => ({ ...real.FEATURES_DEFAULT, pringInsight: h.on }) };
});
vi.mock("../../../../hooks/usePringInsight", async (orig) => {
  const real = await orig<typeof import("../../../../hooks/usePringInsight")>();
  return { ...real, usePringInsight: (sym: string, enabled: boolean) => { h.calls.push([sym, enabled]); return { data: enabled ? DOC : null, error: undefined, isLoading: false }; } };
});
import PringInsightBlock, { PringInsightView } from "./PringInsightBlock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const stats = { n: 193, excessPct: 1.16, pf: 1.08, note: "chưa kiểm" };
const DOC: PringInsightDoc = {
  symbol: "DIG", engine: "pring-insight/PI-1", label: "Mô tả, chưa kiểm định", dataAsOf: "2026-12-18", priceBasis: "ADJUSTED",
  context: {
    bullTrap: { date: "2026-12-10", daysAgo: 6, label: "Tam giác tăng", confirmDate: "2026-12-01", failLevel: 21000, breakoutLevel: 22000, closeNow: 20500, belowFailPct: -2.38, recovered: false, stats: { n: 784, afterPct: -0.04, peerPct: -0.06, note: "không phải lệnh bán" } },
    bearTrap: { date: "2026-12-16", daysAgo: 2, lag: 4, fast: true, sell: { date: "2026-12-12", label: "Nêm tăng" }, buy: { date: "2026-12-16", label: "Chữ nhật", level: 21500 }, stats },
    whipsaw: { date: "2026-12-16", daysAgo: 2, steps: [{ kind: "BULL_TRAP", date: "2026-12-10", label: "Tam giác tăng" }, { kind: "BEAR_CONFIRMED", date: "2026-12-12", label: "Nêm tăng" }, { kind: "BULL_CONFIRMED", date: "2026-12-16", label: "Chữ nhật" }], stats: { n: 119, excessPct: 2.26, note: "mẫu nhỏ" } },
    chain: [
      { date: "2026-12-01", kind: "BULL_CONFIRMED", label: "Tam giác tăng", group: "G2", price: 22000 },
      { date: "2026-12-10", kind: "BULL_TRAP", label: "Tam giác tăng", group: "G2", price: 21000 },
      { date: "2026-12-12", kind: "BEAR_CONFIRMED", label: "Nêm tăng", group: "G3", price: 20800 },
      { date: "2026-12-16", kind: "BULL_CONFIRMED", label: "Chữ nhật", group: "G2", price: 21500 },
    ],
  },
  forecast: {
    forming: [{ label: "Cờ tăng", type: "BULL_FLAG", dir: "bull", group: "G4", levelNow: 22100, distancePct: -2.1, apexBarsAhead: null, startDate: "2026-12-05", endDate: "2026-12-17" }],
    next: { from: { cat: "bull:G2", date: "2026-12-16", label: "Chữ nhật", barsAgo: 2 }, horizonLeft: 58, sample: 3000, pBull: 0.41, pBear: 0.54, pNone: 0.05, baseBull: 0.45, baseBear: 0.49, baseNone: 0.06,
      top: [{ cat: "bear:G3", dir: "bear", group: "G3", p: 0.3, base: 0.25 }, { cat: "bull:G2", dir: "bull", group: "G2", p: 0.2, base: 0.18 }] },
    model: { engine: "pring-forecast/PCF-1", horizon: 60, dataTo: "2024-12-31", n: 14776, label: "Mô tả, chưa kiểm định", skill: { holdout: "2022-01-01..2024-12-31", train: "2014-01-01..2021-12-31", nTrain: 8304, nTest: 6472, brierSkill9: 0.0308, brierSkillDir: 0.0082, logLossGain: 0.0834 } },
  },
  baseline: { excessPct: -0.54, window: "2022–2024 (đã nhìn)" },
  ob: { zones: [{ dir: "bull", date: "2026-11-20", top: 21100, bottom: 20400, touched: true, distancePct: 2.9, p: 0.39, prior: 0.55, priorSource: "R0", history: { hold: 3, broke: 6 }, matches: ["Mức thất bại (bẫy tăng)"] }], verdict: { pass: false, skill: -0.01, n: 900 }, ready: true },
  consensus: { engine: "pring-consensus/PI-1", label: "Mô tả, chưa kiểm định", bull: 2, bear: 0, mixed: 0, net: 2, votes: 3, groups: [{ group: "cup", label: "Mô hình cốc", dir: "bull", votes: 2, sources: ["CAMSLIM", "Pattern Scanner v2"], items: [] }, { group: "trend-base", label: "Nền trong xu hướng", dir: "bull", votes: 1, sources: ["SEPA"], items: [] }], note: "nhóm phụ thuộc" },
};

const roots: ReturnType<typeof createRoot>[] = [];
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; h.calls.length = 0; });
async function render(node: React.ReactNode) {
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el); roots.push(root);
  await act(async () => { root.render(node); });
  return el;
}

describe("PringInsightBlock", () => {
  it("cờ tắt: không hiện gì, hook được gọi với enabled=false (không tải)", async () => {
    h.on = false;
    const onMarkers = vi.fn();
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={onMarkers} />);
    expect(el.innerHTML).toBe("");
    expect(h.calls.every((c) => (c as [string, boolean])[1] === false)).toBe(true);
    expect(onMarkers).not.toHaveBeenCalledWith(expect.objectContaining({ symbol: "DIG" }));
  });

  it("cờ bật: hiện cảnh báo bẫy tăng, bối cảnh, dự báo kèm tỷ lệ nền + kỹ năng, đồng thuận, OB", async () => {
    h.on = true;
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={() => {}} />);
    expect(el.querySelector('[data-testid="pring-bull-trap"]')?.textContent).toContain("21.000");
    expect(el.querySelector('[data-testid="pring-bear-trap"]')?.textContent).toContain("sau 4 phiên");
    expect(el.querySelector('[data-testid="pring-whipsaw"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="pring-chain"] li').length).toBe(4);
    expect(el.querySelector('[data-testid="pring-next"]')?.textContent).toContain("Chữ nhật");
    expect(el.querySelector('[data-testid="pring-forecast-skill"]')?.textContent).toContain("3.1%");
    expect(el.textContent).toContain("Mô tả, chưa kiểm định");
  });

  it("nút Hiện trên chart gửi tài liệu cho chart; bấm lại gửi null", async () => {
    h.on = true;
    const onMarkers = vi.fn();
    const el = await render(<PringInsightBlock ticker="DIG" onMarkers={onMarkers} />);
    const btn = el.querySelector('[data-testid="pring-insight-show"]') as HTMLButtonElement;
    await act(async () => { btn.click(); });
    expect(onMarkers).toHaveBeenLastCalledWith(DOC);
    await act(async () => { btn.click(); });
    expect(onMarkers).toHaveBeenLastCalledWith(null);
  });

  it("trạng thái do cha giữ: bấm gọi onShownChange; bản bị gỡ (sheet đóng) không xoá mốc", async () => {
    h.on = true;
    const onMarkers = vi.fn(), onShownChange = vi.fn();
    const el = await render(<PringInsightBlock ticker="DIG" shown={false} onShownChange={onShownChange} onMarkers={onMarkers} />);
    await act(async () => { (el.querySelector('[data-testid="pring-insight-show"]') as HTMLButtonElement).click(); });
    expect(onShownChange).toHaveBeenLastCalledWith(true);
    const el2 = document.createElement("div"); document.body.appendChild(el2);
    const r2 = createRoot(el2);
    await act(async () => { r2.render(<PringInsightBlock ticker="DIG" shown onShownChange={onShownChange} onMarkers={onMarkers} />); });
    expect(onMarkers).toHaveBeenLastCalledWith(DOC);
    onMarkers.mockClear();
    await act(async () => { r2.unmount(); });
    expect(onMarkers).not.toHaveBeenCalled();
  });

  it("PI-2: độ rộng giảm -> cảnh báo kèm kết quả BR-1; khung tuần không kỹ năng theo hướng -> cảnh báo", async () => {
    const doc = {
      ...DOC,
      breadth: { engine: "pring-breadth/PI-2", label: "Mô tả, chưa kiểm định", dataAsOf: "2026-12-18", br: 0.42, chg10: -0.05, n: 180, state: "DOWN" as const, stale: false, days: [],
        stats: { down: { excessPct: -1.56, pf: 0.75, note: "2022–2024 đã nhìn" }, up: { excessPct: 0, note: "ngang" }, prereg: "BR-1 KHÔNG ĐẠT" } },
      weekly: { dataAsOf: "2026-12-11", partialDropped: true, forecast: { ...DOC.forecast, model: { ...DOC.forecast.model, engine: "pring-forecast/PCF-1W" } },
        backtest: { forecasts: 4094, brierSkill9: 0.0076, brierSkillDir: -0.0106, note: "Theo hướng KÉM tỷ lệ nền" } },
    };
    const el = await render(<PringInsightView doc={doc} />);
    const b = el.querySelector('[data-testid="pring-breadth-state"]')!;
    expect(b.textContent).toContain("Độ rộng đang giảm");
    expect(el.querySelector('[data-testid="pring-breadth"]')!.textContent).toContain("BR-1 KHÔNG ĐẠT");
    const wk = el.querySelector('[data-testid="pring-weekly"]')!;
    await act(async () => { (wk.querySelector("button") as HTMLButtonElement).click(); });
    expect(el.querySelector('[data-testid="pring-weekly-warn"]')!.textContent).toContain("KÉM tỷ lệ nền");
    expect(wk.textContent).toContain("bỏ tuần đang dở");
  });

  it("không có breadth / weekly (Gateway cũ) -> không hiện hai khối", async () => {
    const el = await render(<PringInsightView doc={DOC} />);
    expect(el.querySelector('[data-testid="pring-breadth-section"]')).toBeNull();
    expect(el.querySelector('[data-testid="pring-weekly"]')).toBeNull();
  });

  it("đồng thuận và OB mở được, ghi rõ OBP-r1 không đạt và số phiếu theo nhóm", async () => {
    const el = await render(<PringInsightView doc={DOC} />);
    const ob = el.querySelector('[data-testid="pring-ob"]')!;
    await act(async () => { (ob.querySelector("button") as HTMLButtonElement).click(); });
    expect(ob.textContent).toContain("KHÔNG ĐẠT");
    expect(ob.textContent).toContain("trùng Mức thất bại");
    const c = el.querySelector('[data-testid="pring-consensus"]')!;
    await act(async () => { (c.querySelector("button") as HTMLButtonElement).click(); });
    expect(c.textContent).toContain("2 nguồn = 1 phiếu");
  });
});

describe("pringChainMarkers", () => {
  it("mỗi sự kiện chuỗi một mốc; null -> rỗng", () => {
    const c = { bull: "g", bear: "r", warn: "a", uv: "u" };
    const ms = pringChainMarkers(DOC, c);
    expect(ms.map((m) => m.text)).toEqual(["P↑", "Bẫy tăng", "P↓", "P↑"]);
    expect(ms[1]).toMatchObject({ time: "2026-12-10", color: "a", position: "aboveBar" });
    expect(pringChainMarkers(null, c)).toEqual([]);
  });
});
