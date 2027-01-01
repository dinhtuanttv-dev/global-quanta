// PF-02 — tab "Ngày mai" chỉ hiện khi Gateway bật finderNext; mặc định giữ đúng 3 tab như cũ.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseMarketFeatures } from "../../../../hooks/useMarketFeatures";
import Panel from "./Panel";

const { fetchMarket } = vi.hoisted(() => ({ fetchMarket: vi.fn() }));
vi.mock("../../../../services/api", () => ({ AUTH_SIGNOUT_EVENT: "signout", getAccessToken: async () => "t" }));
vi.mock("../../../../services/marketDataClient", () => ({ fetchMarketJson: fetchMarket }));
vi.mock("../../../../hooks/useWatchlists", () => ({ useWatchlists: () => ({ active: { tickers: [] } }) }));
vi.mock("../../../../hooks/elite10/useEliteCenter", () => ({ useEliteDecision: () => ({ data: undefined }) }));

vi.mock("./ContextBadges", () => ({ ContextProvider: ({ children }: { children: React.ReactNode }) => children }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (over: object) => ({
  symbol: "AAA", name: "", exchange: "HOSE", rule: "cup", ruleName: "Cốc tay cầm", bear: false, start: "2024-03-01", kind: "NEW",
  close: 20000, ref: 20000, refBasis: "CLOSE", floor: 18600, ceil: 21400, p: 0.42, runs: [{ from: 20400, to: 20600, p: 0.42 }],
  value20: 8e9, back: false, ex: null, ...over,
});
const data = {
  asOf: "2024-06-03", session: "2024-06-04", scanned: 3, skipped: { RIGHTS: 2 },
  rows: [
    row({}),
    row({ symbol: "BBB", bear: true, ruleName: "Hai đỉnh", p: 0.12 }),
    row({ symbol: "CCC", value20: 2e9 }),
    row({ symbol: "DDD", kind: "KEEP" }),
  ],
};

let roots: ReturnType<typeof createRoot>[] = [];
const open = vi.fn();
async function render(finderNext: boolean) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.push(root);
  await act(async () => { root.render(<Panel features={{ patternFinder: true, finderNext } as never} open={open} vision={vi.fn()} visible />); });
  return el;
}
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll("button")].find((b) => b.textContent!.includes(text))!;
const tabs = (el: HTMLElement) => [...el.querySelectorAll('[role="tab"]')].map((t) => t.textContent);
const click = async (b: HTMLElement) => { await act(async () => { b.click(); }); };

beforeEach(() => {
  fetchMarket.mockReset();
  open.mockReset();
  fetchMarket.mockImplementation(async (url: string) => (url.endsWith("/tomorrow") ? data : { templates: {} }));
});
afterEach(() => { act(() => { for (const r of roots.splice(0)) r.unmount(); }); document.body.innerHTML = ""; });

describe("PF-02 Ngày mai", () => {
  it("cờ chỉ có trong kết quả khi Gateway bật cả hai", () => {
    expect(parseMarketFeatures({ patternFinder: true, finderNext: true }).finderNext).toBe(true);
    expect("finderNext" in parseMarketFeatures({ patternFinder: true })).toBe(false);
    expect("finderNext" in parseMarketFeatures({ finderNext: true })).toBe(false);
  });

  it("cờ tắt: giữ 3 tab cũ và không gọi tomorrow", async () => {
    const el = await render(false);
    expect(tabs(el)).toEqual(["Mẫu có sẵn", "Tự thiết kế", "Đã lưu"]);
    expect(fetchMarket.mock.calls.some(([url]) => String(url).endsWith("/tomorrow"))).toBe(false);
  });

  it("cờ bật: mở sẵn Ngày mai, lọc theo thanh khoản và khả năng, mở biểu đồ", async () => {
    const el = await render(true);
    expect(tabs(el)[0]).toBe("Ngày mai");
    const text = () => el.textContent!;
    expect(text()).toContain("Cho phiên thứ Ba 04/06");
    expect(text()).toContain("không phải khả năng có lãi");
    expect(text()).toContain("bỏ 2 mã có quyền mua");
    const rows = () => [...el.querySelectorAll(".pf-tm-sym")].map((x) => x.textContent!.slice(0, 3));
    expect(rows()).toEqual(["AAA"]);
    await click(button(el, "Cả mã dưới"));
    expect(rows()).toEqual(["AAA", "BBB"]);
    await click(button(el, "Từ 1,5 tỷ"));
    expect(rows()).toEqual(["AAA", "CCC", "BBB"]);
    await click(button(el, "AAA"));
    expect(text()).toContain("Sàn 18.600");
    await click(button(el, "Xem biểu đồ"));
    expect(open).toHaveBeenCalledWith("AAA", { start: "2024-03-01", end: "2024-06-03", label: "Cốc tay cầm" });
  });
});
