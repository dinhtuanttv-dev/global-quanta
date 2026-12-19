import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SWRConfig } from "swr";
import { BookGauge, type BookGaugeProps } from "./BookGauge";
import type { BookQuote } from "./bookModel";

const lv = (...p: [number, number][]) => p.map(([price, volume]) => ({ price, volume }));
const T = Date.parse("2026-12-18T10:05:20+07:00");
const quote = (o: Partial<BookQuote> = {}): BookQuote => ({ symbol: "HPG", price: 20_000, ceiling: 21_400, floor: 18_600, time: "2026-12-18T10:05:19", session: "LO",
  bid: lv([19_950, 600], [19_900, 200], [19_850, 100]), ask: lv([20_000, 100], [20_050, 100], [20_100, 100]), ...o });

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => new Response(JSON.stringify({ symbol: "HPG", date: "2026-12-18", source: "STORE", minutes: { m: [880, 884], i: [-300, -420], n: [20, 20] } }), { status: 200, headers: { "content-type": "application/json" } }));
  vi.stubGlobal("fetch", fetchMock);
});
let root: Root | null = null, host: HTMLDivElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const q = (id: string) => host!.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
const mount = (p: Partial<BookGaugeProps>) => {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><BookGauge ticker="HPG" active quote={quote()} receivedAt={T - 1_000} streamSession="LO" now={() => T} {...p} /></SWRConfig>));
};
async function waitFor(fn: () => void, ms = 2000) {
  const t0 = Date.now();
  for (;;) { try { fn(); return; } catch (e) { if (Date.now() - t0 > ms) throw e; } await act(async () => { await new Promise((r) => setTimeout(r, 20)); }); }
}

describe("đồng hồ áp lực sổ lệnh", () => {
  it("trong phiên: kim, câu theo phút, độ sâu; không gọi API khi Gateway chưa ghi lịch sử", () => {
    mount({});
    expect(q("book-gauge-state")!.textContent).toBe("Trực tiếp");
    expect(q("book-dial")).not.toBeNull();
    expect(q("book-gauge-text")!.textContent).toContain("Phút 10:05");
    expect(q("book-gauge-text")!.textContent).toContain("dư mua nhiều hơn");
    expect(q("book-gauge-depth")!.textContent).toContain("dư mua 900 cp, dư bán 300 cp");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("khoá trần: ghi dư mua ở trần, không vẽ kim", () => {
    mount({ quote: quote({ price: 21_400, bid: lv([21_400, 1_900_000]), ask: [] }) });
    expect(q("book-gauge-lock")!.textContent).toContain("dư mua ở trần 21.400 còn 1.900.000 cp");
    expect(q("book-dial")).toBeNull();
  });
  it("ngoài phiên, không lịch sử: nói rõ, không vẽ kim", () => {
    mount({ streamSession: "CLOSED" });
    expect(q("book-gauge-state")!.textContent).toContain("Ngoài phiên");
    expect(q("book-gauge-empty")).not.toBeNull();
    expect(q("book-dial")).toBeNull();
  });
  it("ngoài phiên, có lịch sử (FEATURE_BOOK_RECORDER): vẽ phút cuối đã ghi", async () => {
    mount({ streamSession: "CLOSED", history: true });
    await waitFor(() => expect(q("book-gauge-text")!.textContent).toContain("Phút cuối 14:44"));
    expect(q("book-gauge-text")!.textContent).toContain("dư bán nhiều hơn");
    expect(q("book-spark")).not.toBeNull();
    expect(fetchMock.mock.calls.map((c) => String(c[0])).filter((u) => u.includes("/book-minutes/HPG"))).toHaveLength(1);
  });
  it("mục ẩn: không gọi lịch sử", () => {
    mount({ active: false, history: true });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("quote của mã khác (vừa đổi mã): không dùng", () => {
    mount({ quote: quote({ symbol: "FPT" }) });
    expect(q("book-gauge-state")!.textContent).toContain("Chưa có sổ lệnh");
  });
});
