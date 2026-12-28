// T-292: bảng chữ của chỉ báo + công tắc trong menu Lớp. Mạng được giả.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { layerGroupsFor } from "../workspace/LayerMenu";
import { DEFAULT_LAYER_STATE } from "../../../../lib/ta-command-center/LayerManager";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const asked = vi.hoisted(() => ({ corp: [] as (string | null)[], kq: [] as boolean[], corpState: null as unknown, gw: false, urls: [] as string[] }));
vi.mock("../../../../hooks/useCorpEvents", () => ({ useCorpEventsTickerState: (t: string | null) => { asked.corp.push(t); return asked.corpState; } }));
vi.mock("../../../../hooks/useKqkd", () => ({ useKqkdCalendar: (on: boolean) => { asked.kq.push(on); return { data: null, error: null }; } }));
vi.mock("../../../../config/marketGateway", () => ({ getMarketGateway: () => ({ enabled: asked.gw, baseUrl: "http://gw" }) }));
vi.mock("../../../../services/marketDataClient", () => ({ fetchMarketJson: async (u: string) => { asked.urls.push(u); return u.includes("price-zone")
  ? { ticker: "IDC", date: "2026-12-25", scope: "ELITE", state: "BUY_ZONE", pivot: 34500, stopRef: 32000, zoneLow: 33465, zoneHigh: 36225, missingVi: [], reasonVi: null }
  : { ticker: "IDC", dataAsOf: "2026-12-25", sector: { code: "8600", name: "Bất động sản" }, state: "avoid", since: "2026-05-28", sessions: 9, zones: [], top: null, hidden: null }; } }));
vi.mock("../../../../lib/cotuc/vn-trading-calendar", async (orig) => ({ ...(await orig<object>()), fetchGatewayHolidays: async () => null }));
import TimeEventsPanel from "./TimeEventsPanel";

const cash = { id: "d", t: "IDC", type: "DIVIDEND", cat: "CASH", title: "", label: "", disclosed: "2026-12-23", date: "2027-01-05", ex: "2027-01-05", pay: "2027-01-29", cash: 2000 };
const bars = ["2026-12-22", "2026-12-23", "2026-12-28"].map((date) => ({ date, open: 34000, high: 34500, low: 33000, close: 34000, volume: 1 }));
let root: Root, host: HTMLDivElement, session: ((d: string | null, picked: boolean) => void) | null; const lanes = vi.fn(), near = vi.fn();
const tv = { setTimeLanes: lanes, showNear: near, onSession: (f: typeof session) => { session = f; return () => { session = null; }; } };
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
  act(() => session!("2026-12-31", false)); expect(text()).not.toContain("THĂM DÒ"); // hỏi phiên khác thì vùng giá hôm nay không còn áp dụng
  act(() => session!(null, false)); act(() => (host.querySelector("[data-te-mode=hold]") as HTMLElement).click()); expect(text()).not.toContain("THĂM DÒ"); expect(lanes.mock.lastCall![0].zone).toBeNull();
});
it("T-294: giá chưa điều chỉnh cộng dồn thì không hiện vùng giá", async () => { asked.gw = true; show({ zone: true, adjusted: false }); await act(async () => { await new Promise((r) => setTimeout(r, 20)); }); expect(text()).not.toContain("THĂM DÒ"); });
