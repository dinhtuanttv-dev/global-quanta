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
const keys: { s3: (string | null)[]; vol: (string | null)[]; res: (string | null)[]; refresh: (number | undefined)[] } = { s3: [], vol: [], res: [], refresh: [] };
let gwData: { s3?: unknown; vol?: unknown; res?: unknown } = {};
vi.mock("../../../../hooks/useStructure3", () => ({ useStructure3: (s: string | null, r?: number) => { keys.s3.push(s); keys.refresh.push(r); return { data: s ? gwData.s3 : undefined, error: undefined, isLoading: !!s }; } }));
vi.mock("../../../../hooks/useVolumeAnalysis", () => ({ useVolumeAnalysis: (s: string | null, on: boolean, _d?: string, r?: number) => { keys.vol.push(on ? s : null); keys.refresh.push(r); return { data: s && on ? gwData.vol : undefined }; } }));
// /research/:sym: Bản tin KHÔNG được gọi (mỗi lần làm Gateway đứng ~3 giây). Mock để bắt nếu có ai gọi lại.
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
    expect(text).not.toMatch(/độ phủ/); // T-236 (L21): đủ 3/3 nhóm thì không ghi độ phủ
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
    expect(nonNull(keys.res)).toEqual([]); // không gọi /research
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

describe("T-236 PR A: AI theo mã, lọc mục tiêu, nến tạm chốt, làm mới theo giờ", () => {
  const ai = (sym: string, sentences: string[]) => ({ symbol: sym, ids: ["m1"], sentences, dropped: { banned: 0, numbers: 0 }, model: "x", dataAsOf: null, at: "", label: "AI · đã kiểm số" });
  const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
  const withAi = (ticker: string, o: Partial<InspectorBriefProps> = {}) => props({ ticker, snV3: true, notes: { ...notes([model({})]), symbol: ticker }, ...o });

  it("L16: đổi mã (cùng id mô hình) thì không còn câu AI của mã cũ", async () => {
    impl = async (sym) => ai(String(sym), [`Câu AI của ${sym}`]);
    const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host); roots.push({ root, host });
    act(() => root.render(<InspectorBrief {...withAi("HPG")} />));
    click(q(host, "tb-ai")); await flush();
    expect(q(host, "tb-ai-result")!.textContent).toContain("Câu AI của HPG");
    act(() => root.render(<InspectorBrief {...withAi("SSI")} />));
    expect(q(host, "tb-ai-result")).toBeNull();
  });

  it("L16/S3: kết quả về muộn sau khi đổi mã bị bỏ, nút của mã mới không bị khoá", async () => {
    let resolve!: (v: unknown) => void;
    impl = () => new Promise((r) => { resolve = r; });
    const host = document.createElement("div"); document.body.appendChild(host); const root = createRoot(host); roots.push({ root, host });
    act(() => root.render(<InspectorBrief {...withAi("HPG")} />));
    click(q(host, "tb-ai"));
    expect((q(host, "tb-ai") as HTMLButtonElement).disabled).toBe(true);
    act(() => root.render(<InspectorBrief {...withAi("SSI")} />));
    expect((q(host, "tb-ai") as HTMLButtonElement).disabled).toBe(false);
    await act(async () => { resolve(ai("HPG", ["Câu AI của HPG"])); await Promise.resolve(); await Promise.resolve(); });
    expect(q(host, "tb-ai-result")).toBeNull();
  });

  it("L6: bỏ câu AI nói giá mục tiêu (chữ hoặc số trùng mức target) và câu có cụm cấm của Bản tin", async () => {
    impl = async (sym) => ai(String(sym), ["Giá đang nằm trong tam giác đối xứng.", "Giá có thể lên 61.343.", "Mục tiêu đo được là vùng trên.", "Mô hình có độ tin cậy cao với 10/12 tiêu chí."]);
    const m = model({ levels: [{ label: "p", kind: "pivot", price: 44320 }, { label: "t", kind: "target", price: 61342.87 }], plan: { entry: null, stop: null, target: 84902, rr: null } });
    const h = render(<InspectorBrief {...withAi("SAB", { notes: { ...notes([m]), symbol: "SAB" } })} />);
    click(q(h, "tb-ai")); await flush();
    const box = q(h, "tb-ai-result")!.textContent ?? "";
    expect(box).toContain("Giá đang nằm trong tam giác đối xứng.");
    for (const bad of ["61.343", "Mục tiêu", "tin cậy"]) expect(box).not.toContain(bad);
    expect(box).toContain("bỏ 3 câu");
  });

  it("nến tạm chốt sau giờ đóng: có cảnh báo, không còn cảnh báo 'Đang trong phiên'", () => {
    const h = render(<InspectorBrief {...props({ dailyProvisional: true })} />);
    const w = q(h, "tb-warn")!.textContent ?? "";
    expect(w).toContain("tạm chốt theo luồng giá");
    expect(w).not.toContain("Đang trong phiên");
  });

  it("S1: nến cuối đổi KL (cùng ngày, cùng giá đóng) thì tầng 1 tính lại", () => {
    const src = fs.readFileSync(path.join(__dirname, "InspectorBrief.tsx"), "utf8");
    const key = src.match(/const key = `([^`]+)`/)![1];
    for (const f of ["last?.volume", "last?.high", "last?.low"]) expect(key).toContain(f);
  });

  it("S2: Bản tin chỉ làm mới Gateway trong giờ giao dịch", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-26T15:00:00Z")); // thứ Bảy 22:00 giờ VN
      keys.refresh = [];
      render(<InspectorBrief {...props({ autoload: true })} />);
      expect(keys.refresh.length).toBeGreaterThan(0);
      expect(keys.refresh.every((r) => r === 0)).toBe(true);
      vi.setSystemTime(new Date("2026-12-28T03:00:00Z")); // thứ Hai 10:00
      keys.refresh = [];
      render(<InspectorBrief {...props({ autoload: true })} />);
      expect(keys.refresh.every((r) => r === 60_000)).toBe(true);
    } finally { vi.useRealTimers(); }
  });

  it("L1: TVChartPanel tính dailyForming bằng dailyBarState (không còn so ngày nến trực tiếp)", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "TVChartPanel.tsx"), "utf8");
    expect(src).toMatch(/const dailyBar = dailyBarState\(/);
    expect(src).toMatch(/const dailyForming = dailyBar\.forming;/);
  });
});

describe("T-236 PR D: CSS Bản tin chỉ dùng token, không thẻ trong thẻ, đầu bảng dính được", () => {
  const css = fs.readFileSync(path.join(__dirname, "workspace.css"), "utf8").replace(/\r\n/g, "\n");
  const block = css.slice(css.indexOf("/* T-235 Bản tin tổng hợp"), css.indexOf("/* hết khối T-235 */"));
  const rule = (sel: string) => block.match(new RegExp(`(^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")} \\{([^}]*)\\}`))?.[2] ?? "";
  it("khối T-235 có thật và không có mã màu #hex (U1: nền navy viết cứng)", () => {
    expect(block.length).toBeGreaterThan(500);
    expect(block.match(/#[0-9a-f]{3,8}\b/gi) ?? []).toEqual([]);
  });
  it("U1/U4: .tb-root không còn nền, viền, overflow riêng (overflow:hidden làm sticky vô hiệu)", () => {
    const r = rule(".tb-root");
    expect(r).not.toBe("");
    for (const bad of ["overflow", "background", "border"]) expect(r).not.toContain(bad);
    const st = rule(".tb-sticky");
    expect(st).toContain("position: sticky");
    expect(st).toContain("top: -10px");
    expect(st).toContain("background: var(--bg-surface-3)");
  });
  it("U2/U3: tăng / giảm theo --q-up / --q-down; cảnh báo không tím, chỉ ⚠ màu --q-warn", () => {
    expect(block).toContain(".tb-up { color: var(--q-up); }");
    expect(block).toContain(".tb-down { color: var(--q-down); }");
    expect(rule(".tb-warn-ico")).toContain("var(--q-warn)");
    expect(rule(".tb-warn")).not.toMatch(/background/);
  });
  it("U2: hàng trạng thái chỉ tô mũi tên, chữ trung tính", () => {
    const h = render(<InspectorBrief {...props()} />);
    const val = q(h, "tb-sec-structure")!.querySelector(".tb-val")!;
    expect(val.className).toBe("tb-val");
    expect(val.querySelector("span")!.className).toMatch(/^tb-(up|down|neutral|none)$/);
    expect(val.querySelector("span")!.textContent).toMatch(/^[▲▼●—]$/);
  });
  it("U9: một kiểu chevron cho mọi summary; N5: focus theo --q-text; U5: nút viên thuốc", () => {
    expect(block).toContain('.tb-fold > summary::after, .tb-warn > summary::after { content: "›";');
    expect(block).toContain("outline: 2px solid var(--q-text)");
    expect(rule(".tb-btn")).toContain("border-radius: 999px");
  });
});

describe("T-235 TVChartPanel: cờ tắt giữ InspectorOverview", () => {
  const src = fs.readFileSync(path.resolve(__dirname, "../TVChartPanel.tsx"), "utf8");
  it("cả hai chỗ render chọn theo cờ và vẫn giữ InspectorOverview", () => {
    expect(src.match(/taBrief === true \? <InspectorBrief/g)).toHaveLength(2);
    expect(src.match(/: <InspectorOverview /g)).toHaveLength(2);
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
