// T-292: bảng chữ của chỉ báo + công tắc trong menu Lớp. Mạng được giả.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { layerGroupsFor } from "../workspace/LayerMenu";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const asked = vi.hoisted(() => ({ corp: [] as (string | null)[], kq: [] as boolean[], corpState: null as unknown, gw: false, urls: [] as string[] }));
vi.mock("../../../../hooks/useCorpEvents", () => ({ useCorpEventsTickerState: (t: string | null) => { asked.corp.push(t); return asked.corpState; } }));
vi.mock("../../../../hooks/useKqkd", () => ({ useKqkdCalendar: (on: boolean) => { asked.kq.push(on); return { data: null, error: null }; } }));
vi.mock("../../../../config/marketGateway", () => ({ getMarketGateway: () => ({ enabled: asked.gw, baseUrl: "http://gw" }) }));
vi.mock("../../../../services/marketDataClient", () => ({ fetchMarketJson: async (u: string) => { asked.urls.push(u); return u.includes("dilution") ? { ticker: "IDC", issues: [{ ex: "2026-12-04", cat: "BONUS", ratio: 12, disclosed: null, due: null, price: null, listing: "2027-01-25", basis: "ESTIMATED_OWN", listed: false, late: false, skipLoss: null }] } : u.includes("/to/ticker/") ? { ticker: "IDC", events: [{ ex: "2027-01-05", disclosed: "2026-12-23", qualifies: true, entryDate: "2026-12-24" }] } : u.includes("price-zone")
  ? { ticker: "IDC", date: "2026-12-25", scope: "ELITE", state: "BUY_ZONE", pivot: 34500, stopRef: 32000, zoneLow: 33465, zoneHigh: 36225, missingVi: [], reasonVi: null }
  : { ticker: "IDC", dataAsOf: "2026-12-25", sector: { code: "8600", name: "Bất động sản" }, state: "avoid", since: "2026-05-28", sessions: 9, zones: [], top: null, hidden: null }; } }));
vi.mock("../../../../lib/cotuc/vn-trading-calendar", async (orig) => ({ ...(await orig<object>()), fetchGatewayHolidays: async () => null }));
const hist = vi.hoisted(() => ({ asked: [] as (string | null)[], data: null as unknown, error: undefined as Error | undefined }));
vi.mock("../../../../hooks/useElliottHistory", () => ({ useElliottHistory: (t: string | null) => { hist.asked.push(t); return { data: t ? hist.data : null, error: hist.error }; } }));
const tl = vi.hoisted(() => ({ asked: [] as boolean[], rows: [] as object[], error: null as string | null }));
vi.mock("../../../../hooks/useGatewayBuyTimeline", () => ({ useGatewayBuyTimeline: (on: boolean) => { tl.asked.push(on); return { data: on && !tl.error ? { rows: tl.rows } : null, error: tl.error }; } }));
import TimeEventsPanel from "./TimeEventsPanel";

const cash = { id: "d", t: "IDC", type: "DIVIDEND", cat: "CASH", title: "", label: "", disclosed: "2026-12-23", date: "2027-01-05", ex: "2027-01-05", pay: "2027-01-29", cash: 2000 };
const bars = ["2026-12-22", "2026-12-23", "2026-12-28"].map((date) => ({ date, open: 34000, high: 34500, low: 33000, close: 34000, volume: 1 }));
let anyPane = false; let root: Root, host: HTMLDivElement, session: ((d: string | null, picked: boolean, ahead?: number, inLanes?: boolean) => void) | null; const lanes = vi.fn(), near = vi.fn();
const tv = { setTimeLanes: lanes, showNear: near, onSession: (f: typeof session, any: boolean) => { session = f; anyPane = any; return () => { session = null; }; } };
const show = (o: object = {}) => act(() => root.render(<TimeEventsPanel ticker="IDC" exchange="HOSE" isIndex={false} daily={bars as never} chartBars={bars as never} timeframe="D" now={Date.parse("2026-12-28T10:00:00+07:00")} tv={tv as never} compact={false} onRoom={() => {}} onClose={() => {}} {...o} />));
const text = () => host.textContent ?? "";
beforeEach(() => { localStorage.clear(); asked.corp = []; asked.kq = []; asked.gw = false; asked.urls = []; asked.corpState = { data: { ticker: "IDC", events: [cash] }, error: null, retry: vi.fn() }; lanes.mockClear(); near.mockClear(); host = document.body.appendChild(document.createElement("div")); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

it("nói hạn vào, và đổi theo phiên đang rê; bấm thì giữ, bấm lại thì bỏ", () => {
  show(); expect(text()).toContain("Kịp bán trước mốc"); expect(text()).toContain("không phải tín hiệu");
  act(() => session!("2026-12-31", false)); expect(text()).toContain("Không kịp bán trước mốc");
  act(() => session!("2026-12-31", true)); act(() => session!(null, false)); expect(text()).toContain("Không kịp bán trước mốc");
  act(() => session!("2026-12-31", true)); expect(text()).not.toContain("Không kịp bán");
});
it("đang giữ: chọn ngày mua, đặt mức sai thì cảnh báo; lưu lại trên trình duyệt", () => {
  show(); act(() => (host.querySelector("[data-te-mode=hold]") as HTMLElement).click()); expect(text()).toContain("Nhập ngày mua");
  const s = host.querySelector("select")!; act(() => { s.value = "2026-12-22"; s.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(text()).toContain("Chưa đặt mức sai");
  const i = host.querySelector("input")!; act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, "35"); i.dispatchEvent(new Event("input", { bubbles: true })); });
  expect(text()).toContain("Cảnh báo bán"); expect(JSON.parse(localStorage.getItem("gq.ta.timeEvents.v1")!).lots.IDC).toMatchObject({ buy: "2026-12-22", stop: 35000 });
});
it("dữ liệu của mã trước không được dùng cho mã mới", () => { show({ ticker: "VNM" }); expect(text()).toContain("Thiếu dữ liệu"); expect(text()).not.toContain("05/01"); });
it("chỉ số: không hỏi mạng, không vẽ làn", () => { show({ ticker: "VNINDEX", isIndex: true }); expect(asked.corp.every((x) => x === null)).toBe(true); expect(asked.kq.every((x) => !x)).toBe(true); expect(lanes.mock.lastCall![0]).toBeNull(); });
it("gỡ bảng thì xoá làn", () => { show(); expect(lanes.mock.lastCall![0]).not.toBeNull(); act(() => root.render(null)); expect(lanes.mock.lastCall![0]).toBeNull(); });
it("khung giờ: không vẽ làn, nói rõ lý do", () => { show({ timeframe: "4H" }); expect(lanes.mock.lastCall![0]).toBeNull(); expect(text()).toContain("chỉ vẽ ở khung Ngày và Tuần"); });
it("lớp mặc định tắt; tắt cờ thì menu Lớp không có dòng này", () => {
  const has = (on?: boolean) => layerGroupsFor(false, false, false, on).some((g) => (g.keys as readonly string[]).includes("timeEvents"));
  expect([DEFAULT_LAYER_STATE.timeEvents, has(), has(true)]).toEqual([false, false, true]);
});
it("T-293/T-294: tắt cờ thì không hỏi mạng thêm; bật thì thêm chip, khung và dải mà chip thời gian giữ nguyên", async () => {
  asked.gw = true; show({ adjusted: true }); await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(asked.urls).toEqual([]); expect(text()).not.toContain("THĂM DÒ"); expect(lanes.mock.lastCall![0].zone).toBeNull(); const chips = () => [...host.querySelectorAll(".tev-chip")].map((c) => c.textContent), before = chips();
  show({ adjusted: true, context: true, zone: true }); await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  expect(asked.urls.sort()).toEqual(["/api/elite/price-zone/IDC", "/api/market/ticker-sector/IDC"]);
  expect(chips()).toEqual(["Vùng xem xét · THĂM DÒ", ...before]); expect(text()).toContain("đã kiểm và không đạt"); expect(text()).toContain("đà yếu từ 28/05");
  expect(lanes.mock.lastCall![0].zone).toMatchObject({ lo: 33465 }); expect(lanes.mock.lastCall![0].sector.label).toBe("Ngành Bất động sản");
  act(() => session!("2026-12-31", false)); expect(text()).toContain("đã kiểm và không đạt"); expect(text()).not.toContain("THĂM DÒ"); // khung vẫn vẽ nên câu "không đạt" phải còn; hỏi phiên khác thì vùng giá hôm nay không còn áp dụng
  act(() => session!(null, false)); act(() => (host.querySelector("[data-te-mode=hold]") as HTMLElement).click()); expect(text()).not.toContain("THĂM DÒ"); expect(lanes.mock.lastCall![0].zone).toBeNull();
});
it("T-294: giá chưa điều chỉnh cộng dồn thì không hiện vùng giá", async () => { asked.gw = true; show({ zone: true, adjusted: false }); await act(async () => { await new Promise((r) => setTimeout(r, 20)); }); expect(text()).not.toContain("THĂM DÒ"); });
describe("T-297 dải Mùa vụ", () => {
  const long = (() => { const out: object[] = []; let p = 100; for (let t = Date.UTC(2014, 0, 1); t < Date.UTC(2026, 11, 28); t += 864e5) { const d = new Date(t), w = d.getUTCDay(); if (w === 0 || w === 6) continue; p *= d.getUTCMonth() === 0 ? 1.002 : 0.9995; out.push({ date: d.toISOString().slice(0, 10), open: p, high: p, low: p, close: p, volume: 1 }); } return out; })();
  const pick = (k: string) => act(() => (host.querySelector(`[data-te-strip=${k}]`) as HTMLElement).click()), scene = () => lanes.mock.lastCall![0];
  beforeEach(() => { hist.asked = []; hist.error = undefined; hist.data = { symbol: "IDC", bars: long }; });
  it("tắt cờ: không nút, không tải, không vạch Tết, kể cả khi máy đã lưu Mùa vụ", () => {
    localStorage.setItem("gq.ta.timeEvents.v1", JSON.stringify({ strip: "season" })); show({ context: true }); expect(host.querySelector("[data-te-strip]")).toBeNull(); expect(hist.asked.every((x) => x === null)).toBe(true); expect([scene().season, scene().tet]).toEqual([null, null]);
  });
  it("bật cờ: mặc định Ngành, chưa tải; chọn Mùa vụ thì tải, vẽ ô, nhớ cho mã khác; chip và câu chính giữ nguyên", () => {
    show({ season: true, daily: long.slice(-300) }); expect(host.querySelector("[data-te-strip=sector]")!.getAttribute("aria-pressed")).toBe("true"); expect(hist.asked.every((x) => x === null)).toBe(true); expect(scene().tet.far).toContain("Nghỉ Tết từ 04/02");
    const keep = () => [[...host.querySelectorAll(".tev-chip")].map((c) => c.textContent), host.querySelector("[data-testid=time-events-say]")!.textContent, scene().cells, scene().rights], before = keep();
    pick("season"); expect(hist.asked[hist.asked.length - 1]).toBe("IDC"); expect(scene().season[scene().season.length - 1].future).toBe(true); expect(text()).toContain("Tháng 1 các năm trước: 12/12 năm tăng"); expect(text()).toContain("mức thường"); expect(keep()).toEqual(before);
    expect(JSON.parse(localStorage.getItem("gq.ta.timeEvents.v1")!).strip).toBe("season"); pick("off"); expect(scene().season).toBeNull();
  });
  it("Xem từng năm: mặc định đóng, bấm chấm thì hiện ngày; mở thẻ này thì thẻ cổ tức đóng; đổi mã thì tự đóng", () => {
    show({ season: true, daily: long.slice(-300) }); pick("season"); const card = () => host.querySelector("[data-testid=time-events-years-card]"); expect(card()).toBeNull();
    act(() => (host.querySelector("[data-testid=time-events-years]") as HTMLElement).click()); expect(card()!.querySelectorAll(".tev-yr").length).toBe(3); act(() => (card()!.querySelector(".tev-dots button") as HTMLElement).click()); expect(card()!.textContent).toMatch(/Năm \d{4}: .*từ \d\d\/\d\d\/\d{4} tới/);
    show({ season: true, ticker: "VNM" }); expect(card()).toBeNull(); expect(text()).toContain("Đang tải lịch sử giá");
  });
  it("không tải được, hoặc hai nguồn giá lệch: nói lý do, không vẽ", () => {
    hist.data = null; hist.error = new Error("x"); show({ season: true }); pick("season"); expect(text()).toContain("Không tải được lịch sử giá"); expect(scene().season).toBeNull();
    hist.error = undefined; hist.data = { symbol: "IDC", bars: long }; show({ season: true, daily: (long.slice(-300) as { close: number }[]).map((b, i) => (i > 150 ? { ...b, close: b.close * 2 } : b)) }); expect(text()).toContain("Hai nguồn giá không khớp"); expect(scene().season).toBeNull();
  });
});

describe("T-301 ghim và ẩn vạch", () => {
  const scene = () => lanes.mock.lastCall![0], q = (id: string) => host.querySelector(`[data-testid=${id}]`) as HTMLElement | null, key = (k: string) => act(() => { const e = new KeyboardEvent("keydown", { key: k, cancelable: true }); e.preventDefault(); window.dispatchEvent(e); });
  it("máy tính chỉ ghim trong pane làn, điện thoại chạm đâu cũng được", () => { show(); expect(anyPane).toBe(false); show({ compact: true }); expect(anyPane).toBe(true); });
  it("ghim thì có chữ báo và nút Bỏ ghim; Esc bỏ ghim kể cả khi chart đã nhận Esc", () => {
    show(); act(() => session!("2026-12-31", false)); expect([scene().pinned, q("time-events-unpin")]).toEqual([false, null]); act(() => session!("2026-12-31", true)); expect(scene().pinned).toBe(true); expect(text()).toContain("Bạn đang ghim phiên 31/12."); expect(q("time-events-unpin")!.textContent).toBe("Bỏ ghim 31/12");
    key("Escape"); expect([scene().pinned, scene().sel, q("time-events-unpin")]).toEqual([false, null, null]);
  });
  it("đổi khung hoặc sang Đang giữ thì bỏ ghim", () => { show(); act(() => session!("2026-12-31", true)); show({ timeframe: "W" }); show(); expect(scene().sel).toBeNull(); act(() => session!("2026-12-31", true)); for (const k of ["hold", "entry"]) act(() => (host.querySelector(`[data-te-mode=${k}]`) as HTMLElement).click()); expect(scene().sel).toBeNull(); });
  it("ngày tương lai tính theo lịch Gateway, không theo ngày thư viện vẽ đưa sang", () => { show(); act(() => (session as unknown as (d: string, p: boolean, n: number) => void)("2027-02-20", true, 2)); expect(q("time-events-unpin")!.textContent).toBe("Bỏ ghim 30/12"); });
  it("Ẩn vạch: nhớ trên máy", () => { show(); expect(scene().lines).toBe(true); act(() => q("time-events-lines")!.click()); expect(scene().lines).toBe(false); expect(q("time-events-lines")!.textContent).toBe("Hiện vạch"); expect(JSON.parse(localStorage.getItem("gq.ta.timeEvents.v1")!).lines).toBe(false); });
});
describe("T-302 và T-303", () => {
  const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); }), scene = () => lanes.mock.lastCall![0], q = (id: string) => host.querySelector(`[data-testid=${id}]`) as HTMLElement | null;
  const row = { id: "1", ticker: "IDC", kind: "DIVIDEND", tier: "NEAR", status: "UPCOMING", eventDate: "2027-01-05", eventDateBasis: "CONFIRMED", windowId: "w5", entryFromDate: "2027-01-05", entryToDate: "2027-01-12", exitDate: "2027-01-20", decisionLevel: null };
  beforeEach(() => { tl.asked = []; tl.rows = [row]; tl.error = null; asked.gw = true; });
  it("tắt cờ: không hỏi mạng, không vẽ, không chữ", async () => { show(); await wait(); expect(asked.urls).toEqual([]); expect(tl.asked.every((x) => !x)).toBe(true); expect([scene().shares, scene().rail]).toEqual([[], null]); expect(text()).not.toMatch(/Timeline|Cổ phiếu mới/); });
  it("cổ phiếu mới: thanh trên làn, mốc trong danh sách, câu đọc theo lô", async () => {
    show({ shares: true }); await wait(); expect(asked.urls).toEqual(["/api/elite/dilution/IDC"]); expect(scene().shares.length).toBe(0); // GDKHQ trước nến đầu của ca này
    const d = ["2026-12-01", "2026-12-04", "2026-12-28"].map((date) => ({ ...bars[0], date })); show({ shares: true, daily: d, chartBars: d }); expect(scene().shares[0].ends[0].label).toContain("+12% cổ phiếu · giao dịch ≈25/01"); expect(text()).toContain("Cổ phiếu mới giao dịch ≈25/01");
    expect(text()).toContain("không nhận cổ phiếu mới của đợt GDKHQ 04/12"); act(() => (host.querySelector("[data-te-mode=hold]") as HTMLElement).click()); const s = host.querySelector("select")!; act(() => { s.value = "2026-12-01"; s.dispatchEvent(new Event("change", { bubbles: true })); }); expect(text()).toContain("Phần nhận thêm 12% chưa bán được tới ≈25/01");
  });
  it("Timeline: có ray và câu; sang Đang giữ thì ngừng hỏi và bỏ ray; khung Tuần chỉ còn câu", async () => {
    show({ plan: true }); await wait(); expect(asked.urls).toEqual(["/api/corp-events/to/ticker/IDC"]); expect(scene().rail.label).toBe("Timeline 05/01–12/01 · tham khảo"); expect(q("time-events-plan")!.textContent).toContain("đã qua phiên vào 24/12");
    show({ plan: true, timeframe: "W" }); expect(scene().rail).toBeNull(); expect(q("time-events-plan")).not.toBeNull(); show({ plan: true }); act(() => (host.querySelector("[data-te-mode=hold]") as HTMLElement).click()); expect(scene().rail).toBeNull(); expect(q("time-events-plan")).toBeNull(); expect(tl.asked[tl.asked.length - 1]).toBe(false);
  });
  it("khung còn xa: bấm Xem mới vẽ, bấm lại thì ẩn; đổi mã thì về mặc định", async () => {
    tl.rows = [{ ...row, entryFromDate: "2027-01-18", entryToDate: "2027-01-22" }]; show({ plan: true }); await wait(); expect(scene().rail).toBeNull(); const v = () => q("time-events-plan-view")!; expect(v().textContent).toBe("Xem"); act(() => v().click()); expect(scene().rail.label).toContain("18/01–22/01"); act(() => v().click()); expect(scene().rail).toBeNull();
  });
  it("không tải được Timeline thì nói", async () => { tl.error = "x"; show({ plan: true }); await wait(); expect(text()).toContain("Không tải được Timeline điểm mua."); });
});

describe("T-306/T-307 trên chart, không bảng", () => {
  let stage: HTMLElement; const pane = { h: 120 }, tv2 = { ...tv, paneLayout: () => [{ index: 0, kind: "price", top: 0, height: 400 }, { index: 1, kind: "timeEvents", top: 401, height: pane.h }], pricePaneSize: () => ({ width: 900, height: 400 }) };
  const wait = () => act(async () => { await new Promise((r) => setTimeout(r, 90)); }), on = async (o: object = {}) => { show({ onChart: true, stage, tv: tv2, ...o }); await wait(); };
  const q = (s: string) => document.querySelector<HTMLElement>(s), say = () => q("[data-testid=time-events-say]")!, card = () => q("[data-testid=time-events-card-main]"), click = (s: string) => act(() => { const e = q(s); if (!e) throw new Error(`không có ${s}`); e.click(); }), tab = (k: string) => click(`[data-te-tab=${k}]`), key = () => act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
  beforeEach(() => { pane.h = 120; stage = document.body.appendChild(document.createElement("div")); }); afterEach(() => { act(() => root.render(null)); stage.remove(); });
  const lotIn = (stop: string) => { const s = q("[data-testid=time-events-buy]") as HTMLSelectElement; act(() => { s.value = "2026-12-22"; s.dispatchEvent(new Event("change", { bubbles: true })); }); const i = q("[data-testid=time-events-stop]") as HTMLInputElement; act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, stop); i.dispatchEvent(new Event("input", { bubbles: true })); }); };

  it("không còn bảng; câu luôn hiện, thẻ mặc định đóng", async () => { await on(); expect(q(".ws-timeev")).toBeNull(); expect(say().textContent).toBe("Nếu mua 28/12: hàng về chiều 30/12, kịp bán trước GDKHQ 05/01"); expect(say().dataset.tone).toBe("ok"); expect(card()).toBeNull(); expect(lanes.mock.lastCall![0].v2).toMatchObject({ okLabel: "còn kịp tới 30/12" }); });
  it("tắt cờ: vẫn là bảng cũ, làn không nhận màu mới", () => { show({ stage }); expect(q(".ws-timeev")).not.toBeNull(); expect(q("[data-testid=time-events-card-main]")).toBeNull(); expect(lanes.mock.lastCall![0].v2).toBeNull(); });
  it("rê đổi câu; bấm trong làn thì ghim; Esc đóng thẻ trước, bỏ ghim sau", async () => {
    await on(); act(() => session!("2026-12-31", false)); expect(say().textContent).toContain("không kịp"); act(() => session!("2026-12-31", true, 0, true)); act(() => session!(null, false)); expect(say().textContent).toMatch(/^Đang ghim/); expect(card()).toBeNull();
    act(() => say().click()); expect(card()!.textContent).toContain("Mua để giữ thì vẫn được nhận 2.000 đ"); key(); expect(card()).toBeNull(); expect(say().textContent).toMatch(/^Đang ghim/); key(); expect(say().textContent).toMatch(/^Nếu mua 28\/12/);
  });
  it("đang vẽ hình thì bấm chart không ghim, kể cả cú bấm cuối của nét vẽ", async () => { await on({ drawing: true }); act(() => session!("2026-12-31", true, 0, false)); expect(say().textContent).not.toMatch(/ghim/); await on(); act(() => session!("2026-12-31", true)); expect(say().textContent).not.toMatch(/ghim/); await act(async () => { await new Promise((r) => setTimeout(r, 450)); }); act(() => session!("2026-12-31", true)); expect(say().textContent).toMatch(/^Đang ghim/); });
  it("điện thoại: chạm giá chỉ ghim, chạm làn mở thẻ đúng phiên; thẻ nằm ngoài khung chart", async () => { await on({ compact: true }); act(() => session!("2026-12-31", true, 0, false)); expect(card()).toBeNull(); act(() => session!("2026-12-31", true, 0, true)); expect(card()!.textContent).toContain("31/12"); expect(stage.contains(card())).toBe(false); expect(card()!.hasAttribute("data-sheet")).toBe(true); });
  it("cảnh báo bán hiện ngay trên câu, lô lưu như cũ; mức sai vẽ trên chart giá", async () => { await on(); act(() => say().click()); click("[data-te-mode=hold]"); expect(say().dataset.tone).toBe("ask"); lotIn("35"); expect(say().dataset.tone).toBe("sell"); expect(say().textContent).toContain("dưới mức sai 35.000 đ"); expect(card()!.textContent).toContain("Chỉ lưu trên trình duyệt này."); expect(lanes.mock.lastCall![0].v2.stop).toMatchObject({ v: 35000 }); expect(JSON.parse(localStorage.getItem("gq.ta.timeEvents.v1")!).lots.IDC).toMatchObject({ buy: "2026-12-22", stop: 35000 }); });
  it("không tải được lịch: vẫn cảnh báo theo giá, có Thử lại", async () => { const retry = vi.fn(); localStorage.setItem("gq.ta.timeEvents.v1", JSON.stringify({ mode: "hold", lots: { IDC: { buy: "2026-12-22", stop: 35000, setAt: "2026-12-22" } } })); asked.corpState = { data: null, error: "x", retry }; await on(); expect(say().dataset.tone).toBe("sell"); act(() => say().click()); act(() => ([...card()!.querySelectorAll("button")].find((b) => b.textContent === "Thử lại")!).click()); expect(retry).toHaveBeenCalled(); });
  it("pane bị gập hoặc khung 4H: câu chuyển lên pane giá, không mất", async () => { pane.h = 20; await on(); expect([say().dataset.place, say().style.top]).toEqual(["price", "374px"]); pane.h = 120; await on({ layoutKey: "y" }); expect(say().dataset.place).toBe("lanes"); await on({ timeframe: "4H", layoutKey: "x" }); expect(say().dataset.place).toBe("price"); });
  it("chỉ số: nói rõ, thẻ chỉ có Cài đặt và Tắt chỉ báo", async () => { const onClose = vi.fn(); await on({ ticker: "VNINDEX", isIndex: true, onClose }); expect(say().textContent).toContain("Chỉ số"); act(() => say().click()); expect(q("[data-te-tab=session]")).toBeNull(); click("[data-testid=time-events-close]"); expect(onClose).toHaveBeenCalled(); });
  it("mọi chữ của bảng cũ đều có trong thẻ", async () => {
    asked.gw = true; const all = { adjusted: true, context: true, zone: true, season: true, shares: true, plan: true }, drop = /Rê chuột|Mô tả theo lịch|Kịp bán trước mốc|Thời điểm và sự kiện|Xem gần|Ẩn vạch/, words = (e: Element) => (e.textContent ?? "").replace(/\s+/g, " ");
    show({ ...all }); await wait(); const old = [...document.querySelectorAll(".tev-say, .tev-next li b, .tev-next li, [data-testid=time-events-sector], [data-testid=time-events-plan]")].flatMap((e) => (e.matches(".tev-next li") ? [words(e).replace(/ /g, "")] : words(e).split(/(?<=\.) /))).map((t) => t.trim()).filter((t) => t.length > 6 && !drop.test(t)); expect(old.length).toBeGreaterThan(6);
    act(() => root.render(null)); await on(all); act(() => say().click()); let now = ""; for (const k of ["session", "events", "lot", "context", "more"]) { tab(k); now += ` ${words(card()!)}`; } const flat = now.replace(/ /g, ""); expect(old.filter((t) => !flat.toLowerCase().includes(t.replace(/^Timeline: /, "").replace(/ /g, "").toLowerCase()))).toEqual([]);
  });
});
describe("T-312: kiểm gốc giá trong bảng", () => {
  const KEY = "gq.ta.timeEvents.v1", lotOf = () => JSON.parse(localStorage.getItem(KEY)!).lots.IDC, stage = () => host;
  const type = (v: string) => { const i = document.querySelector<HTMLInputElement>("[data-testid=time-events-stop]")!; act(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, v); i.dispatchEvent(new Event("input", { bubbles: true })); }); };
  const on = { onChart: true, basis: "ADJUSTED_CUMULATIVE", tv: { ...tv, paneLayout: () => [{ kind: "price", top: 0, height: 300 }], pricePaneSize: () => ({ width: 800, height: 300 }) } };
  const seed = (o: object = {}) => localStorage.setItem(KEY, JSON.stringify({ mode: "hold", lots: { IDC: { buy: "2026-12-22", stop: 33000, setAt: "2026-12-22", ...o } } }));
  const openLot = () => { if (!document.querySelector("[data-testid=time-events-card-main]")) act(() => document.querySelector<HTMLElement>("[data-testid=time-events-say]")!.click()); };
  it("bật cờ: đặt mức sai thì lưu mốc giá; tắt cờ thì không lưu", () => {
    for (const refine of [true, false]) { seed(); show({ ...on, stage: stage(), refine }); openLot(); type(refine ? "32" : "31"); expect(lotOf()).toMatchObject({ stop: refine ? 32000 : 31000 }); expect(lotOf().at).toEqual(refine ? { date: "2026-12-23", close: 34000, basis: "ADJUSTED_CUMULATIVE" } : undefined); }
  });
  it("giá tham chiếu lệch: ghi lại ngày thấy, nhập lại mức sai thì xoá", () => {
    const daily = ["2026-12-24", "2026-12-25"].map((date) => ({ ...bars[0], date })); seed(); show({ ...on, stage: stage(), refine: true, daily, refPrice: 17900 });
    expect(lotOf().moved).toBe("2026-12-28"); expect(text()).toContain("kiểm lại mức sai"); show({ ...on, stage: stage(), refine: true, daily, refPrice: null }); expect(text()).toContain("kiểm lại mức sai"); openLot(); type("17"); expect(lotOf().moved).toBeUndefined();
  });
  it("trước 09:15 không dùng giá tham chiếu; tắt cờ không ghi gì", () => { const daily = ["2026-12-24", "2026-12-25"].map((date) => ({ ...bars[0], date })); seed(); show({ ...on, stage: stage(), refine: true, daily, refPrice: 17900, now: Date.parse("2026-12-28T09:00:00+07:00") }); expect(lotOf().moved).toBeUndefined(); show({ ...on, stage: stage(), refine: false, daily, refPrice: 17900 }); expect(lotOf().moved).toBeUndefined(); });
});
