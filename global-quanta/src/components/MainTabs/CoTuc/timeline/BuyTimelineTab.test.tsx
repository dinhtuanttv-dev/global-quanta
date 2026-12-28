import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseBuyTimeline } from "../../../../lib/cotuc/buy-timeline";
import { ddmm, fmtOffset, fmtRatioPct } from "../../../../lib/cotuc/format";
import { BuyTimelineTab } from "./BuyTimelineTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Dòng lấy từ lần chạy chỉ-đọc trên dữ liệu thật 03/10/2026 (BMP, FPT, MWG), trạng thái đặt theo "hôm nay" 05/10.
const row = (over: Record<string, unknown>) => ({
  id: "x", ticker: "FPT", sector: "Công nghệ", kind: "DIVIDEND", tier: "NEAR", status: "UPCOMING", eventLabel: "GDKHQ", eventDate: "2026-11-20",
  eventDateBasis: "ESTIMATED", windowId: "w3", windowLabel: "W3 · Trước GDKHQ (an toàn)", entryFrom: -25, entryTo: -15, exitOffset: 3,
  entryFromDate: "2026-10-16", entryToDate: "2026-10-30", exitDate: "2026-11-25", sessionsToEntry: 9, nEvents: 9, winRate: 0.78, probability: null,
  netExpectancy: 0.024, netExpectancyLcb: 0.017, fdrQValue: 0.11, decisionLevel: "AVOID", missing: ["q-value 0.11 > 0.1"], ...over,
});
const payload = {
  today: "2026-10-05",
  asOf: { decisions: "2026-10-05T02:00:00Z", seasonality: "2026-10-04T23:45:00Z" },
  coverage: { decisions: 260, seasonality: 240, universe: 281 },
  counts: { validated: 1, near: 2, inWindow: 1, upcoming: 2 },
  rows: [
    row({ id: "a", ticker: "BMP", kind: "EARNINGS", tier: "VALIDATED", status: "IN_WINDOW", eventLabel: "Công bố KQKD Q3/2026", eventDate: "2026-10-19", eventDateBasis: "HISTORICAL_LAG",
      windowId: "e2", windowLabel: "E2 · Nắm qua công bố", entryFrom: -5, entryTo: -2, exitOffset: 3, entryFromDate: "2026-10-05", entryToDate: "2026-10-15", sessionsToEntry: 0,
      probability: 0.64, decisionLevel: null, missing: [] }),
    row({ id: "b" }),
    row({ id: "c", ticker: "MWG", status: "PASSED", entryFromDate: "2026-08-31", entryToDate: "2026-09-16", exitDate: "2026-10-12" }),
    { id: "bad", ticker: "" },
  ],
};

async function mount(node: React.ReactNode) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => { createRoot(el).render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>{node}</SWRConfig>); });
  for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
  return el;
}

afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ""; });

describe("định dạng dùng chung", () => {
  it("phần trăm có dấu, ngày, offset phiên", () => {
    expect(fmtRatioPct(0.024, { signed: true })).toBe("+2.4%");
    expect(fmtRatioPct(-0.01, { signed: true })).toBe("−1.0%");
    expect(fmtRatioPct(null)).toBe("—");
    expect(ddmm("2026-10-07")).toBe("07/10");
    expect(fmtOffset(-25)).toBe("T−25");
    expect(fmtOffset(3)).toBe("T+3");
  });
});

describe("parseBuyTimeline", () => {
  it("bỏ riêng dòng sai hợp đồng", () => {
    const r = parseBuyTimeline(payload);
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.data.rows).toHaveLength(3); expect(r.data.dropped).toBe(1); }
  });
});

const stub = (body: unknown, opts: { fail?: () => boolean } = {}) => vi.stubGlobal("fetch", vi.fn(async (url: string) =>
  String(url).includes("buy-timeline") ? (opts.fail?.() ? new Response("{}", { status: 503 }) : new Response(JSON.stringify(body), { status: 200 })) : new Response(JSON.stringify({ asOf: null, count: 0, states: [] }), { status: 200 })));
const q = (el: HTMLElement, id: string) => el.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const click = async (b: Element | null | undefined) => { expect(b).toBeTruthy(); await act(async () => { (b as HTMLButtonElement).click(); }); };
const tickers = (el: HTMLElement) => [...el.querySelectorAll('[data-testid="timeline-row"]')].map((r) => r.getAttribute("data-ticker"));

describe("Lịch sự kiện & khung thời gian (T-282, T-283)", () => {
  it("mã đạt kiểm định đứng trên; gần đạt chỉ là dòng lịch, không có thắng / kỳ vọng; mở mã khi bấm", async () => {
    stub(payload); const onSelect = vi.fn();
    const el = await mount(<BuyTimelineTab onSelectTicker={onSelect} />);
    await click(q(el, "timeline-h-9999"));
    expect(tickers(el)).toEqual(["BMP", "FPT", "MWG"]); // sự kiện của MWG 20/11 chưa tới -> vẫn là dòng lịch
    expect(q(el, "timeline-tested")!.textContent).toContain("8/9 đợt".replace("8/9", `${Math.round(0.78 * 9)}/9`));
    expect(q(el, "timeline-tested")!.textContent).toContain("+2.4%");
    const cal = q(el, "timeline-calendar")!.textContent!;
    expect(cal).toContain("≈20/11"); expect(cal).toContain("có thể do may rủi");
    expect(cal).not.toMatch(/Thắng|2\.4%|78%|vùng mua/i);
    expect(el.textContent).not.toMatch(/NaN|undefined|tối ưu/);
    await click(el.querySelector('[aria-label="Mở hồ sơ FPT"]')); expect(onSelect).toHaveBeenCalledWith("FPT");
  });
  it("dòng chi tiết của mã gần đạt cũng không có tỷ lệ thắng; số gốc nằm trong chi tiết", async () => {
    stub(payload); const el = await mount(<BuyTimelineTab />); await click(q(el, "timeline-h-9999"));
    expect(el.textContent).not.toContain("q-value"); await click(el.querySelector('[aria-label="Chi tiết FPT"]'));
    const d = q(el, "timeline-detail-FPT")!.textContent!; expect(d).toContain("q-value 0.11 > 0.1"); expect(d).toContain("T−25…T−15"); expect(d).not.toMatch(/2\.4%|78%/);
    await click(el.querySelector('[aria-label="Chi tiết BMP"]')); expect(q(el, "timeline-detail-BMP")!.textContent).toContain("mua phiên cuối khung (≈15/10)");
  });
  it("lọc KQKD, tìm mã bỏ giới hạn ngày, rỗng thì có nút Xoá lọc", async () => {
    stub(payload); const el = await mount(<BuyTimelineTab />);
    expect(tickers(el)).toEqual(["BMP"]); // mặc định 30 ngày: 20/11 còn 46 ngày
    await click(q(el, "timeline-kind-DIVIDEND")); expect(tickers(el)).toEqual([]); expect(q(el, "timeline-empty")).not.toBeNull();
    await click(q(el, "timeline-empty")!.querySelector("button")); expect(tickers(el)).toEqual(["BMP", "FPT", "MWG"]);
    await click(q(el, "timeline-h-14")); expect(tickers(el)).toEqual(["BMP"]);
    const input = el.querySelector<HTMLInputElement>('input[aria-label="Lọc theo mã"]')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "fp"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect(tickers(el)).toEqual(["FPT"]);
  });
  it("mã đã rời danh mục bị tách ra, có nút hiện lại", async () => {
    stub(payload); const el = await mount(<BuyTimelineTab universe={new Set(["BMP", "FPT"])} />); await click(q(el, "timeline-h-9999"));
    expect(tickers(el)).toEqual(["BMP", "FPT"]); expect(q(el, "timeline-note")!.textContent).toContain("1 dòng thuộc mã đã rời danh mục");
    await click(q(el, "timeline-outside")); expect(tickers(el)).toEqual(["BMP", "FPT", "MWG"]);
  });
  it("lỗi tải: có nút Thử lại và tự hồi khi thử lại thành công", async () => {
    let fail = true; stub(payload, { fail: () => fail }); const el = await mount(<BuyTimelineTab />);
    expect(q(el, "timeline-error")!.textContent).toContain("Không tải được lịch"); fail = false;
    await click(q(el, "timeline-error")!.querySelector("button")); for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(q(el, "timeline-error")).toBeNull(); expect(tickers(el)).toEqual(["BMP"]);
  });
  it("bản lưu cũ: một dòng cảnh báo kèm ngày dữ liệu", async () => {
    stub({ ...payload, stale: true, servedFrom: "LAST_GOOD", ageSessions: 2 }); const el = await mount(<BuyTimelineTab />);
    expect(q(el, "buy-timeline-stale")!.textContent).toContain("Đang dùng bản lưu gần nhất (dữ liệu 05/10/2026, 2 phiên trước)"); expect(tickers(el)).toEqual(["BMP"]);
  });
});
