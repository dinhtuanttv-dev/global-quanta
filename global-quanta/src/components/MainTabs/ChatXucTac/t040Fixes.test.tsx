// T-040 (rà soát độc lập T-039, GPT): mỗi test ứng với một phát hiện đã xác minh; tất cả phải lỗi trên mã trước khi sửa.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../test/rtl-lite";
import { provenanceRows, type MacroSeriesResponse, type PulseTile } from "./macroHub/macroHubData";

const M = vi.hoisted(() => ({ swr: {} as Record<string, { data?: unknown; error?: Error; isLoading?: boolean }> }));
vi.mock("swr", () => ({ default: (key: string[]) => ({ isLoading: false, ...(M.swr[key[0]] ?? {}) }) }));
vi.mock("../../../services/marketDataClient", () => ({ fetchMarketJson: async () => ({}) }));
vi.mock("./EventRadarPanel", () => ({ default: ({ initialTicker, onTickerFilterChange }: { initialTicker?: string | null; onTickerFilterChange?: (t: string | null) => void }) =>
  <div data-testid="radar-panel">{initialTicker ?? ""}<button data-testid="clear" onClick={() => onTickerFilterChange?.(null)} /></div> }));
vi.mock("./eventResearch/EventResearchWorkspace", () => ({ default: () => <div data-testid="research" /> }));

import EventRadarWorkspace from "./EventRadarWorkspace";
import MacroStatus from "./macroHub/MacroStatus";
import MacroPulse from "./macroHub/MacroPulse";
import MacroUpcoming from "./macroHub/MacroUpcoming";

const DIR = join(process.cwd(), "src/components/MainTabs/ChatXucTac");
const read = (f: string) => readFileSync(join(DIR, f), "utf8");
const tiles = (ids: string[]): MacroSeriesResponse => ({ asOf: "2026-12-17T08:00:00Z", series: ids.map((id) => ({ id, nameVi: id, role: "factor" as const, n: 200, last: "2026-11", points: [{ period: "2026-10", value: 10 }, { period: "2026-11", value: 11 }] })) });
const SIX = ["CPI", "EX", "VNINDEX", "DXY", "FED", "OIL"];
const LIVE_OK = { asOf: "2026-12-17", today: "2026-12-17", series: {}, overdue: [] };
const q = (id: string) => document.querySelector(`[data-testid="${id}"]`);

afterEach(() => { cleanup(); M.swr = {}; window.localStorage.clear(); });

describe("#1 nút từ Tổng quan luôn mở danh sách Radar", () => {
  it("forceRadar bỏ qua phần 'chuyên sâu' đã nhớ", () => {
    window.localStorage.setItem("gq.eventRadar.section.v1", "research");
    render(<EventRadarWorkspace forceRadar radarExtra={<div data-testid="cal" />} />);
    expect(screen.getByTestId("cal")).toBeTruthy();
    expect(q("research")).toBeNull();
  });
  it("ChatXucTacTab: nút lịch dùng đích riêng (calendar), cuộn tới lịch đầy đủ", () => {
    const tab = read("ChatXucTacTab.tsx");
    expect(tab).toMatch(/onOpenCalendar=\{\(\) => openRadar\("calendar"\)\}/);
    expect(tab).toMatch(/forceRadar=\{radarForce != null\}/);
    expect(tab).toMatch(/extraFirst=\{radarForce === "calendar"\}/);
    expect(read("macroHub/MacroHub.tsx")).toMatch(/onMore=\{onOpenCalendar \?\? onOpenRadar\}/);
  });
});

describe("#1b lịch lên đầu khi mở từ nút lịch", () => {
  it("extraFirst: lịch đứng trước danh sách Radar", () => {
    render(<EventRadarWorkspace forceRadar extraFirst radarExtra={<div data-testid="cal" />} />);
    expect(screen.getByTestId("cal").compareDocumentPosition(screen.getByTestId("radar-panel")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("#2 bộ lọc mã đã xoá không tự gắn lại", () => {
  it("xoá HPG → sang chuyên sâu → quay lại: không còn HPG", () => {
    render(<EventRadarWorkspace initialTicker="HPG" />);
    expect(screen.getByTestId("radar-panel").textContent).toBe("HPG");
    fireEvent.click(screen.getByTestId("clear"));
    fireEvent.click(document.getElementById("event-workspace-research-tab")!);
    fireEvent.click(document.getElementById("event-workspace-radar-tab")!);
    expect(screen.getByTestId("radar-panel").textContent).toBe("");
  });
});

describe("#3–#5 chip 'Đủ kỳ' chỉ khi thật sự đủ", () => {
  it("#3 thiếu thẻ: không 'đủ kỳ', có chip N/6", () => {
    M.swr = { "macro-pulse": { data: tiles(["CPI"]) }, "macro-live": { data: LIVE_OK } };
    render(<MacroStatus />);
    expect(q("macro-status-ok")).toBeNull();
    expect(screen.getByTestId("macro-status-partial").textContent).toBe("Có số liệu 1/6 chỉ số");
  });
  it("#4 /live chưa về: không 'đủ kỳ'", () => {
    M.swr = { "macro-pulse": { data: tiles(SIX) }, "macro-live": {} };
    render(<MacroStatus />);
    expect(q("macro-status-ok")).toBeNull();
    expect(screen.getByTestId("macro-status-live-pending")).toBeTruthy();
  });
  it("#5 làm mới lỗi khi còn bộ đệm: cảnh báo, không 'đủ kỳ'", () => {
    M.swr = { "macro-pulse": { data: tiles(SIX), error: new Error("502") }, "macro-live": { data: LIVE_OK, error: new Error("504") } };
    render(<MacroStatus />);
    expect(q("macro-status-ok")).toBeNull();
    expect(screen.getByTestId("macro-status-refresh-error")).toBeTruthy();
    expect(screen.getByTestId("macro-status-live-stale")).toBeTruthy();
  });
  it("đủ 6 thẻ + /live đã về, không lỗi → 'đủ kỳ'", () => {
    M.swr = { "macro-pulse": { data: tiles(SIX) }, "macro-live": { data: LIVE_OK } };
    render(<MacroStatus />);
    expect(screen.getByTestId("macro-status-ok")).toBeTruthy();
  });
});

describe("#6 ⓘ không mô tả giá ngày bị ẩn trên thẻ", () => {
  it("giá ngày lệch kỳ → dòng cảnh báo, không 'so cuối tháng'", () => {
    const t = { id: "OIL", label: "Dầu Brent", sub: "USD/thùng", period: "2026-11", value: 80, unit: "", digits: 1, delta: 1, deltaUnit: "%", stale: false, points: [] } as PulseTile;
    const rows = provenanceRows(t, { last: { period: "2026-10", value: 79, source: "EIA" }, release: null, overdue: false, live: { date: "2026-12-17", value: 83, source: "Yahoo", vsClosePct: 1, closedPeriod: "2026-10" } }, undefined);
    const live = rows.find((r) => r.k === "Giá ngày")!;
    expect(live.warn).toBe(true);
    expect(live.v).toContain("lệch kỳ");
    expect(rows.find((r) => r.k === "Nguồn số tháng")!.warn).toBe(true);
  });
});

describe("#7 cả hai API lỗi: không khẳng định số tháng vẫn hiện", () => {
  it("không có thẻ → không có câu 'vẫn hiện bình thường'", () => {
    M.swr = { "macro-pulse": { error: new Error("500") }, "macro-live": { error: new Error("500") } };
    render(<MacroPulse />);
    expect(screen.getByTestId("pulse-live-failed").textContent).not.toContain("vẫn hiện bình thường");
  });
});

describe("#9 #10 #14 lịch xem trước", () => {
  const cal = (events: unknown[]) => ({ "macro-upcoming": { data: { mode: "real", asOf: "2026-12-17", events } } });
  it("#9 lịch rỗng: không hiện '0/0'", () => {
    M.swr = cal([]);
    render(<MacroUpcoming limit={4} onMore={() => {}} />);
    expect(screen.getByTestId("macro-upcoming-preview").textContent).not.toContain("0/0");
  });
  it("#10 limit=0 → 0 dòng", () => {
    M.swr = cal([{ id: "a", kind: "fomc", title: "FOMC", date: "2026-12-20", daysRemaining: 3, estimated: false }]);
    render(<MacroUpcoming limit={0} />);
    expect(document.querySelectorAll('[data-testid="macro-upcoming-row"]').length).toBe(0);
  });
  it("#14 màu loại mốc: không xanh/đỏ tăng giảm", () => {
    M.swr = cal([{ id: "a", kind: "fomc", title: "FOMC", date: "2026-12-20", daysRemaining: 3, estimated: false }, { id: "b", kind: "alert", title: "CPI cao", date: "2026-12-17", daysRemaining: 0 }, { id: "c", kind: "release", title: "GSO", date: "2026-12-29", daysRemaining: 12, estimated: true }]);
    render(<MacroUpcoming />);
    const color = (k: string) => (document.querySelector(`[data-kind="${k}"]`) as HTMLElement).style.color;
    expect([color("official"), color("signal"), color("estimated")]).toEqual(["var(--ta-mint)", "var(--q-warn)", "var(--q-text-3)"]);
    expect(read("macroHub/MacroUpcoming.tsx")).not.toMatch(/text-(rose|emerald)-300\/90/);
  });
});

describe("#11 aria-controls chỉ trỏ tới id đang có", () => {
  it("nút ⓘ: không aria-controls khi đóng; có khi mở và id tồn tại", () => {
    M.swr = { "macro-pulse": { data: tiles(["CPI"]) }, "macro-live": { data: LIVE_OK } };
    render(<MacroPulse />);
    const b = screen.getByTestId("pulse-prov-btn-CPI");
    expect(b.getAttribute("aria-controls")).toBeNull();
    fireEvent.click(b);
    expect(document.getElementById(b.getAttribute("aria-controls")!)).toBeTruthy();
  });
  it("nút mở tin vĩ mô cùng quy tắc", () => {
    expect(read("macroHub/MacroHub.tsx")).toMatch(/aria-controls=\{newsOpen \? "mh-news-body" : undefined\}/);
  });
});

describe("#8 #12 #13 #15 (Tác động, Radar)", () => {
  it("#8 chưa có 22 ngành thì chưa đếm mã không khớp", () => {
    expect(read("ImpactWorkspace.tsx")).toMatch(/taxonomy && rows\.length > 0 \? catalystByIcbFull/);
  });
  it("#12 nút chế độ bảng ngành là nút bật/tắt, không giả tab", () => {
    const src = read("ImpactWorkspace.tsx");
    expect(src).toMatch(/aria-pressed=\{sectorMode === id\}/);
    expect(src).not.toMatch(/role="tablist" aria-label="Chế độ bảng ngành"/);
  });
  it("#13 thẻ sự kiện không dùng đỏ cho mức chú ý; nhãn mức theo SEVERITY_MARK", () => {
    const src = read("EventRadarPanel.tsx");
    expect(src).not.toMatch(/border-rose-500\/50/);
    expect(src).toMatch(/data-testid="event-severity-badge" style=\{\{ color: mark\.fill \}\}/);
  });
  it("#15 SVG Radar giữ tối thiểu 540px (chữ 11 đơn vị = 11px), cuộn trong khung", () => {
    expect(read("EventRadarPanel.tsx")).toMatch(/overflow-x-auto[^>]*data-testid="event-radar-plot-scroll"[\s\S]*?min-w-\[540px\]/);
  });
});
