// A2 (docs/vi-mo-tac-dong/02 §3): ô tìm chung, lựa chọn, bằng chứng theo lớp; dùng lại khối của main.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import { useState } from "react";

const strategy = {
  vnLast: "2026-12-16", version: "S1",
  evidence: { short: { label: "EVIDENCE", ic: 0.0203, t: 2.5, version: "WS-v1", sample: "x" }, medium: { label: "EXPERIMENTAL", reasonVi: "không đạt" } },
  regime: { stressed: false, vix: 15, vixChg: 1, date: "2026-12-16", noteVi: "" },
  short: { n: 3, rows: [
    { icb: "1750", nameVi: "Kim loại công nghiệp", parent: null, stance: "overweight", alphaBps: 3.5, pOutperform: 0.51, constituents: [{ ticker: "HPG", weight: 0.25 }] },
    { icb: "8300", nameVi: "Ngân hàng", parent: null, stance: "neutral", alphaBps: 1, pOutperform: 0.5, constituents: [{ ticker: "VCB", weight: 0.3 }] },
    { icb: "8600", nameVi: "Bất động sản", parent: null, stance: "underweight", alphaBps: -4, pOutperform: 0.49, constituents: [{ ticker: "VHM", weight: 0.3 }] },
  ] },
  medium: [],
};
const card = (ticker: string) => ({ ticker, sourceId: `s-${ticker}`, sourceTitle: `Tin ${ticker}`, direction: "benefit", netSignedImpact: 1, propagationDistance: "direct", hopCount: 1, horizon: "short", scheduled: false, daysRemaining: null, corroborationCount: 1, historicalWinRate: 50, priceInStatus: "reflected", volumeFlag: "none", foreignFlowDirection: "none", opportunityScore: 1, compositeScore: 30 });
const snapshot = {
  scannedAt: new Date().toISOString(), isStale: false, ageMinutes: 5, emerging: [], upMovers: [], downMovers: [], totalBenefitCount: 2, totalHarmCount: 0,
  sectors: [
    { sector: "Ngan hang", netScore: 2, opportunityScore: 0, tickerCount: 1, isNew: false, freshnessScore: 1, primaryCards: [card("VCB")], cascadeCards: [] },
    { sector: "Thep", netScore: 1, opportunityScore: 0, tickerCount: 1, isNew: false, freshnessScore: 1, primaryCards: [card("HPG")], cascadeCards: [] },
  ],
  tickerImpacts: { HPG: { direction: "benefit", compositeScore: 30 }, VCB: { direction: "benefit", compositeScore: 30 } },
};
const calls = vi.hoisted(() => ({ ws: [] as string[] }));
vi.mock("../../../hooks/useWorldStrategy", () => ({ useWorldStrategy: () => ({ data: strategy }) }));
vi.mock("../../../hooks/useWorldSectorScores", () => ({ useWorldSectorScores: () => ({ data: { rows: [] } }) }));
vi.mock("../../../hooks/useCommoditySnapshot", () => ({ useCommoditySnapshot: () => ({ data: { items: [] } }) }));
vi.mock("../../../hooks/useCatalystData", () => ({ useCatalystData: () => ({ snapshot, refresh: () => {} }) }));
vi.mock("../KetNoiTheGioi/worldSectors/WorldSectorDrawer", () => ({ default: () => null }));
vi.mock("../../../services/marketDataClient", () => ({
  fetchMarketJson: async (_u: string, _q: unknown, init: { body: string }) => {
    const { ticker } = JSON.parse(init.body); calls.ws.push(ticker);
    return { ok: true, data: { ticker, icb: null, sector: ticker === "HPG" ? { icb: "1750", nameVi: "Kim loại công nghiệp" } : null, sectorShort: null, sectorMedium: null, stockExposure: null, drivers: [], note: null } };
  },
  marketUrl: (p: string) => p,
}));

import ImpactWorkspace, { classifyQuery } from "./ImpactWorkspace";
import { EMPTY_SELECTION, type ImpactSelection } from "../../../lib/catalyst/impactUrl";

function Host({ init = EMPTY_SELECTION, asks = [] as string[] }: { init?: ImpactSelection; asks?: string[] }) {
  const [sel, setSel] = useState<ImpactSelection>(init);
  return <ImpactWorkspace onAsk={(q) => asks.push(q)} sel={sel} onSel={setSel} />;
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const search = (v: string) => {
  fireEvent.change(screen.getByTestId("impact-global-search"), { target: { value: v } });
  fireEvent.click(screen.getByTestId("impact-global-search").closest("form")!.querySelector("button[type=submit]")!);
};
afterEach(() => { cleanup(); calls.ws.length = 0; });

describe("classifyQuery", () => {
  const names = ["Ngân hàng", "Kim loại công nghiệp", "Thep"];
  it("3–5 ký tự không trùng tên ngành là mã; trùng tên ngành hoặc dài hơn là chữ", () => {
    expect(classifyQuery(" hpg ", names)).toEqual({ ticker: "HPG" });
    expect(classifyQuery("thep", names)).toEqual({ query: "thep" });
    expect(classifyQuery("ngân hàng", names)).toEqual({ query: "ngân hàng" });
    expect(classifyQuery("   ", names)).toBeNull();
  });
});

describe("ImpactWorkspace (A2)", () => {
  it("gõ mã: tra ws_stock một lần, hiện Mã đang chọn, tô ngành của mã, lọc thẻ xúc tác theo mã; không tự hỏi AI", async () => {
    const asks: string[] = [];
    render(<Host asks={asks} />);
    expect(screen.getByTestId("impact-selected-empty")).toBeTruthy();
    search("hpg");
    await flush(); await flush();
    expect(calls.ws).toEqual(["HPG"]);
    expect(screen.getByTestId("impact-selected").textContent).toContain("Mã đang chọn · HPG");
    expect(screen.getByTestId("impact-chip-ticker").textContent).toContain("HPG");
    expect(screen.getByTestId("impact-row-1750").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByTestId("impact-row-8300").getAttribute("aria-selected")).toBe("false");
    expect(screen.getByTestId("catalyst-filter-note").textContent).toContain("(1 ngành)");
    expect(screen.queryByTestId("catalyst-search")).toBeNull();
    expect(asks).toEqual([]);
  });

  it("gõ tên ngành: lọc bảng ICB và thẻ ngành xúc tác, không tra mã", async () => {
    render(<Host />);
    search("ngân hàng");
    await flush();
    expect(calls.ws).toEqual([]);
    expect(screen.queryByTestId("impact-row-1750")).toBeNull();
    expect(screen.getByTestId("impact-row-8300")).toBeTruthy();
    expect(screen.getByTestId("impact-sector-filter-note").textContent).toContain("1/3");
    expect(screen.getByTestId("catalyst-filter-note").textContent).toContain("(1 ngành)");
  });

  it("bấm dòng ngành để chọn / bỏ chọn; Bỏ chọn xoá hết", async () => {
    render(<Host />);
    fireEvent.click(screen.getByTestId("impact-row-8600"));
    expect(screen.getByTestId("impact-chip-icb").textContent).toContain("Bất động sản");
    fireEvent.click(screen.getByTestId("impact-row-8600"));
    expect(screen.queryByTestId("impact-chip-icb")).toBeNull();
    search("VCB"); await flush(); await flush();
    fireEvent.click(screen.getByText("Bỏ chọn"));
    expect(screen.queryByTestId("impact-selection")).toBeNull();
    expect(screen.getByTestId("impact-selected-empty")).toBeTruthy();
  });

  it("mở từ URL đã có mã: tra ngay, bằng chứng theo lớp có đủ 4 lớp và ghi chú X6", async () => {
    render(<Host init={{ ticker: "VCB", icb: null, query: "" }} />);
    await flush(); await flush();
    expect(calls.ws).toEqual(["VCB"]);
    const ev = screen.getByTestId("impact-evidence").textContent ?? "";
    for (const k of ["Ngành ngắn hạn", "WS-v1", "Ngành trung hạn", "Hàng hoá dẫn dắt", "Chất xúc tác", "Vì sao chiều"]) expect(ev).toContain(k);
  });
});
