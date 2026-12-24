// T-095 — bảng Elliott Pro hai chế độ: mặc định v4, chuyển v3 beta giữ MỌI nội dung cũ, lớp chart không chồng, nhãn trung thực, lint tĩnh.
import { readFileSync } from "node:fs";
import path from "node:path";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";

vi.stubEnv("VITE_MARKET_GATEWAY_ENABLED", "true");
vi.stubEnv("VITE_MARKET_API_BASE_URL", "https://gw.test");
const { default: ElliottProPanelV2, ELLIOTT_VIEW_KEY } = await import("../../src/components/MainTabs/TaVnIndex/ElliottProPanelV2");
const { buildWaveTree } = await import("../../src/lib/quant-core/elliott/v3/waveTree");
const { evaluateLifecycle, scenariosFromTree } = await import("../../src/lib/quant-core/elliott/v3/scenarios");
import type { OhlcvBar } from "../../src/lib/ta-command-center/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot> | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.unstubAllGlobals(); });
beforeEach(() => { localStorage.clear(); });
const mount = async (ui: React.ReactElement) => {
  const el = document.createElement("div"); document.body.appendChild(el); root = createRoot(el);
  await act(async () => { root!.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>); });
  await act(async () => { await new Promise((r) => setTimeout(r, 60)); });
  return el;
};
const click = async (el: Element | null) => { await act(async () => { (el as HTMLElement).click(); }); await act(async () => { await new Promise((r) => setTimeout(r, 30)); }); };
const day = (i: number) => new Date(Date.UTC(2023, 0, 2 + i)).toISOString().slice(0, 10);
function fixture() {
  let x = 100, seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const bars: OhlcvBar[] = Array.from({ length: 700 }, (_, i) => { x *= 1 + (rnd() - 0.48) * 0.05; return { date: day(i), open: x, high: x * 1.01, low: x * 0.99, close: x, volume: 1 }; });
  const c = bars.map((b) => ({ time: b.date, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume }));
  const tree = buildWaveTree(c);
  const scenarios = scenariosFromTree(buildWaveTree(c, { confirmedOnly: true }), c, "SIM").map((sc) => ({ sc, lc: evaluateLifecycle(sc, c) }));
  const history = { symbol: "SIM", tf: "D", asOf: bars[bars.length - 1].date, fetchedAt: "", stale: false, sources: [{ source: "VNDIRECT", from: bars[0].date, to: bars[bars.length - 1].date }], gaps: [], closeOnlyUntil: null, total: bars.length, cols: ["date", "open", "high", "low", "close", "volume"], rows: bars.map((b) => [b.date, b.open, b.high, b.low, b.close, b.volume]) };
  return { bars, tree, scenarios, history };
}
function stubFetch(history: unknown) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (String(url).includes("/elliott/history") ? history : { alerts: [], events: [], unread: 0, disclaimer: "", rows: [], total: 0, byState: {}, verdict: "chưa đủ mẫu", firstLogged: null, score: { n: 0, hits: 0, hitRate: null, expectedRate: null, z: null }, prereg: {} }) })));
}
const base = (f: ReturnType<typeof fixture>, over: Record<string, unknown> = {}) => ({
  ticker: "SIM", timeframe: "D", tree: f.tree, scenarios: f.scenarios, dailyBars: f.bars, layerOn: false, onToggleLayer: vi.fn(), mode: "chart" as const, onMode: vi.fn(),
  mine: <p data-testid="mine-slot">mine</p>, book: <p data-testid="book-slot">book</p>, v4LayerOn: false, onToggleV4Layer: vi.fn(), ...over,
});
const q = (el: Element, id: string) => el.querySelector(`[data-testid="${id}"]`);

describe("Elliott Pro hai chế độ", () => {
  it("mặc định v4: đủ khối A–G, 6 câu × 3 chip, thang vị trí / ô cách đếm / hướng dẫn / mục tiêu; nhãn trung thực EW-r1 KHÔNG ĐẠT", async () => {
    const f = fixture(); stubFetch(f.history);
    const el = await mount(<ElliottProPanelV2 {...base(f)} />);
    expect(q(el, "elliott-pro-panel-v2")!.getAttribute("data-elliott-view")).toBe("v4");
    for (const k of "abcdefg") expect(q(el, `qa-block-ew2-${k}`)).not.toBeNull();
    const ans = q(el, "ew2-answers")!;
    expect(ans.querySelectorAll("article").length).toBe(6);
    expect(ans.querySelectorAll(".qa-pill").length).toBe(18);
    expect(q(el, "elliott-v4-ladder")).not.toBeNull();
    expect(q(el, "elliott-v4-card-primary")!.textContent).toMatch(/Chính/);
    expect(q(el, "elliott-v4-rules")).not.toBeNull();                       // khối D: luật cứng + danh sách hướng dẫn (fixture chưa có cấu trúc xong -> câu "chưa có")
    expect(q(el, "ew2-answer-evidence")).not.toBeNull();
    expect(q(el, "ew2-v4-targets")).not.toBeNull();
    expect(q(el, "elliott-v4-live")).not.toBeNull();
    expect(q(el, "elliott-v3-frames")).toBeNull();                         // v4 không lẫn khung v3
    expect(q(el, "book-slot")).not.toBeNull();                              // T-096: nút vẽ engine sách có ở cả v4
    expect(el.textContent).toMatch(/EW-r1[^.]*KHÔNG ĐẠT/);
    expect(el.textContent).not.toMatch(/\b(MUA|BÁN)\b|TÍN HIỆU/);
  });

  it("chuyển v3 beta: giữ MỌI nội dung cũ (khung v3, kịch bản + sổ + theo dõi, quy tắc, sổ theo mã + backtest EP5, Của tôi, Theo sách); lưu lựa chọn", async () => {
    const f = fixture(); stubFetch(f.history);
    const el = await mount(<ElliottProPanelV2 {...base(f)} />);
    await click(q(el, "ew2-view-v3"));
    expect(q(el, "elliott-pro-panel-v2")!.getAttribute("data-elliott-view")).toBe("v3");
    expect(localStorage.getItem(ELLIOTT_VIEW_KEY)).toBe("v3");
    expect(q(el, "elliott-v3-frames")).not.toBeNull();
    expect(q(el, "elliott-pro-scenarios")).not.toBeNull();
    expect(q(el, "elliott-pro-rules")).not.toBeNull();
    expect(q(el, "elliott-backtest")!.textContent).toMatch(/ĐẠT/);
    expect(q(el, "mine-slot")).not.toBeNull();
    expect(q(el, "book-slot")).not.toBeNull();
    expect(el.querySelectorAll("[data-testid^=elliott-pro-panel-mode-]").length).toBe(3);     // Gọn / Phác đồ / Chuyên sâu chỉ ở v3 beta
    expect(el.textContent).toMatch(/lợi thế nhỏ/i);
    expect(q(el, "elliott-v4-ladder")).toBeNull();
    expect(q(el, "ew2-answers")!.querySelectorAll("article").length).toBe(6);
  });

  it("nhớ lựa chọn khi gắn lại; nút 'Trên biểu đồ' điều khiển đúng lớp của chế độ đang xem", async () => {
    const f = fixture(); stubFetch(f.history);
    localStorage.setItem(ELLIOTT_VIEW_KEY, "v3");
    const p = base(f);
    const el = await mount(<ElliottProPanelV2 {...p} />);
    expect(q(el, "elliott-pro-panel-v2")!.getAttribute("data-elliott-view")).toBe("v3");
    await click(q(el, "ew2-layer"));
    expect(p.onToggleLayer).toHaveBeenCalledTimes(1);
    expect(p.onToggleV4Layer).not.toHaveBeenCalled();
    await click(q(el, "ew2-view-v4"));
    await click(q(el, "ew2-layer"));
    expect(p.onToggleV4Layer).toHaveBeenCalled();
  });

  it("đổi chế độ khi một lớp đang bật: tắt lớp cũ và bật lớp mới (không vẽ chồng hai bản đếm); không có lớp nào bật thì không tự bật", async () => {
    const f = fixture(); stubFetch(f.history);
    const on = base(f, { layerOn: true, v4LayerOn: false });
    const el = await mount(<ElliottProPanelV2 {...on} />);        // mặc định v4, lớp v3 đang bật
    await click(q(el, "ew2-view-v3"));                            // v4 -> v3: lớp v4 tắt nên không đổi gì
    expect(on.onToggleLayer).not.toHaveBeenCalled();
    await click(q(el, "ew2-view-v4"));                            // v3 -> v4 khi lớp v3 bật: tắt v3, bật v4
    expect(on.onToggleLayer).toHaveBeenCalledTimes(1);
    expect(on.onToggleV4Layer).toHaveBeenCalledTimes(1);
    act(() => root?.unmount()); root = null; document.body.innerHTML = ""; localStorage.clear();
    const off = base(f);
    const el2 = await mount(<ElliottProPanelV2 {...off} />);
    await click(q(el2, "ew2-view-v3")); await click(q(el2, "ew2-view-v4"));
    expect(off.onToggleLayer).not.toHaveBeenCalled();
    expect(off.onToggleV4Layer).not.toHaveBeenCalled();
  });

  it("khung trong ngày: v4 nói rõ chỉ có Tuần/Ngày; v3 beta vẫn có khung trong ngày", async () => {
    const f = fixture(); stubFetch(f.history);
    const el = await mount(<ElliottProPanelV2 {...base(f, { timeframe: "1H" })} />);
    expect(el.textContent).toMatch(/chỉ có khung Tuần và Ngày/);
    expect(q(el, "elliott-v4-ladder")).toBeNull();
    await click(q(el, "ew2-view-v3"));
    expect(q(el, "elliott-v3-frames")!.textContent).toMatch(/1H/);
  });

  it("tabRequest 'mine' mở khối F đang thu gọn", async () => {
    const f = fixture(); stubFetch(f.history);
    localStorage.setItem("gq.elliott.v2.collapsed.1", JSON.stringify(["ew2-f"]));
    const el = await mount(<ElliottProPanelV2 {...base(f)} tabRequest={null} />);
    expect(q(el, "qa-block-ew2-f")!.querySelector(".qa-block-body")!.hasAttribute("hidden")).toBe(true);
    act(() => root!.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><ElliottProPanelV2 {...base(f)} tabRequest={{ tab: "mine", n: 1 }} /></SWRConfig>));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(q(el, "qa-block-ew2-f")!.querySelector(".qa-block-body")!.hasAttribute("hidden")).toBe(false);
  });
});

describe("lint tĩnh tệp mới (0 vi phạm ui-lint)", () => {
  const files = ["src/components/MainTabs/TaVnIndex/ElliottProPanelV2.tsx", "src/components/MainTabs/TaVnIndex/elliottV2.css", "src/lib/elliott-ui/answers.ts"];
  const banned = [/text-q-accent/, /text-sky-\d/, /text-cyan-\d/, /uppercase/, /tracking-wide/, /linear-gradient|radial-gradient|bg-gradient-to/, /bg-slate-(800|900|950)/, /#E8B84B|#F5CE72|#0B0F19|#0E131F|#161D2E/i, /text-\[(\d|10)(\.\d+)?px\]/, /font-size:\s*([0-9]|10)px/, /fontSize=\{([0-9]|10)\}/];
  it.each(files)("%s", (f) => {
    const src = readFileSync(path.resolve(process.cwd(), f), "utf8");
    for (const re of banned) expect(src, `${f} vi phạm ${re}`).not.toMatch(re);
  });
});

describe("Elliott Pro v5 · thẻ Bản đồ (cờ elliottMap, T-225)", () => {
  it("cờ tắt (mặc định): không có khối Bản đồ, nav y như main", async () => {
    const f = fixture(); stubFetch(f.history);
    const el = await mount(<ElliottProPanelV2 {...base(f)} />);
    expect(q(el, "qa-block-ew2-m")).toBeNull();
    expect(q(el, "ew5-map")).toBeNull();
  });
  it("cờ bật: dựng bản đồ từ lịch sử dài — thư viện, cây, vô hiệu cứng, nhãn MÔ TẢ; chuyển thẻ Chiếu sóng / Tới một mức", async () => {
    const f = fixture(); stubFetch(f.history);
    const el = await mount(<ElliottProPanelV2 {...base(f, { mapOn: true })} />);
    expect(q(el, "qa-block-ew2-m")).not.toBeNull();
    const map = q(el, "ew5-map")!;
    expect(map.textContent).toMatch(/MÔ TẢ · chưa kiểm định/);
    expect(el.querySelectorAll('[data-testid="ew5-count"]').length).toBeGreaterThan(0);
    expect(q(el, "ew5-tree")).not.toBeNull();
    expect(q(el, "ew5-hard-inv")!.textContent).toMatch(/Vô hiệu cứng/);
    await click(q(el, "ew5-tab-proj"));
    expect(q(el, "ew5-project")).not.toBeNull();
    await click(q(el, "ew5-tab-rev"));
    expect(q(el, "ew5-reverse")).not.toBeNull();
  });
  it("T-227 · sơ đồ mẫu của sách cạnh sơ đồ thật + bộ đủ 13 mẫu, mẫu đang xét được đánh dấu", async () => {
    const f = fixture(); stubFetch(f.history);
    const el = await mount(<ElliottProPanelV2 {...base(f, { mapOn: true })} />);
    const bb = q(el, "ew5-bookblock")!;
    expect(bb.textContent).toMatch(/Mẫu của sách:/);
    expect(bb.querySelector('[data-testid="ew5-book"]')).not.toBeNull();
    expect(q(el, "ew5-book-gallery")!.querySelectorAll('[data-testid="ew5-book-mini"]').length).toBe(13);
    expect(q(el, "ew5-book-gallery")!.querySelectorAll('figure[aria-current="true"]').length).toBe(1);
  });
  it("T-227 · thẻ Hiển thị: 4 lớp mặc định TẮT, không đẩy gì lên chart; bật một lớp mới đẩy (đúng đơn vị giá); tắt lại -> gỡ", async () => {
    const f = fixture(); stubFetch(f.history);
    const onMapOverlay = vi.fn();
    const el = await mount(<ElliottProPanelV2 {...base(f, { mapOn: true, onMapOverlay })} />);
    expect(onMapOverlay.mock.calls.every(([o]) => o === null)).toBe(true);
    await click(q(el, "ew5-tab-show"));
    const btns = ["labels", "proj", "inv", "band"].map((k) => q(el, `ew5-layer-${k}`)!);
    expect(btns.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "false", "false"]);
    await click(q(el, "ew5-layer-inv"));
    const last = onMapOverlay.mock.calls[onMapOverlay.mock.calls.length - 1][0];
    expect(last).not.toBeNull();
    expect(last.show).toEqual({ labels: false, proj: false, inv: true, band: false });
    expect(last.px).toBe(1);                         // lịch sử dài và biểu đồ cùng đơn vị trong fixture
    expect(last.count.id).toBeTruthy();
    await click(q(el, "ew5-layer-inv"));
    expect(onMapOverlay.mock.calls[onMapOverlay.mock.calls.length - 1][0]).toBeNull();
  });
  it("chế độ v3 beta: không hiện Bản đồ dù cờ bật", async () => {
    localStorage.setItem(ELLIOTT_VIEW_KEY, "v3");
    const f = fixture(); stubFetch(f.history);
    const el = await mount(<ElliottProPanelV2 {...base(f, { mapOn: true })} />);
    expect(q(el, "qa-block-ew2-m")).toBeNull();
  });
});
