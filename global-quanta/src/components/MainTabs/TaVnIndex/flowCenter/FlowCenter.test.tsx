import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import FlowCenter, { lastBarOf, type FlowCenterProps } from "./FlowCenter";
import tvSrc from "../TVChartPanel.tsx?raw";
import ccSrc from "../TaCommandCenterTab.tsx?raw";
import tabSrc from "../TaVnIndexTab.tsx?raw";

const bars = Array.from({ length: 80 }, (_, i) => { const c = 100 + Math.sin(i / 5) * 5; return { date: `2026-10-${String(1 + (i % 28)).padStart(2, "0")}`, open: c, high: c * 1.01, low: c * 0.99, close: c, volume: 1e5 }; });
const volume = {
  symbol: "FPT", asOf: "2026-12-18", partialToday: false, coverage: { detail: "summary", lastClosedSession: "2026-12-18", expectedClosedSession: "2026-12-18" },
  today: { date: "2026-12-18", price: 100, changePct: 1, volume: 2e6, value: 2e11, dealVolume: 0, dealValue: 0, avgVolume20: 1e6, rvol20: 2.1, rvolMode: "daily", rvolTimeAdjusted: null },
  trend: { bars30: Array.from({ length: 30 }, (_, i) => ({ date: `d${i}`, volume: 1e6, value: 1e11, close: 100 + i, up: true })), ma20Volume: 1e6, upDownVolumeRatio20: 1.5, obvDirection: "up", obvChangeVsAvgVolume: 1, cmf20: 0.2, divergence: null },
  foreign: { pendingToday: false, lastSettledDate: "2026-12-18", today: null, net5Val: -5e9, net20Val: 0, buySharePct: null, sellSharePct: null, streak: { direction: "sell", sessions: 3 }, room: null, netSeries20: Array.from({ length: 20 }, (_, i) => ({ date: `f${i}`, netVal: -1e9 })) },
  profile: null, intraday: null, insights: [], notes: [],
};
const research = { symbol: "FPT", asOf: "2026-12-18", regime: "DOWNTREND", method: "LEE_READY", profile: null, adaptive: [], todaySignals: [], disclaimer: "",
  features: [{ name: "stealth20", label: "", value: 0 }, { name: "stealth5", label: "", value: 1.46 }, { name: "netIntent", label: "", value: -0.04 }, { name: "zLarge", label: "", value: -0.3 }],
  recentSignals: [{ date: "2026-12-17", signal: "STEALTH_5", label: "Stealth Score 5 phiên", direction: 1, score: 2.06, regime: "DOWNTREND", outcomes: {} }] };

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async (url: string) => {
    if (String(url).includes("/intent")) return new Response("{}", { status: 503 });
    const body = String(url).includes("/scanner/") ? volume : String(url).includes("/research/overview") ? { intel: { current: { date: "2026-12-18", impulse: 40, impulse2: 42, breadth: 21, regime: "DOWNTREND", zLd5: -0.5, zFr5: 0.3, dist25: 5, acc25: 2, effortNoResult: false, risk: 55 } } } : research;
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
});
let root: Root | null = null, host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const byId = (id: string) => host!.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const getId = (id: string) => { const e = byId(id); if (!e) throw new Error(`thiếu ${id}`); return e; };
const click = (id: string) => act(() => { getId(id).click(); });
async function waitFor(fn: () => void, ms = 2000) {
  const t0 = Date.now();
  for (;;) {
    try { fn(); return; } catch (e) { if (Date.now() - t0 > ms) throw e; }
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  }
}

const base: FlowCenterProps = { active: true, ticker: "FPT", isIndex: false, timeframe: "1D", bars, obs: [], fvgs: [], flow: { data: null, isLoading: false, error: null }, tapeLoaded: false, onLoadTape: () => {}, orderFlow: null, foreignNote: null };
const cache = { m: new Map() };
const render = (p: Partial<FlowCenterProps> = {}) => act(() => root!.render(<SWRConfig value={{ provider: () => cache.m, dedupingInterval: 0 }}><FlowCenter {...base} {...p} /></SWRConfig>));
const mount = (p: Partial<FlowCenterProps> = {}) => {
  cache.m = new Map();
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  render(p);
};
const urls = () => fetchMock.mock.calls.map((c) => String(c[0]));

describe("FlowCenter", () => {
  it("tab Dòng tiền đang ẩn (active=false): không gọi API nào", async () => {
    mount({ active: false });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("ẩn -> hiện -> ẩn: chỉ gọi API sau khi hiện; ẩn lại thì không gọi thêm", async () => {
    mount({ active: false });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(fetchMock).toHaveBeenCalledTimes(0);
    render({ active: true });
    await waitFor(() => expect(getId("kpi-rvol-v").textContent).toBe("2,1"));
    const n = fetchMock.mock.calls.length;
    expect(n).toBe(2);
    render({ active: false });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(fetchMock.mock.calls.length).toBe(n);
  });

  it("đang hiện: chỉ KL ngày detail=summary + research; không bao giờ detail=full; không tải dòng lệnh khi chưa bấm", async () => {
    const onLoadTape = vi.fn();
    mount({ onLoadTape });
    await waitFor(() => expect(getId("kpi-rvol").textContent).toContain("2,1"));
    expect(urls().some((u) => u.includes("/scanner/FPT/volume") && u.includes("detail=summary"))).toBe(true);
    expect(urls().some((u) => u.includes("detail=full"))).toBe(false);
    expect(urls().some((u) => u.includes("ta-flow") || u.includes("/intent"))).toBe(false);
    await waitFor(() => expect(getId("kpi-stealth").textContent).toContain("—"));
    expect(getId("kpi-stealth-s").textContent).toBe("0 / thiếu cửa sổ: không phân biệt được");
    expect(getId("kpi-foreign-v").textContent).toBe("-5 tỷ");
    click("flow-tab-tape");
    click("flow-load-tape");
    expect(onLoadTape).toHaveBeenCalledTimes(1);
  });

  it("Tổng hợp: nhóm giá–KL một dòng, ngoại bán ngược chiều -> cảnh báo trái chiều", async () => {
    mount();
    await waitFor(() => expect(byId("flow-row-priceVolume")).not.toBeNull());
    expect(getId("flow-row-priceVolume").textContent).toContain("▲ mua");
    expect(getId("flow-row-foreign").textContent).toContain("▼ bán");
    expect(getId("flow-conflict").textContent).toContain("Khối ngoại");
    expect(getId("flow-row-tape").textContent).toContain("chưa yêu cầu");
    expect(getId("flow-row-large").textContent).toContain("—");
    expect(byId("flow-row-structure")).toBeNull();
    expect(getId("flow-position").textContent).toContain("không phải hướng dòng tiền");
  });

  it("chế độ chỉ số: ẩn Dòng lệnh / Dòng lớn; KPI từ Market Intel, không gọi API theo mã", async () => {
    mount({ ticker: "VNINDEX", isIndex: true });
    expect(byId("flow-tab-tape")).toBeNull();
    expect(byId("flow-tab-large")).toBeNull();
    await waitFor(() => expect(getId("kpi-zld5-v").textContent).toBe("-0,5"));
    expect(getId("kpi-breadth-v").textContent).toBe("21%");
    expect(byId("kpi-rvol")).toBeNull();
    click("flow-tab-market");
    await waitFor(() => expect(getId("flow-market").textContent).toContain("zLd5"));
    expect(urls().every((u) => u.includes("/research/overview"))).toBe(true);
  });

  it("Dòng lệnh đã tải: độ phủ so với KL phiên từ nến; < 50% -> không kết luận chiều", async () => {
    const minutes = [{ date: "2026-12-18T09:20", minute: 560, buy: 10, sell: 0, unknown: 1000, auction: 0, large: 0 }];
    const fl = (mins: typeof minutes) => ({ data: { minutes: mins, largePrintThreshold: null, foreign: [], coverage: { requestedSessions: 20, tickSessions: 1 } }, isLoading: false, error: null });
    mount({ tapeLoaded: true, flow: fl(minutes) });
    click("flow-tab-tape");
    expect(getId("flow-tape-coverage").textContent).toContain("chưa đủ phủ");
    expect(byId("orderflow-panel")).not.toBeNull();
    act(() => root?.unmount()); host?.remove();
    // nến có đúng ngày phiên: KL 1.000 -> ghi được 100%, 90% có chiều -> có delta
    const b2 = [...bars.slice(0, -1), { ...bars[bars.length - 1], date: "2026-12-18", volume: 1000 }];
    mount({ tapeLoaded: true, bars: b2, flow: fl([{ date: "2026-12-18T09:20", minute: 560, buy: 100, sell: 800, unknown: 100, auction: 0, large: 0 }]) });
    click("flow-tab-tape");
    expect(getId("flow-tape-coverage").textContent).toContain("ghi được 100% KL phiên");
    expect(getId("flow-tape-coverage").textContent).toContain("delta tick phiên -700");
  });

  it("Dòng lớn: IFE chỉ tải khi bấm", async () => {
    mount();
    click("flow-tab-large");
    await waitFor(() => expect(byId("flow-large")).not.toBeNull());
    expect(urls().some((u) => u.includes("/intent"))).toBe(false);
    click("flow-load-ife");
    await waitFor(() => expect(urls().some((u) => u.includes("/scanner/FPT/intent"))).toBe(true));
  });

  it("Bằng chứng: đủ các dòng KHÔNG ĐẠT", () => {
    mount({ active: false });
    click("flow-tab-evidence");
    const t = getId("flow-evidence").textContent ?? "";
    for (const k of ["CVD phân kỳ", "PA-VOL-r1", "OBP-r1", "WY-r1", "Stealth 20"]) expect(t).toContain(k);
  });
});

describe("hàng rào cờ FEATURE_TA_FLOW_CENTER trong TVChartPanel", () => {
  it("cờ tắt: dock flow = OrderFlowPanel cũ với đúng props cũ; useTaFlow chỉ thêm nhánh khi cờ bật + đã bấm", () => {
    expect(tvSrc).toContain("flow: taFlowCenter ? (");
    expect(tvSrc).toContain(") : (\n      <OrderFlowPanel enabled={flowEnabled} loading={flow.isLoading} error={flow.error} orderFlow={orderFlow}".replace(/\n/g, tvSrc.includes("\r\n") ? "\r\n" : "\n"));
    expect(tvSrc).toContain("useTaFlow(ticker, flowEnabled || (taFlowCenter && fcTape && fcVisible))");
    expect(tvSrc).toContain("const fcTape = fcTapeFor === ticker;");
    expect(tvSrc).toContain('const fcActive = taFlowCenter && paneVisible && (classic || (dockShown && dockTab === "flow"));');
    expect(tvSrc).toContain("<FlowCenter active={fcActive}");
    expect(tvSrc).toContain("foreignNote={foreignNote} v2={taFlowState} />");
    expect(tvSrc).toContain("const { taFlowCenter, taFlowState } = useMarketFeatures();");
    expect(tvSrc).toContain("paneVisible = true }: Props)");
    expect(ccSrc).toContain("paneVisible={paneVisible}");
    expect(tabSrc).toContain('paneVisible={shownSub === "analysis"}');
  });
});

describe("phiên đang chạy", () => {
  it("bỏ nến ghép dở khỏi thanh khoản thoát; RVOL trong phiên chưa có mẫu cùng giờ -> '—' + lý do", async () => {
    const bars30 = [...volume.trend.bars30.slice(1), { date: "d-live", volume: 1, value: 1, close: 500, up: true }];
    const live = { ...volume, partialToday: true, today: { ...volume.today, rvolMode: "intraday", rvolTimeAdjusted: null, rvol20: 0.1 }, trend: { ...volume.trend, bars30 } };
    fetchMock.mockImplementation(async (url: string) => new Response(JSON.stringify(String(url).includes("/scanner/") ? live : research), { status: 200 }));
    mount();
    await waitFor(() => expect(getId("kpi-value").textContent).toContain("100 tỷ"));
    expect(getId("kpi-value").textContent).not.toContain("P10 0");
    expect(getId("kpi-rvol").textContent).toContain("—");
    expect(getId("kpi-rvol").textContent).toContain("chưa có mẫu cùng giờ");
  });
});

describe("v2 FEATURE_TA_FLOW_STATE", () => {
  const series = Array.from({ length: 20 }, (_, i) => ({
    date: `2026-11-${String(10 + i).padStart(2, "0")}`, ret: -0.01, volume: 1e6, continuousVolume: 1e6, delta: -2e5, largeDelta: -1e5, smallDelta: 3e4,
    zEffort: i === 19 ? -3.2201 : -1.2, zResult: i === 19 ? -1.734 : -1.1, zLarge: i === 19 ? -4 : -1.5, logRvol: 0.44, netIntent: -0.9981,
  }));
  const mbb = { ...research, asOf: "2026-11-29", features: [...research.features.filter((f) => f.name !== "zLarge"), { name: "zLarge", label: "", value: -4 }],
    recentSignals: [{ date: "2026-11-29", signal: "SCR_CV_SELL_WATCH", label: "Hợp lưu bán", direction: -1, score: 56, regime: "DOWNTREND", outcomes: {} }, ...research.recentSignals], flowSeries: series };
  const useMbb = () => fetchMock.mockImplementation(async (url: string) => new Response(JSON.stringify(String(url).includes("/scanner/") ? volume : mbb), { status: 200 }));

  it("bật: thẻ trạng thái (Đè), lý do, độ bền 20 phiên, ai, HMM kèm câu không lợi thế, tín hiệu đang bật, dải 20 cột, dòng Lệnh lớn hôm nay ▼", async () => {
    useMbb();
    mount({ v2: true });
    await waitFor(() => expect(getId("flow-state-label").textContent).toBe("Đè"));
    expect(getId("flow-state-reasons").textContent).toContain("lệnh lớn bán ròng z -4 (mức cực đoan)");
    expect(getId("flow-state-streak").textContent).toContain("20 phiên liên tiếp nghiêng bán");
    expect(getId("flow-state-who").textContent).toContain("lệnh lớn -10%");
    expect(getId("flow-state-who").textContent).toContain("hai nhóm NGƯỢC chiều");
    expect(getId("flow-state-who").textContent).toContain("không có lợi thế");
    expect(getId("flow-state-signals").textContent).toContain("Hợp lưu bán (bán)");
    expect(host!.querySelectorAll('[data-testid="flow-strip-state"]').length).toBe(20);
    expect(getId("flow-row-largeNow").textContent).toContain("▼ bán");
    expect(getId("flow-row-large").textContent).toContain("Stealth 20");
    expect(byId("kpi-price")).not.toBeNull();
  });

  it("tắt (mặc định): không thẻ trạng thái, không dải, không dòng Lệnh lớn hôm nay, không KPI giá — y như #629", async () => {
    useMbb();
    mount();
    await waitFor(() => expect(byId("flow-row-large")).not.toBeNull());
    for (const k of ["flow-state", "flow-state-empty", "flow-strip", "flow-row-largeNow", "kpi-price"]) expect(byId(k)).toBeNull();
  });

  it("bật nhưng Gateway chưa trả flowSeries: báo thiếu, không vỡ", async () => {
    mount({ v2: true });
    await waitFor(() => expect(byId("flow-state-empty")).not.toBeNull());
    expect(byId("flow-strip")).toBeNull();
  });
});

describe("lastBarOf (CLV theo nến NGÀY)", () => {
  it("khung phút: gộp đỉnh / đáy cả phiên, đóng = nến cuối; không có ngày -> null", () => {
    const m = [{ date: "2026-12-18T09:15", open: 10, high: 12, low: 9, close: 11, volume: 1 }, { date: "2026-12-18T14:45", open: 11, high: 11.5, low: 8, close: 8.5, volume: 1 }, { date: "2026-12-17T14:45", open: 1, high: 99, low: 1, close: 50, volume: 1 }];
    expect(lastBarOf(m, "2026-12-18")).toEqual({ high: 12, low: 8, close: 8.5 });
    expect(lastBarOf(m, "2026-12-19")).toBeNull();
    expect(lastBarOf(m, null)).toBeNull();
  });
});
