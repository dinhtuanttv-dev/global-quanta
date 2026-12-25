import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import type { NoteModel, PatternNotesDoc } from "../../../../hooks/usePatternNotes";
import type { OhlcvBar } from "../../../../lib/ta-command-center/types";
import { BRIEF_BANNED_RE } from "../../../../lib/ta-command-center/brief/wording";

// Không dùng vi.fn cho lời gọi AI (như overviewMove.test.tsx).
let calls: unknown[][] = [];
let impl: (...a: unknown[]) => Promise<unknown> = async () => ({});
vi.mock("../../../../hooks/usePatternNotes", () => ({ explainPatternModels: (...a: unknown[]) => { calls.push(a); return impl(...a); } }));
vi.mock("../../../../hooks/elite10/useEliteCenter", () => ({ useEliteDecision: () => ({ data: { any: 1 }, error: null, isLoading: false }) }));
vi.mock("../EliteHlStrip", () => ({ eliteStripGroups: () => ({ portfolio: [], queue: [{ ticker: "VRE", rank: 4, weight: null, pz: null, title: "" }], watch: [] }) }));

// PR 3: ghi lại khoá truyền vào 3 hook SWR (null = không gọi mạng).
const keys: { s3: (string | null)[]; vol: (string | null)[]; res: (string | null)[] } = { s3: [], vol: [], res: [] };
let gwData: { s3?: unknown; vol?: unknown; res?: unknown } = {};
vi.mock("../../../../hooks/useStructure3", () => ({ useStructure3: (s: string | null) => { keys.s3.push(s); return { data: s ? gwData.s3 : undefined, error: undefined, isLoading: !!s }; } }));
vi.mock("../../../../hooks/useVolumeAnalysis", () => ({ useVolumeAnalysis: (s: string | null, on: boolean) => { keys.vol.push(on ? s : null); return { data: s && on ? gwData.vol : undefined }; } }));
vi.mock("../flowCenter/FlowCenter", () => ({ useResearchSym: (s: string | null) => { keys.res.push(s); return { data: s ? gwData.res : undefined }; } }));

import InspectorBrief, { type InspectorBriefProps } from "./InspectorBrief";

function series(n: number, seed = 11): OhlcvBar[] {
  let s = seed, p = 20_000; const rnd = () => ((s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const out: OhlcvBar[] = [];
  for (let i = 0, day = 0; i < n; day++) {
    const dt = new Date(Date.UTC(2023, 0, 2) + day * 86_400_000); if (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) continue;
    const o = p, c = o * (1 + Math.sin(i / 70) * 0.004 + (rnd() - 0.5) * 0.03);
    out.push({ date: dt.toISOString().slice(0, 10), open: o, high: Math.max(o, c) * 1.005, low: Math.min(o, c) * 0.995, close: c, volume: 1e6 * (0.5 + rnd()) } as OhlcvBar);
    p = c; i++;
  }
  return out;
}
const model = (o: Partial<NoteModel>): NoteModel => ({
  id: "m1", source: "patterns", sourceLabel: "Pattern Scanner", template: "SYM_TRIANGLE", title: "Tam giác đối xứng", family: "triangle", timeframe: "D",
  dir: "bull", status: "FORMING", statusLabel: "Đang hình thành", score: null, window: { from: "2025-10-01", to: "2025-12-20" },
  points: [], lines: [], zones: [], levels: [{ label: "p", kind: "pivot", price: 24500 }, { label: "i", kind: "invalid", price: 22800 }], ratios: [], checks: [], plan: null, evidence: null, ...o,
});
const bars = series(400);
const notes = (models: NoteModel[]): PatternNotesDoc => ({ symbol: "VRE", engine: "x", dataAsOf: bars[bars.length - 1].date, priceBasis: null, hits: [], models, bars: { daily: [], weekly: [] }, disclaimer: "" });
const props = (o: Partial<InspectorBriefProps> = {}): InspectorBriefProps => ({
  ticker: "VRE", timeframe: "D", dailyBars: bars, dailyForming: false, wyScreen: null, notes: notes([model({}), model({ id: "m2", template: "CUP", title: "Cốc tay cầm", window: { from: "2024-01-01", to: "2024-06-01" } })]),
  pinnedId: null, snV3: false,
  smc: { obMap: [], obs: [], fvgs: [], bos: [], totals: { obs: 0, fvgs: 0, bos: 0, choch: 0, liquidity: 0, sweeps: 0 } } as never,
  vsa: [], currentBars: bars, displayBars: bars,
  rsi: { series: [], latest: 58.2, flat: false, needBars: 14 }, macd: { macdLine: [], signalLine: [], histogram: [], latest: { macd: 1, signal: 0.5, histogram: 0.41 } },
  adx: { series: [], latest: 24, trendStrength: "trung_binh", needBars: 28, plusDI: [], minusDI: [] }, elliottPro: "EW · iii của IM ↓ (đang chạy) · Sóng C ↓ (Chờ kích hoạt) · kích hoạt 20.500 · MT 19.750 · vô hiệu 23.000",
  priceAdjusted: true, eventsSkipped: 0, onOpen: vi.fn(), onOpenCard: vi.fn(), onDrawNote: vi.fn(), onDrawOb: vi.fn(), ...o,
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const roots: { root: Root; host: HTMLDivElement }[] = [];
function render(el: ReactElement) { const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host); act(() => root.render(el)); roots.push({ root, host }); return host; }
const q = (h: HTMLElement, id: string) => h.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const click = (el: HTMLElement | null) => act(() => { el!.click(); });
beforeEach(() => { calls = []; impl = async () => ({}); });
afterEach(() => { for (const r of roots.splice(0)) { act(() => r.root.unmount()); r.host.remove(); } });

describe("T-235 InspectorBrief (Mẫu A2)", () => {
  it("có dòng đầu + 3 chip + 4 khối; không còn tóm tắt cũ / Tin cậy %; không dính cụm cấm", () => {
    const h = render(<InspectorBrief {...props()} />);
    expect(q(h, "tb-headline")).not.toBeNull();
    expect(q(h, "tb-chips")!.querySelectorAll(".tb-chip")).toHaveLength(3);
    for (const id of ["tb-sec-structure", "tb-sec-pricevol", "tb-sec-pattern", "tb-sec-levels"]) expect(q(h, id)).not.toBeNull();
    expect(q(h, "brief-ai")).toBeNull();
    expect(q(h, "brief-text")).toBeNull();
    const text = h.textContent ?? "";
    expect(text).not.toMatch(/Tin cậy|Thuận tăng|Thuận giảm|Mục tiêu|\bMT \d|19\.750/);
    expect(q(h, "tb-sec-structure")!.textContent).toContain("Elliott v3 (chưa đo): iii của IM ↓ (đang chạy) · Sóng C ↓ (Chờ kích hoạt) · kích hoạt 20.500 · vô hiệu 23.000");
    expect(BRIEF_BANNED_RE.test(text)).toBe(false);
    expect(text).toMatch(/độ phủ \d\/3 nguồn/);
    expect(text).toMatch(/Mô tả, chưa kiểm định/);
    expect(text).toMatch(/Chưa có lợi thế T\+20 đã kiểm định/);
    expect(q(h, "tb-elite")!.textContent).toMatch(/Hàng chờ \(danh sách theo dõi\)/);
  });
  it("đang trong phiên: tầng 1 tính tới nến ngày đã đóng + có cảnh báo", () => {
    const h = render(<InspectorBrief {...props({ dailyForming: true })} />);
    const prev = bars[bars.length - 2].date;
    expect(q(h, "tb-headline")!.textContent).toContain(`${prev.slice(8, 10)}/${prev.slice(5, 7)}/${prev.slice(0, 4)}`);
    expect(q(h, "tb-warn")!.textContent).toMatch(/Đang trong phiên/);
  });
  it("khung W: tầng 1 vẫn khung D và có cảnh báo", () => {
    const a = q(render(<InspectorBrief {...props()} />), "tb-count")!.textContent;
    const b = render(<InspectorBrief {...props({ timeframe: "W", currentBars: bars.slice(0, 80) })} />);
    expect(q(b, "tb-count")!.textContent).toBe(a);
    expect(q(b, "tb-warn")!.textContent).toMatch(/tầng 1 cố định khung D/);
  });
  it("mô hình ghim đứng đầu; Xem thẻ / Vẽ gọi đúng callback", () => {
    const p = props({ pinnedId: "m2" });
    const h = render(<InspectorBrief {...p} />);
    expect(q(h, "tb-sec-pattern")!.textContent).toMatch(/Đã ghim: Cốc tay cầm/);
    click(q(h, "tb-open-card"));
    expect(p.onOpenCard).toHaveBeenCalledWith("m2");
    click(q(h, "tb-draw-note"));
    expect((p.onDrawNote as ReturnType<typeof vi.fn>).mock.calls[0][0].id).toBe("m2");
  });
  it("nút AI chỉ khi snV3, gọi /explain với id mô hình đầu bảng", async () => {
    expect(q(render(<InspectorBrief {...props()} />), "tb-ai")).toBeNull();
    impl = async () => ({ sentences: ["Câu mô tả."], label: "Mô tả, chưa kiểm định", ids: ["m1"] });
    const h = render(<InspectorBrief {...props({ snV3: true })} />);
    click(q(h, "tb-ai"));
    expect(calls).toEqual([["VRE", ["m1"]]]);
    await act(async () => { await Promise.resolve(); });
    expect(q(h, "tb-ai-result")!.textContent).toContain("Câu mô tả.");
  });
  it("mức giá lấy từ mô hình đầu bảng", () => {
    const t = q(render(<InspectorBrief {...props()} />), "tb-sec-levels")!.textContent ?? "";
    expect(t).toContain("24.500");
    expect(t).toContain("22.800");
  });
});

describe("T-235 PR 3 nạp lười (FEATURE_TA_BRIEF_AUTOLOAD)", () => {
  beforeEach(() => { keys.s3 = []; keys.vol = []; keys.res = []; gwData = {}; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const nonNull = (xs: (string | null)[]) => xs.filter((x) => x != null);
  it("cờ con tắt: 0 khoá khác null (không request), không có dòng Gateway", () => {
    const h = render(<InspectorBrief {...props()} />);
    act(() => { vi.advanceTimersByTime(2000); });
    expect([...nonNull(keys.s3), ...nonNull(keys.vol), ...nonNull(keys.res)]).toEqual([]);
    expect(q(h, "tb-gw-structure")).toBeNull();
    expect(q(h, "tb-gw-flow")).toBeNull();
  });
  it("cờ bật: chờ 500 ms rồi mới nạp; trước đó hiện 'đang tải'", () => {
    gwData = { s3: { symbol: "VRE", asOf: bars[bars.length - 1].date, structure: { context: { D: { date: bars[bars.length - 1].date, stage: "S2", dow: "UP" }, W: { date: "x", stage: "S2", dow: "UP" }, M: { date: null, stage: "NA", dow: "RANGE" } } } },
      vol: { asOf: bars[bars.length - 1].date, partialToday: false, today: { rvolMode: "daily", rvol20: 1.2 }, trend: { cmf20: 0.1, obvDirection: "up" }, foreign: { net5Val: 1e9 } } };
    const h = render(<InspectorBrief {...props({ autoload: true })} />);
    act(() => { vi.advanceTimersByTime(499); });
    expect(nonNull(keys.vol)).toEqual([]);
    expect(q(h, "tb-gw-flow")!.textContent).toContain("đang tải");
    act(() => { vi.advanceTimersByTime(1); });
    expect(nonNull(keys.s3)).toContain("VRE");
    expect(nonNull(keys.vol)).toContain("VRE");
    expect(nonNull(keys.res)).toContain("VRE");
    expect(q(h, "tb-gw-structure")!.textContent).toMatch(/^Gateway MTF: D GĐ 2/);
    expect(q(h, "tb-gw-flow")!.textContent).toContain("CMF20 0,10");
  });
  it("lướt mã nhanh: chỉ mã cuối được nạp", () => {
    const el = (t: string) => <InspectorBrief {...props({ autoload: true, ticker: t })} />;
    const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host); roots.push({ root, host });
    act(() => root.render(el("AAA"))); act(() => { vi.advanceTimersByTime(200); });
    act(() => root.render(el("BBB"))); act(() => { vi.advanceTimersByTime(200); });
    act(() => root.render(el("CCC"))); act(() => { vi.advanceTimersByTime(600); });
    expect([...new Set(nonNull(keys.vol))]).toEqual(["CCC"]);
  });
  it("tab trình duyệt ẩn: không nạp", () => {
    const spy = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    render(<InspectorBrief {...props({ autoload: true })} />);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(nonNull(keys.vol)).toEqual([]);
    spy.mockRestore();
  });
  it("lớp MTF đã nạp doc cùng mã: không gọi /structure3 lần hai", () => {
    const doc = { symbol: "VRE", asOf: "2026-12-24", structure: { context: { D: { date: "2026-12-24", stage: "S4", dow: "DOWN" }, W: { date: "x", stage: "S4", dow: "DOWN" }, M: { date: "x", stage: "S3", dow: "RANGE" } } } };
    const h = render(<InspectorBrief {...props({ autoload: true, structureDoc: doc as never })} />);
    act(() => { vi.advanceTimersByTime(600); });
    expect(nonNull(keys.s3)).toEqual([]);
    expect(q(h, "tb-gw-structure")!.textContent).toContain("D GĐ 4");
  });
});

describe("T-235 TVChartPanel: Bản tin là bảng Tổng quan duy nhất (PR 5)", () => {
  const src = fs.readFileSync(path.resolve(__dirname, "../TVChartPanel.tsx"), "utf8");
  it("cả hai chỗ render (bảng phụ + sheet di động) dùng InspectorBrief; InspectorOverview đã gỡ", () => {
    expect(src.match(/<InspectorBrief \{\.\.\.briefProps\}/g)).toHaveLength(2);
    expect(src).not.toMatch(/InspectorOverview|taBrief === true/);
    for (const f of ["InspectorOverview.tsx", "SessionBrief.tsx", "DataSummaryAi.tsx"]) expect(fs.existsSync(path.resolve(__dirname, f))).toBe(false);
  });
  it("return sớm nằm sau mọi hook", () => {
    const lines = src.split(/\r?\n/);
    const ret = lines.findIndex((l) => l.includes("if (bars.length === 0) return <div"));
    const end = lines.findIndex((l, i) => i > ret && l.startsWith("function closeOpenPopovers"));
    expect(ret).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(ret);
    const after = lines.slice(ret + 1, end).filter((l) => /(^|[^A-Za-z.])use[A-Z][A-Za-z]*\(/.test(l));
    expect(after).toEqual([]);
  });
});
