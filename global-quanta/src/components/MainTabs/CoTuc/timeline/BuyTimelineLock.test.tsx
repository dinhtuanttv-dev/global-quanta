// F0 (06/11/2026) — KHOÁ Timeline điểm mua. Người dùng yêu cầu: tính năng đang rất tốt, KHÔNG được thay đổi hay sửa.
// Hai lớp khoá:
//   1. Mã băm SHA-256 (đã chuẩn hoá xuống dòng) của các file Timeline dùng trực tiếp. Sửa dù một ký tự -> test đỏ.
//   2. Bản chụp nội dung hiển thị (thứ tự dòng, trạng thái, bậc, chữ) với một bộ dữ liệu cố định và ngày cố định.
// Muốn thay đổi Timeline: phải có quyết định của người dùng, rồi mới cập nhật mã băm / bản chụp trong cùng commit, ghi rõ lý do.
// Không khoá useBoardQuotes (giá trực tiếp, dùng chung nhiều tab) — Timeline chỉ đọc giá từ hook này.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { SWRConfig } from "swr";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BuyTimelineTab } from "./BuyTimelineTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const LOCKED: Record<string, string> = {
  // 08/12/2026 — mở khoá theo quyết định chủ dự án (docs/ui-sync/02 Q2): khi bọc vỏ kính tab Cơ bản, Timeline GIỮ cách trình bày cũ, chỉ đổi màu mã
  // cổ phiếu từ xanh cyan sang trắng --q-text (chuẩn mã của dự án). Bản chụp hiển thị không đổi. Mã băm cũ: a170a75f…786108e613.
  // 28/12/2026 — mở khoá theo quyết định chủ dự án (T-282, T-283; docs/co-ban/ra-soat-timeline-T281.md): đổi tên tab, xếp lại bố cục, gần đạt thành dòng lịch,
  // màu và chữ theo quyết định. Bản chụp hiển thị đổi theo có chủ ý. Nguồn dòng (/api/cotuc/buy-timeline) và cách xếp bậc KHÔNG đổi. Mã băm cũ: 1cd0f601…fab4e0633.
  "src/components/MainTabs/CoTuc/timeline/BuyTimelineTab.tsx": "f3cd1055242957d704251621dc8d53e9e4e07760b30d334b498c82e38b4c3c6d",
  // 27/11/2026 — mở khoá hẹp theo quyết định của chủ dự án: chỉ thêm nguồn dự phòng Gateway (/api/cotuc-store/buy-timeline) khi Project A lỗi.
  // Giao diện, logic, bộ kiểm dữ liệu (parseBuyTimeline) và bản chụp hiển thị KHÔNG đổi. Mã băm cũ: 1811a9e5…6326fdcfa.
  // 28/12/2026 (T-283): chỉ thêm `retry` cho nút Thử lại. Mã băm cũ: 65394137…eede0aaa.
  "src/hooks/useBuyTimeline.ts": "10a7118dad284dc6f846ce606fbad1e36781358d0e896a61754edd59b819036b",
  "src/lib/cotuc/buy-timeline.ts": "dcbbd44037b0dacd5e83feb547c059cd69f84b98ead151633b6fb3354c814a7d",
  "src/lib/cotuc/format.ts": "a22b96e994684fc11250d87f061c9e8ed961554139020ec55888159718f551ea",
  "src/hooks/useCotucDecision.ts": "f021f24033ad1338b75147b5d445d141c5d9467b4734ba6cf1d94269db680bbc",
};

describe("F0 — khoá Timeline điểm mua", () => {
  it("mã nguồn Timeline không đổi (SHA-256, chuẩn hoá xuống dòng)", () => {
    for (const [file, hash] of Object.entries(LOCKED)) {
      const src = readFileSync(resolve(process.cwd(), file), "utf8").replace(/\r\n/g, "\n");
      expect(createHash("sha256").update(src).digest("hex"), `${file} đã bị sửa — Timeline điểm mua đang bị khoá`).toBe(hash);
    }
  });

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
    counts: { validated: 1, near: 3, inWindow: 1, upcoming: 3 },
    rows: [
      row({ id: "a", ticker: "BMP", kind: "EARNINGS", tier: "VALIDATED", status: "IN_WINDOW", eventLabel: "Công bố KQKD Q3/2026", eventDate: "2026-10-19", eventDateBasis: "HISTORICAL_LAG",
        windowId: "e2", windowLabel: "E2 · Nắm qua công bố", entryFrom: -5, entryTo: -2, exitOffset: 3, entryFromDate: "2026-10-05", entryToDate: "2026-10-15", sessionsToEntry: 0,
        probability: 0.64, decisionLevel: null, missing: [] }),
      row({ id: "b" }),
      row({ id: "d", ticker: "VNM", sector: "Thực phẩm", eventDate: "2026-12-10", eventDateBasis: "ANNOUNCED", entryFromDate: "2026-11-05", entryToDate: "2026-11-19", exitDate: "2026-12-15", sessionsToEntry: 23, winRate: 0.6, netExpectancy: -0.004, netExpectancyLcb: -0.01, decisionLevel: "WATCH" }),
      row({ id: "c", ticker: "MWG", status: "PASSED", entryFromDate: "2026-08-31", entryToDate: "2026-09-16", exitDate: "2026-10-12" }),
    ],
  };

  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-10-05T03:00:00Z")); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); document.body.innerHTML = ""; });

  async function mount() {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => new Response(JSON.stringify(String(url).includes("buy-timeline") ? payload : { asOf: null, count: 0, states: [] }), { status: 200 })));
    const el = document.createElement("div");
    document.body.appendChild(el);
    await act(async () => { createRoot(el).render(<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}><BuyTimelineTab /></SWRConfig>); });
    for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    return el;
  }
  const rowsOf = (el: HTMLElement) => [...el.querySelectorAll('[data-testid="timeline-row"]')].map((r) => ({
    status: r.getAttribute("data-status"), tier: r.getAttribute("data-tier"), text: (r.textContent ?? "").replace(/\s+/g, " ").trim(),
  }));

  it("nội dung hiển thị không đổi (thứ tự dòng, trạng thái, bậc, chữ) — bản chụp cố định", async () => {
    const el = await mount();
    expect(rowsOf(el)).toMatchSnapshot("rows-default");
    // Bộ lọc bên trong tab: xem mọi ngày
    const all = el.querySelector<HTMLButtonElement>('[data-testid="timeline-h-9999"]'); // T-283: ô "đã qua" cũ thay bằng bộ chọn khoảng ngày
    expect(all).not.toBeNull(); await act(async () => { all!.click(); });
    expect(rowsOf(el)).toMatchSnapshot("rows-all-days");
    const headings = [...el.querySelectorAll("h2,h3,h4")].map((h) => (h.textContent ?? "").replace(/\s+/g, " ").trim());
    expect(headings).toMatchSnapshot("headings");
  });
});
