// EW-55 đợt A — đơn vị giá (lịch sử dài: nghìn đồng, biểu đồ: đồng), giá thấp không bị làm tròn, ghim cách đếm có tác dụng.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.stubEnv("VITE_MARKET_GATEWAY_ENABLED", "true");
vi.stubEnv("VITE_MARKET_API_BASE_URL", "https://gw.test");
const { default: ElliottProPanelV2 } = await import("../../src/components/MainTabs/TaVnIndex/ElliottProPanelV2");
const { buildElliottMap52, engineCounts52 } = await import("../../src/lib/quant-core/elliott/v52/map");
const { fmtPrice, readPrice } = await import("../../src/lib/quant-core/elliott/price");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });
const day = (i: number) => new Date(Date.UTC(2021, 0, 2 + i)).toISOString().slice(0, 10);
/** Chuỗi giá cổ phiếu cỡ 10 nghìn đồng, tính bằng NGHÌN đồng như Gateway. */
const series = (seed: number, n = 900) => {
  let x = 10.35; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: n }, (_, i) => { x *= 1 + (rnd() - 0.493) * 0.05; return { date: day(i), open: x, high: x * 1.01, low: x * 0.99, close: x, volume: 1000 }; });
};
type Saved = { symbol: string; label: string; kind: string; condition: { price: number; side: "above" | "below" } };

describe("đơn vị giá trong bảng Elliott Pro", () => {
  it("cổ phiếu: chữ, khoảng cách % và cảnh báo đều theo đồng như biểu đồ", async () => {
    const bars = series(11), last = bars[bars.length - 1].close, chart = bars.map((b) => ({ ...b, open: b.open * 1000, high: b.high * 1000, low: b.low * 1000, close: b.close * 1000 }));
    const history = { symbol: "SHB", tf: "D", asOf: bars[bars.length - 1].date, fetchedAt: "", stale: false, sources: [], gaps: [], closeOnlyUntil: null, total: bars.length, cols: ["date", "open", "high", "low", "close", "volume"], rows: bars.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) };
    localStorage.setItem("gq_session_v2", JSON.stringify({ access_token: "t", refresh_token: "r", expires_at: Date.now() + 600_000, user: { id: "u1", email: "a@b.c", admin: false, mustChangePassword: false } }));
    const saved: Saved[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "PUT") { const b = JSON.parse(String(init.body)); saved.splice(0, saved.length, ...(b.alerts ?? [])); }
      return { ok: true, status: 200, json: async () => (String(url).includes("/elliott/history") ? history : { alerts: saved, events: [], unread: 0, disclaimer: "", rows: [], total: 0 }), text: async () => "{}" };
    }));
    const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el);
    await act(async () => { root!.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <ElliottProPanelV2 ticker="SHB" timeframe="D" tree={null} scenarios={[]} dailyBars={chart} layerOn={false} onToggleLayer={() => {}} mode="chart" onMode={() => {}} mine={null} book={null} />
    </SWRConfig>); });
    for (let k = 0; k < 40 && !/%/.test(el.querySelector('[data-testid="ew2-answer-invalidation"] .ew2-a')?.textContent ?? ""); k++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const inv = el.querySelector('[data-testid="ew2-answer-invalidation"] .ew2-a')!.textContent!;
    const pct = Number(/([+−])([\d.,]+)%/.exec(inv)![2].replace(",", "."));
    expect(pct).toBeLessThan(90);                    // mã cũ: −99,9%
    expect(el.textContent).not.toMatch(/99,9%|100,0% … −/);
    const btn = el.querySelector('[data-testid="elliott-v4-alert"]') as HTMLElement;
    await act(async () => { btn.click(); await new Promise((r) => setTimeout(r, 40)); });
    expect(saved).toHaveLength(1);
    // Mức lưu xuống máy chủ phải so được với giá khớp lệnh (đồng).
    expect(saved[0].condition.price).toBeGreaterThan(last * 1000 * 0.1);
    expect(saved[0].condition.price).toBeLessThan(last * 1000 * 10);
  });
  it("giá dưới 1.000 giữ số lẻ; số âm từ phép chiếu không in ra như một mức giá", () => {
    expect([10.35, 7.4193, 1234.6, 45500, -1.2, NaN].map(fmtPrice)).toEqual(["10,35", "7,42", "1.235", "45.500", "dưới 0", "—"]);
  });
  it("ô 'Tới một mức' hiểu cả nghìn đồng lẫn đồng, dấu chấm lẫn dấu phẩy", () => {
    for (const s of ["12.173", "12,173", "12173"]) expect(readPrice(s, 11.8, 1000)).toBeCloseTo(12.173, 6);
    expect(readPrice("10.35", 11.8, 1000)).toBeCloseTo(10.35, 6);
    expect(readPrice("1.250,5", 1240, 1)).toBeCloseTo(1250.5, 6);
    for (const s of ["", "abc", "0", "-5", "1e9"]) expect(readPrice(s, 10, 1000)).toBeNull();
  });
});

describe("bảng khi v5.3 là bản chính thức", () => {
  it("mọi thẻ đọc cùng một cách đếm; không còn tỉ trọng, số đo và tên của bộ cũ", async () => {
    const bars = series(11), chart = bars.map((b) => ({ ...b, open: b.open * 1000, high: b.high * 1000, low: b.low * 1000, close: b.close * 1000 }));
    const history = { symbol: "SHB", tf: "D", asOf: bars[bars.length - 1].date, fetchedAt: "", stale: false, sources: [], gaps: [], closeOnlyUntil: null, total: bars.length, cols: ["date", "open", "high", "low", "close", "volume"], rows: bars.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) };
    vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (String(url).includes("/elliott/history") ? history : { rows: [], total: 0 }), text: async () => "{}" })));
    localStorage.removeItem("gq_session_v2"); localStorage.removeItem("gq-ta-elliott-view");
    const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el);
    await act(async () => { root!.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <ElliottProPanelV2 official ticker="SHB" timeframe="D" tree={null} scenarios={[]} dailyBars={chart} layerOn={false} onToggleLayer={() => {}} mode="chart" onMode={() => {}} mine={null} book={null} />
    </SWRConfig>); });
    const q = (id: string) => el.querySelector(`[data-testid="${id}"]`);
    for (let k = 0; k < 60 && !/%/.test(q("ew2-answer-invalidation")?.textContent ?? ""); k++) await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const want = buildElliottMap52(bars.map((b) => ({ ...b, time: b.date })), { symbol: "SHB", capY: true, official: true }), main = want.counts.find((x) => x.id === want.activeId)!;
    expect(q("ew2-answer-invalidation")!.textContent).toContain(fmtPrice(main.hardInvalidation!.price * 1000));
    expect(el.textContent).toContain("Bản chính thức (v5.3)");
    expect(el.textContent).toContain("Hạng 1");
    expect(q("ew55-evidence")!.textContent).toContain("45 biểu đồ");
    expect(q("elliott-compare")).toBeNull();
    expect(el.textContent).not.toMatch(/ew-v4\.2|EW-r1|tỉ trọng điểm|cây v4/);
  }, 20_000);
});

describe("ghim cách đếm của bộ v5.3", () => {
  const candles = (seed: number) => series(seed, 1100).map((b) => ({ ...b, time: b.date }));
  it("ghim cách hạng 2: thành cách đếm chính, và còn đó khi rời ba cách đứng đầu", () => {
    let kept = 0, dropped = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const c = candles(seed * 7919), first = engineCounts52(c.slice(0, 1000), "T", true);
      if (first.length < 2) continue;
      const pin = first[1].id;
      expect(buildElliottMap52(c.slice(0, 1000), { symbol: "T", capY: true, pins: [pin] }).activeId).toBe(pin);
      const top = engineCounts52(c, "T", true).map((x) => x.id), map = buildElliottMap52(c, { symbol: "T", capY: true, pins: [pin] });
      if (top.includes(pin)) continue;
      dropped++;
      const x = map.counts.find((y) => y.id === pin);
      if (!x) continue;
      kept++;
      expect(x.pinned).toBe(true); expect(x.rank).toBeNull(); expect(map.activeId).toBe(pin);
    }
    expect(dropped).toBeGreaterThan(0); expect(kept).toBeGreaterThan(0);
  }, 30_000);
  it("ghim của bộ cũ vẫn trong thư viện nhưng không chiếm vai cách đếm chính", () => {
    const c = candles(7919), own = engineCounts52(c, "T", true);
    expect(own.length).toBeGreaterThan(0);
    const old = { ...own[0], id: "T|eng|cu", pinned: true, rank: null };
    const map = buildElliottMap52(c, { symbol: "T", capY: true, prev: [old], pins: [old.id] });
    expect(map.counts.some((x) => x.id === old.id)).toBe(true);
    expect(map.activeId).toBe(own[0].id);
  });
});
