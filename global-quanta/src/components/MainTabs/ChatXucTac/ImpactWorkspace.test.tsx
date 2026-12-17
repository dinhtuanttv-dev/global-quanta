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
  scannedAt: new Date().toISOString(), isStale: false, ageMinutes: 5, emerging: [], totalBenefitCount: 2, totalHarmCount: 1,
  upMovers: [{ rank: 1, prevRank: 4, ticker: "KLB", label: "Tin KLB", compositeScore: 40, isWatchlisted: false }, { rank: 2, prevRank: null, ticker: "HPG", label: "Tin HPG", compositeScore: 30, isWatchlisted: false }],
  downMovers: [{ rank: 1, prevRank: 1, ticker: "VCB", label: "Tin xấu VCB", compositeScore: 35, isWatchlisted: false }],
  sectors: [
    { sector: "Ngan hang", netScore: 2, opportunityScore: 0, tickerCount: 1, isNew: false, freshnessScore: 1, primaryCards: [card("VCB")], cascadeCards: [] },
    { sector: "Thep", netScore: 1, opportunityScore: 0, tickerCount: 1, isNew: false, freshnessScore: 1, primaryCards: [card("HPG")], cascadeCards: [] },
  ],
  tickerImpacts: { HPG: { direction: "benefit", compositeScore: 30 }, VCB: { direction: "harm", compositeScore: 35 }, KLB: { direction: "benefit", compositeScore: 40 }, HSG: { direction: "benefit", compositeScore: 12 }, ZZZ: { direction: "benefit", compositeScore: 5 } },
};
const calls = vi.hoisted(() => ({ ws: [] as string[] }));
vi.mock("../../../hooks/useWorldStrategy", () => ({ useWorldStrategy: () => ({ data: strategy }) }));
vi.mock("../../../hooks/useWorldSectorScores", () => ({ useWorldSectorScores: () => ({ data: { rows: [] } }) }));
vi.mock("../../../hooks/useCommoditySnapshot", () => ({ useCommoditySnapshot: () => ({ data: { items: [] } }) }));
vi.mock("../../../hooks/useCatalystData", () => ({ useCatalystData: () => ({ snapshot, refresh: () => {} }) }));
vi.mock("../KetNoiTheGioi/worldSectors/WorldSectorDrawer", () => ({ default: ({ icb }: { icb: string }) => <div data-testid={`drawer-${icb}`} /> }));
const T = vi.hoisted(() => ({ taxonomy: { HPG: { l2: "1700", l3: "1750" }, HSG: { l2: "1700", l3: "1750" }, VCB: { l2: "8300", l3: "8350" }, KLB: { l2: "8300", l3: "8350" } } as Record<string, { l2?: string; l3?: string }> | null }));
vi.mock("../../../hooks/useSectorRotation", () => ({ useSectorTaxonomy: () => T.taxonomy }));
vi.mock("../../elite10/center/StockImpactCard", () => ({ default: ({ ticker }: { ticker: string }) => <div data-testid="elite-impact">{ticker}</div> }));
vi.mock("../../../services/marketDataClient", () => ({
  fetchMarketJson: async (u: string, _q: unknown, init: { body: string }) => {
    if (u.startsWith("/api/catalysts/reaction/")) return { ticker: "HPG", noteVi: "Biến động thô kể từ tin.", items: [
      { sourceId: "evt_1", title: "Giá thép tăng", direction: "benefit", publishedAt: "2026-12-10T20:00:00Z", baseDate: "2026-12-11", lastDate: "2026-12-15", sessions: 2, partial: false, stockPct: 0.0784, indexPct: 0.0137 },
      { sourceId: "evt_2", title: "Tin không ngày", direction: "harm", publishedAt: null, reasonVi: "Không tìm thấy ngày đăng của tin." },
    ] };
    if (u.startsWith("/api/elite/impact/")) return { layers: [
      { id: "earnings", labelVi: "Kết quả kinh doanh", available: true, direction: 1, seal: "THĂM DÒ" },
      { id: "world_short", labelVi: "Thế giới ngắn hạn", available: true, direction: -1, seal: "MỘT PHẦN" },
      { id: "catalyst", labelVi: "Chất xúc tác", available: true, direction: 1, seal: "ĐANG TÍCH LUỸ" },
      { id: "events", labelVi: "Sự kiện", available: true, direction: 1, seal: "ĐANG TÍCH LUỸ" },
      { id: "commodity", labelVi: "Hàng hoá", available: false, direction: null, seal: "MÔ TẢ" },
    ] };
    const { ticker } = JSON.parse(init.body); calls.ws.push(ticker);
    return { ok: true, data: { ticker, icb: null, sector: ticker === "HPG" ? { icb: "1750", nameVi: "Kim loại công nghiệp" } : null, sectorShort: null, sectorMedium: null, stockExposure: null, drivers: [], note: null } };
  },
  marketUrl: (p: string) => p,
}));

import ImpactWorkspace, { classifyQuery } from "./ImpactWorkspace";
import { EMPTY_SELECTION, type ImpactSelection } from "../../../lib/catalyst/impactUrl";

function Host({ init = EMPTY_SELECTION, asks = [] as string[], onOpenRadar }: { init?: ImpactSelection; asks?: string[]; onOpenRadar?: () => void }) {
  const [sel, setSel] = useState<ImpactSelection>(init);
  return <ImpactWorkspace onAsk={(q) => asks.push(q)} sel={sel} onSel={setSel} onOpenRadar={onOpenRadar} />;
}
const flush = () => new Promise((r) => setTimeout(r, 0));
const search = (v: string) => {
  fireEvent.change(screen.getByTestId("impact-global-search"), { target: { value: v } });
  fireEvent.click(screen.getByTestId("impact-global-search").closest("form")!.querySelector("button[type=submit]")!);
};
afterEach(() => { cleanup(); calls.ws.length = 0; T.taxonomy = { HPG: { l2: "1700", l3: "1750" }, HSG: { l2: "1700", l3: "1750" }, VCB: { l2: "8300", l3: "8350" }, KLB: { l2: "8300", l3: "8350" } }; });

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

describe("ImpactWorkspace (A3 + B1–B3)", () => {
  it("B1: cột xúc tác nối mọi mã qua phân ngành, xếp theo điểm (KLB ngoài nhóm thành phần lớn vẫn có)", async () => {
    render(<Host />);
    const bank = screen.getByTestId("impact-row-8300").textContent ?? "";
    expect(bank).toContain("▲ KLB");
    expect(bank).toContain("▼ VCB");
    expect(screen.getByTestId("impact-row-1750").textContent).toContain("▲ HPG, HSG");
    expect(screen.getByTestId("impact-unmatched").textContent).toContain("1 mã");
  });

  it("B1 dự phòng: chưa có phân ngành thì cột xúc tác dùng cách cũ (nhóm thành phần lớn)", () => {
    T.taxonomy = null;
    render(<Host />);
    expect(screen.getByTestId("impact-row-8300").textContent).not.toContain("KLB");
  });

  it("A3: bảng mã 4 chế độ giữ đúng tập dữ liệu cũ; bấm mã -> Mã đang chọn, không tự lọc theo ngành", async () => {
    render(<Host />);
    expect(screen.getByTestId("impact-ticker-row-KLB").textContent).toContain("+3");
    expect(screen.getByTestId("impact-ticker-row-HPG").textContent).toContain("mới");
    expect(screen.queryByTestId("impact-ticker-row-VCB")).toBeNull();
    fireEvent.click(screen.getByTestId("impact-ticker-mode-harm"));
    expect(screen.getByTestId("impact-ticker-row-VCB").textContent).toContain("▼ tiêu cực");
    fireEvent.click(screen.getByTestId("impact-ticker-mode-cards"));
    expect(screen.getByTestId("impact-ticker-row-KLB")).toBeTruthy();
    expect(screen.getByTestId("impact-ticker-row-ZZZ")).toBeTruthy();
    fireEvent.click(screen.getByTestId("impact-ticker-mode-rank"));
    expect(screen.getByTestId("impact-ticker-row-KLB")).toBeTruthy();
    expect(screen.queryByTestId("impact-ticker-row-HPG")).toBeNull(); // chưa có hạng trước
    expect(screen.queryByTestId("impact-ticker-row-VCB")).toBeNull(); // không đổi hạng
    fireEvent.click(screen.getByTestId("impact-ticker-row-KLB"));
    await flush(); await flush();
    expect(calls.ws).toEqual(["KLB"]);
    expect(screen.queryByTestId("impact-chip-icb")).toBeNull();
  });

  it("A3: chọn ngành -> chi tiết ngành (mọi mã, ★ thành phần lớn), bảng mã lọc theo ngành, thẻ xúc tác chỉ của ngành; nút mở phân tích thế giới", async () => {
    render(<Host />);
    fireEvent.click(screen.getByTestId("impact-row-8300"));
    const det = screen.getByTestId("impact-sector-detail").textContent ?? "";
    expect(det).toContain("▲ 1");
    expect(det).toContain("▼ 1");
    expect(screen.getByTestId("impact-sector-ticker-VCB").textContent).toContain("★");
    expect(screen.getByTestId("impact-sector-ticker-KLB").textContent).not.toContain("★");
    expect(screen.getByTestId("impact-ticker-icb-note").textContent).toContain("1/2");
    expect(screen.queryByTestId("impact-ticker-row-HPG")).toBeNull();
    expect(document.querySelector('[data-testid="catalyst-impact"]')!.textContent).toContain("Ngân hàng");
    expect(document.querySelector('[data-testid="catalyst-impact"]')!.textContent).not.toContain("Tin HPG");
    expect(screen.queryByTestId("impact-open-world")).toBeNull(); // ngành chưa có điểm thế giới -> không có nút
  });

  it("A3: chế độ bản đồ nhiệt; danh sách Movers / Top cũ không lặp lại trong khối xúc tác", () => {
    render(<Host />);
    const ci = document.querySelector('[data-testid="catalyst-impact"]')!.textContent ?? "";
    expect(ci).not.toContain("BẢN ĐỒ NHIỆT");
    fireEvent.click(screen.getByTestId("impact-sector-mode-heat"));
    expect(screen.getByTestId("impact-heatmap").textContent).toContain("BẢN ĐỒ NHIỆT");
    expect(screen.queryByTestId("impact-sector-board")).toBeNull();
  });

  it("B2 + B3: mã đang chọn có hồ sơ 7 lớp và dòng đồng thuận (xúc tác + sự kiện tính là một)", async () => {
    render(<Host init={{ ticker: "HPG", icb: null, query: "" }} />);
    await flush(); await flush(); await flush();
    expect(screen.getByTestId("elite-impact").textContent).toBe("HPG");
    const c = screen.getByTestId("impact-consensus").textContent ?? "";
    expect(c).toContain("mâu thuẫn");
    expect(c).toContain("Chất xúc tác + Sự kiện");
    expect(c).toContain("1 lớp chưa có dữ liệu");
  });

  it("B4 + B5: giá sau tin (thô, mã và VN-Index để riêng, lý do khi thiếu ngày) và nút sang Event Radar", async () => {
    let opened = 0;
    render(<Host init={{ ticker: "HPG", icb: null, query: "" }} onOpenRadar={() => { opened++; }} />);
    await flush(); await flush(); await flush();
    const r1 = screen.getByTestId("impact-reaction-evt_1").textContent ?? "";
    expect(r1).toContain("+7,8%");
    expect(r1).toContain("VN-Index +1,4%");
    expect(r1).toContain("sau 2 phiên");
    expect(screen.getByTestId("impact-reaction-evt_2").textContent).toContain("ngày đăng");
    expect(screen.getByTestId("impact-reaction").textContent).toContain("Biến động thô");
    fireEvent.click(screen.getByTestId("impact-open-radar"));
    expect(opened).toBe(1);
  });
});
