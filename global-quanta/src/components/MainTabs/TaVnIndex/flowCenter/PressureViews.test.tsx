import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import FlowCenter, { type FlowCenterProps } from "./FlowCenter";
import { PressureLane, SlotStrip } from "./PressureViews";
import { fixtureDetail, fixtureResponse, fixtureSessions } from "./pressureFixture";
import { SVG_BUDGET } from "./pressureModel";

let fetchMock: ReturnType<typeof vi.fn>;
let pressureBody: unknown = fixtureResponse();
beforeEach(() => {
  pressureBody = fixtureResponse();
  fetchMock = vi.fn(async (url: string) => {
    const u = String(url);
    const body = u.includes("/flow-pressure/") ? pressureBody : u.includes("/scanner/") ? { today: { rvolMode: "daily", rvol20: 1 }, trend: { bars30: [] }, foreign: { netSeries20: [], streak: {} }, coverage: {} } : { features: [], recentSignals: [] };
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fetchMock);
});
let root: Root | null = null, host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const q = (id: string) => host!.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
async function waitFor(fn: () => void, ms = 2000) {
  const t0 = Date.now();
  for (;;) {
    try { fn(); return; } catch (e) { if (Date.now() - t0 > ms) throw e; }
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  }
}
const bars = fixtureSessions(60).map((s, i) => ({ date: s.date, open: 100 + i, high: 102 + i, low: 99 + i, close: 101 + i, volume: 1e5 }));
const base: FlowCenterProps = { active: true, ticker: "FPT", isIndex: false, timeframe: "1D", bars, obs: [], fvgs: [], flow: { data: null, isLoading: false, error: null }, tapeLoaded: false, onLoadTape: () => {}, orderFlow: null, foreignNote: null };
let cache = new Map();
const render = (el: React.ReactElement) => act(() => root!.render(<SWRConfig value={{ provider: () => cache, dedupingInterval: 0 }}>{el}</SWRConfig>));
const mount = (el: React.ReactElement) => { cache = new Map(); host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host); render(el); };
const pressureCalls = () => fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.includes("/flow-pressure/"));

describe("mục Áp lực trong Trung tâm Dòng tiền", () => {
  it("cờ tắt: không có mục Áp lực, không gọi API áp lực", async () => {
    mount(<FlowCenter {...base} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(q("flow-tab-pressure")).toBeNull();
    expect(pressureCalls()).toHaveLength(0);
  });

  it("cờ bật: có mục, chỉ gọi API khi mở mục; ngăn ẩn không gọi", async () => {
    mount(<FlowCenter {...base} pressure active={false} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(q("flow-tab-pressure")).not.toBeNull();
    act(() => q("flow-tab-pressure")!.click());
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(pressureCalls()).toHaveLength(0);
    render(<FlowCenter {...base} pressure active />);
    await waitFor(() => expect(q("pressure-section")).not.toBeNull());
    expect(pressureCalls()).toHaveLength(1);
    expect(pressureCalls()[0]).toContain("/api/market/flow-pressure/FPT");
  });

  it("đồng hồ sổ lệnh: có khi có sổ lệnh từ luồng giá, không thêm request nào; không có sổ lệnh thì không vẽ", async () => {
    const quote = { symbol: "FPT", price: 100, ceiling: 107, floor: 93, time: new Date().toISOString(), session: "LO", bid: [{ price: 99.9, volume: 500 }], ask: [{ price: 100, volume: 100 }] };
    mount(<FlowCenter {...base} pressure book={{ quote, receivedAt: Date.now(), session: "LO" }} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    act(() => q("flow-tab-pressure")!.click());
    await waitFor(() => expect(q("book-gauge")).not.toBeNull());
    expect(fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.includes("/book-minutes/"))).toHaveLength(0);
    act(() => root!.unmount()); host!.remove(); host = null; root = null;
    mount(<FlowCenter {...base} pressure />);
    act(() => q("flow-tab-pressure")!.click());
    await waitFor(() => expect(q("pressure-section")).not.toBeNull());
    expect(q("book-gauge")).toBeNull();
  });

  it("dải sai số 80% (FEATURE_FLOW_BAND): râu cho phiên BVC đã hiệu chuẩn và câu tóm tắt; cờ tắt thì không vẽ dù dữ liệu có", async () => {
    const r = fixtureResponse();
    r.sessions = r.sessions.map((x, i) => ({ ...x, method: i % 2 ? "LEE_READY" : "BVC", band: i % 2 ? { status: "MEASURED", band: null, cell: null } : i % 4 === 0 ? { status: "OK", band: [(x.ratio ?? 0) - 0.05, (x.ratio ?? 0) + 0.05], cell: "HOSE:M" } : { status: "UNCALIBRATED", band: null, cell: "HOSE:L", reason: "Mới có 12 phiên có cả hai cách đo, cần ≥ 30." } }));
    r.bandInfo = { version: "fb-1", asOf: "2026-12-18", level: 0.8, samples: 240, cells: { "HOSE:M": { n: 240, tests: 210, coverage: 0.8, status: "OK", reason: null } } };
    pressureBody = r;
    mount(<FlowCenter {...base} pressure band />);
    act(() => q("flow-tab-pressure")!.click());
    await waitFor(() => expect(q("pressure-band-summary")).not.toBeNull());
    const drawn = r.sessions.filter((x) => x.band?.status === "OK" && x.ratio !== null).length;
    expect(host!.querySelectorAll('[data-testid="pressure-band"]').length).toBe(drawn);
    expect(q("pressure-band-summary")!.textContent).toContain("hiệu chuẩn trên 240 phiên");
    act(() => root!.unmount()); host!.remove(); host = null; root = null;
    mount(<FlowCenter {...base} pressure />);
    act(() => q("flow-tab-pressure")!.click());
    await waitFor(() => expect(q("pressure-section")).not.toBeNull());
    expect(host!.querySelectorAll('[data-testid="pressure-band"]').length).toBe(0);
    expect(q("pressure-band-summary")).toBeNull();
  });

  it("chỉ số: không có mục Áp lực", async () => {
    mount(<FlowCenter {...base} pressure ticker="VNINDEX" isIndex />);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(q("flow-tab-pressure")).toBeNull();
  });

  it("bấm một phiên: tải khung của phiên đó với tham số date", async () => {
    mount(<FlowCenter {...base} pressure />);
    act(() => q("flow-tab-pressure")!.click());
    await waitFor(() => expect(q("pressure-section")).not.toBeNull());
    const cols = host!.querySelectorAll('[data-testid="pressure-col"]');
    expect(cols).toHaveLength(60);
    const target = fixtureSessions(60)[10].date;
    act(() => { (cols[10] as unknown as SVGElement).dispatchEvent(new MouseEvent("click", { bubbles: true })); });
    await waitFor(() => expect(pressureCalls().some((u) => u.includes(`date=${target}`))).toBe(true));
  });
});

describe("làn Áp lực và dải khung", () => {
  it("≤ 1.000 phần tử SVG với 60 phiên và nến", () => {
    mount(<PressureLane sessions={fixtureSessions(60)} candles={bars} selected={null} onSelect={() => {}} />);
    const n = q("pressure-lane-svg")!.querySelectorAll("*").length;
    expect(n).toBeGreaterThan(60);
    expect(n).toBeLessThanOrEqual(SVG_BUDGET);
  });

  it("phiên lệch số sàn: không vẽ thanh, dòng đối soát hiện !", () => {
    mount(<PressureLane sessions={fixtureSessions(10, { mismatchAt: 3 })} candles={null} selected={null} onSelect={() => {}} />);
    const svg = q("pressure-lane-svg")!;
    expect([...svg.querySelectorAll("text")].map((t) => t.textContent).filter((t) => t === "!")).toHaveLength(1);
    expect(q("pressure-lane")!.textContent).toContain("8/10 phiên có Lee–Ready");
  });

  it("ATO / ATC không có chiều (·, —); phút khoá trần ghi ? và không có tỷ lệ", () => {
    mount(<SlotStrip detail={fixtureDetail("2026-12-18", { locked: true })} />);
    expect(q("pressure-sym-0")!.textContent).toBe("·");
    expect(q("pressure-sym-16")!.textContent).toBe("·");
    expect(q("pressure-slot-0")!.textContent).toContain("—");
    expect(q("pressure-sym-12")!.textContent).toBe("?");
    expect(q("pressure-slot-12")!.textContent).toContain("?");
    expect(q("pressure-sym-4")!.textContent).toBe("◇");
    expect(q("pressure-flips")!.textContent).toBe("4");
    expect(q("pressure-slot-17")).toBeNull();
  });

  it("phiên đối soát lệch: cảnh báo không kết luận", () => {
    mount(<SlotStrip detail={{ ...fixtureDetail("2026-12-18"), recon: "MISMATCH", reconRatio: 0.021 }} />);
    expect(q("pressure-recon-warn")!.textContent).toContain("lệch số sàn +2 điểm %");
  });

  it("chưa có khung đã lưu: thông báo trống", async () => {
    pressureBody = fixtureResponse(0);
    mount(<FlowCenter {...base} pressure />);
    act(() => q("flow-tab-pressure")!.click());
    await waitFor(() => expect(q("pressure-empty")).not.toBeNull());
  });
});
