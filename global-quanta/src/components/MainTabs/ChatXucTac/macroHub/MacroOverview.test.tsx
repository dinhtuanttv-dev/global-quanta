// T-039 PR-06: Tổng quan theo phương án A — ba tầng, trạng thái + miễn trừ thấy ngay, tin vĩ mô đóng sẵn (chỉ tải khi mở).
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import { overviewStatus, type MacroLiveResponse, type MacroSeriesResponse } from "./macroHubData";

const M = vi.hoisted(() => ({ series: undefined as unknown, live: undefined as unknown, liveErr: undefined as Error | undefined, events: 0 }));
vi.mock("swr", () => ({ default: (key: string[]) => key[0] === "macro-pulse" ? { data: M.series, error: undefined, isLoading: !M.series }
  : { data: M.live, error: M.liveErr, isLoading: false } }));
vi.mock("../../../../services/marketDataClient", () => ({ fetchMarketJson: async () => ({}) }));
vi.mock("./DomesticBrief", () => ({ default: () => <div data-testid="t-brief" /> }));
vi.mock("./MacroPulse", () => ({ default: () => <div data-testid="t-pulse" /> }));
vi.mock("./MacroUpcoming", () => ({ default: ({ limit }: { limit?: number }) => <div data-testid="t-upcoming">{limit}</div> }));
vi.mock("./BrokerConsensus", () => ({ default: () => <div data-testid="t-broker" /> }));
vi.mock("../../KetNoiTheGioi/center/AiBriefPanel", () => ({ default: () => <div data-testid="t-ai" /> }));
vi.mock("../eventResearch/MacroEventsPanel", () => ({ default: () => { M.events++; return <div data-testid="t-events" />; } }));

import MacroHub from "./MacroHub";

const series: MacroSeriesResponse = { asOf: "2026-12-17T08:00:00Z", series: [
  { id: "CPI", nameVi: "CPI", role: "factor", n: 200, last: "2026-11", points: [{ period: "2026-10", value: 3.1 }, { period: "2026-11", value: 3.3 }] },
  { id: "OIL", nameVi: "Dầu", role: "factor", n: 200, last: "2026-06", points: [{ period: "2026-05", value: 80 }, { period: "2026-06", value: 82 }] },
] };
const live = { asOf: "2026-12-17", today: "2026-12-17", series: {}, overdue: [{ id: "CPI", nameVi: "CPI Việt Nam", nextPeriod: "2026-12", expected: "2026-12-06", overdueDays: 11 }] } as MacroLiveResponse;

// Đủ 6 thẻ, kỳ còn mới (T-040: "đủ kỳ" chỉ khi đủ 6 thẻ).
const full6: MacroSeriesResponse = { asOf: series.asOf, series: ["CPI", "EX", "VNINDEX", "DXY", "FED", "OIL"].map((id) => ({ id, nameVi: id, role: "factor" as const, n: 200, last: "2026-11", points: [{ period: "2026-10", value: 10 }, { period: "2026-11", value: 11 }] })) };

afterEach(() => { cleanup(); M.series = undefined; M.live = undefined; M.liveErr = undefined; M.events = 0; });

describe("overviewStatus (T-039 PR-06)", () => {
  it("kỳ mới nhất, chuỗi cũ, nguồn chậm, giá ngày lỗi — chỉ gộp trường có sẵn", () => {
    expect(overviewStatus(series, live, false)).toEqual({ tiles: 2, latestPeriod: "2026-11", asOf: "2026-12-17T08:00:00Z", stale: ["Dầu Brent"], overdue: ["CPI Việt Nam"], liveFailed: false });
    expect(overviewStatus(undefined, undefined, true)).toEqual({ tiles: 0, latestPeriod: null, asOf: null, stale: [], overdue: [], liveFailed: true });
  });
});

describe("Tổng quan phương án A (T-039 PR-06)", () => {
  it("ba tầng đúng thứ tự: trạng thái + bản tin → 6 chỉ số → AI/CTCK + mốc công bố", () => {
    M.series = series; M.live = live;
    render(<MacroHub onOpenRadar={() => {}} />);
    const order = ["macro-status", "t-brief", "t-pulse", "t-ai", "t-broker", "t-upcoming"].map((id) => screen.getByTestId(id));
    for (let i = 1; i < order.length; i++) expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByTestId("macro-tier-1").contains(order[0]) && screen.getByTestId("macro-tier-1").contains(order[1])).toBe(true);
    expect(screen.getByTestId("macro-tier-2").contains(order[2])).toBe(true);
    const t3 = screen.getByTestId("macro-tier-3");
    expect([3, 4, 5].every((i) => t3.contains(order[i]))).toBe(true);
    expect(screen.getByTestId("t-upcoming").textContent).toBe("4");
  });

  it("trạng thái: kỳ, cập nhật, số cũ, nguồn chậm; miễn trừ luôn hiện", () => {
    M.series = series; M.live = live;
    render(<MacroHub onOpenRadar={() => {}} />);
    expect(screen.getByTestId("macro-status-period").textContent).toBe("Kỳ mới nhất 11/2026");
    expect(screen.getByTestId("macro-status-asof").textContent).toBe("Cập nhật 17/12/2026");
    expect(screen.getByTestId("macro-status-stale").textContent).toBe("1 chuỗi cũ");
    expect(screen.getByTestId("macro-status-overdue").textContent).toBe("1 nguồn chậm công bố");
    expect(document.querySelector('[data-testid="macro-status-ok"]')).toBeNull();
    expect(screen.getByTestId("macro-disclaimer").textContent).toContain("không phát tín hiệu mua bán");
  });

  it("đang tải và giá ngày lỗi có nhãn riêng; đủ dữ liệu sạch thì ghi rõ", () => {
    M.liveErr = new Error("502");
    render(<MacroHub onOpenRadar={() => {}} />);
    expect(screen.getByTestId("macro-status-loading")).toBeTruthy();
    expect(screen.getByTestId("macro-status-live").textContent).toBe("Giá ngày chưa lấy được");
    cleanup(); M.liveErr = undefined;
    M.series = full6; M.live = { ...live, overdue: [] };
    render(<MacroHub onOpenRadar={() => {}} />);
    expect(screen.getByTestId("macro-status-ok")).toBeTruthy();
  });

  it("tin vĩ mô đóng sẵn, không tải tới khi mở", () => {
    M.series = series;
    render(<MacroHub onOpenRadar={() => {}} />);
    expect(M.events).toBe(0);
    expect(document.querySelector('[data-testid="t-events"]')).toBeNull();
    const tg = screen.getByTestId("macro-news-toggle");
    expect(tg.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(tg);
    expect(screen.getByTestId("t-events")).toBeTruthy();
    expect(tg.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("Nhịp vĩ mô không cắt tên (T-039 PR-06)", () => {
  it("tên chỉ số không dùng truncate", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(`${process.cwd()}/src/components/MainTabs/ChatXucTac/macroHub/MacroPulse.tsx`, "utf8");
    expect(src).toMatch(/data-testid=\{`pulse-label-\$\{t\.id\}`\}/);
    expect(src).not.toMatch(/<span className="truncate">\{t\.label\}/);
  });
});
