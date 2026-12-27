import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
// Hợp đồng dữ liệu: dựng payload bằng CHÍNH bộ tính của Gateway (KQ-v1) để giao diện và API không lệch nhau.
// @ts-expect-error — module JS của backend, không có khai báo kiểu
import { actualFullYear, buildSummary, buildSummaryRow, buildTickerDetail, evidenceFrom } from "../../../../../backend/src/market/fundamentals/kqkdEngine.js";
import report from "../../../../../backend/src/market/fundamentals/kq-r1-report.json";
import type { KqkdDetail, KqkdSummary } from "../../../../lib/kqkd/types";

const B = 1e9;
const fiscalOf = (y: number, q: number) => { const m = q * 3; return `${y}-${String(m).padStart(2, "0")}-${m === 3 || m === 12 ? 31 : 30}`; };
function corp(ticker: string, k = 1, over: (y: number, q: number) => Record<string, number> = () => ({})) {
  const quarters = [];
  for (let y = 2014; y <= 2026; y++) for (let q = 1; q <= 4; q++) {
    if (y === 2026 && q > 3) break;
    const g = (1 + 0.1 * (y - 2014)) * k, season = [0.9, 1, 1, 1.3][q - 1];
    const rev = 1000 * B * g * season, gross = rev * 0.3, selling = rev * 0.05, ga = rev * 0.05, pbt = gross - selling - ga + 10 * B, tax = pbt * 0.2, npat = pbt - tax;
    const created = new Date(Date.parse(`${fiscalOf(y, q)}T00:00:00Z`) + 30 * 864e5).toISOString().slice(0, 10);
    quarters.push({ fiscal: fiscalOf(y, q), created, v: { revenue: rev, cogs: rev - gross, gross, selling, ga, finInc: 20 * B, finExp: 10 * B, associates: 0, otherProfit: 0, pbt, tax, npat, minority: 0, npatParent: npat,
      eps: 1000, cfo: npat * 1.1, dep: 30 * B, assets: 5000 * B * g, liabilities: 2500 * B * g, equity: 2500 * B * g, curAssets: 2000 * B * g, curLiab: 1200 * B * g, recvCust: 400 * B * g,
      inventory: 300 * B * g, payables: 200 * B * g, ppe: 1500 * B * g, ltDebt: 500 * B, stDebt: 300 * B, retained: 800 * B * g, capital: 1000 * B, cash: 100 * B, ...over(y, q) } });
  }
  return { ticker, tpl: "corp", quarters, annual: [{ year: 2025, v: { npatParent: 1 } }] };
}
const today = "2026-11-06";
const recs = [corp("AAA"), corp("BBB", 2, (y, q) => (y === 2026 && q === 3 ? { finInc: 4000 * B, pbt: 4200 * B, npat: 3400 * B, npatParent: 3400 * B } : ({} as Record<string, number>))), corp("CCC", 0.5)];
const evidence = evidenceFrom(report);
const summary: KqkdSummary = { ...buildSummary(recs.map((r) => buildSummaryRow(r, { today, mcap: 1e13 })), { today }), evidence };
const details: Record<string, KqkdDetail> = Object.fromEntries(recs.map((r) => [r.ticker, { ...buildTickerDetail(r, { today }), evidence }]));
// Kế hoạch ĐHĐCĐ (AGM-v1) của AAA: LNST đã kiểm, LNTT cần soát.
details.AAA.plan = { year: 2026, approved: true, draft: false, doc: { url: "https://www.vndirect.com.vn/a.pdf", title: "AAA: Nghị quyết ĐHĐCĐ thường niên 2026", date: "2026-04-20", kind: "resolution" }, models: ["gemini-3.5-flash", "gemini-3.1-flash-lite"], at: "2026-11-06T10:00:00Z",
  items: { revenue: { status: "ABSENT" }, pbt: { status: "REVIEW", vnd: 1e12, basis: "consolidated", reason: "con số không có trong bản chép độc lập thứ hai" }, npat: { status: "VERIFIED", vnd: 900e9, basis: "consolidated", quote: "LNST 900 tỷ đồng", page: 3, ratioPrior: 1.1, priorCheck: null, reason: null } },
  attainment: { metric: "npat", basis: "consolidated", plan: 900e9, ytd: 700e9, through: 3, done: 0.7778, typical: 0.72, pace: 1.0802, nowcastVsPlan: 1.04 } };
summary.rows.find((r) => r.t === "AAA")!.plan = { approved: true, draft: false, metric: "npat", done: 0.7778, pace: 1.0802, typical: 0.72, nowcastVsPlan: 1.04, verified: true };

const H = vi.hoisted(() => ({ data: null as KqkdSummary | null }));
vi.mock("../../../../hooks/useKqkd", () => ({
  useKqkdSummary: () => ({ data: H.data ?? summary, error: null, isLoading: false }),
  useKqkdLedger: () => ({ data: { version: "KQ-L1", asOf: "2026-11-06", entries: 0, startedAt: null, cohorts: [], scoredCohorts: 0, meanIc: null, meanSpread: null, rule: "r" }, error: null }),
  useKqkdTicker: (t: string | null) => ({ data: t ? details[t] ?? null : null, error: null, isLoading: false }),
}));
import KqkdCenter from "./KqkdCenter";
import { summaryCsv } from "../../../../lib/kqkd/format";

beforeAll(() => { HTMLCanvasElement.prototype.getContext = (() => null) as never; });
afterEach(() => { cleanup(); H.data = null; });

describe("K1–K6 KQKD theo quý", () => {
  it("bảng toàn thị trường: lũy kế 9T, cờ ngoài cốt lõi, lọc, hạn công bố, bản đồ nhiệt 12 quý", () => {
    render(<KqkdCenter sectorOf={(t) => (t === "AAA" ? "Bán lẻ" : null)} />);
    expect(screen.getByTestId("kq-center").textContent).toContain("KQKD theo quý — Q3/2026");
    expect(screen.getByTestId("kq-tiles").textContent).toContain("3/3");
    expect(screen.getByTestId("kq-deadline").textContent).toContain("Q3/2026");
    expect(screen.getByTestId("kq-deadline").textContent).toContain("30/10/2026");
    expect(screen.getByTestId("kq-ledger").textContent).toContain("Chưa có dòng");
    expect(screen.getAllByTestId("kq-plan-cell")[0].textContent).toBe("KH 78%");
    fireEvent.click(screen.getByTestId("kq-filter-planAhead"));
    expect(screen.getAllByTestId("kq-row").map((r) => r.querySelector("button")!.textContent)).toEqual(["AAA"]);
    fireEvent.click(screen.getByTestId("kq-filter-all"));
    expect(screen.getAllByTestId("kq-row")).toHaveLength(3);
    expect(screen.getByTestId("kq-table").textContent).toContain("9T");
    fireEvent.click(screen.getByTestId("kq-filter-nonCore"));
    expect(screen.getAllByTestId("kq-row").map((r) => r.querySelector("button")!.textContent)).toEqual(["BBB"]);
    expect(screen.getAllByTestId("kq-row")[0].querySelectorAll("i").length).toBe(12);
  });

  it("ngăn chi tiết: ma trận Q1–Q4 + lũy kế (Q4 chưa công bố), thác nước, chất lượng, mùa vụ, 3D/4D, so với ngành", () => {
    const opened: string[] = [];
    render(<KqkdCenter onSelectTicker={(t) => opened.push(t)} />);
    fireEvent.click(screen.getByTestId("kq-open-AAA"));
    expect(screen.getByTestId("kq-drawer")).toBeTruthy();
    // T-273: ngăn nằm ngoài vỏ của tab nên thanh trên và Radar không che; mũi tên chuyển thẻ.
    expect(screen.getByTestId("kq-center").contains(screen.getByTestId("kq-drawer"))).toBe(false);
    fireEvent.keyDown(screen.getByTestId("kq-tab-matrix"), { key: "ArrowLeft" }); expect(screen.getByTestId("kq-tab-peers").getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(screen.getByTestId("kq-tab-peers"), { key: "ArrowRight" }); expect(screen.getByTestId("kq-tab-matrix").getAttribute("aria-selected")).toBe("true");
    const matrix = screen.getByTestId("kq-matrix-table");
    expect(matrix.textContent).toContain("Lũy kế 9T");
    expect(matrix.textContent).toContain("chưa công bố");
    expect(screen.getByTestId("kq-ytd-line").textContent).toContain("lũy kế 9T 2026");
    expect(screen.getByTestId("kq-matrix-table").textContent).toContain("lệch"); // tổng 4 quý 2025 ≠ BCTC năm giả lập
    fireEvent.click(screen.getByTestId("kq-matrix-mode-cumulative"));
    expect(screen.getByTestId("kq-matrix-table").textContent).toContain("Cả năm");
    fireEvent.click(screen.getByTestId("kq-tab-plan"));
    expect(screen.getByTestId("agm-attain").textContent).toContain("77,8%");
    expect(screen.getByTestId("agm-attain").textContent).toContain("nhanh hơn");
    expect(screen.getByTestId("agm-item-pbt").textContent).toContain("cần soát");
    expect(screen.getByTestId("agm-item-npat").textContent).toContain("đã kiểm");
    fireEvent.click(screen.getByTestId("kq-tab-bridge"));
    expect(screen.getByTestId("kq-waterfall").getAttribute("aria-label")).toContain("LN cốt lõi");
    fireEvent.click(screen.getByTestId("kq-tab-quality"));
    expect(screen.getByTestId("kq-q-piotroski").textContent).toMatch(/\d\/9/);
    expect(screen.getByTestId("kq-q-altman")).toBeTruthy();
    fireEvent.click(screen.getByTestId("kq-tab-season"));
    expect(screen.getByTestId("kq-nowcast").textContent).toContain("lũy kế 9 tháng");
    expect(screen.getByTestId("kq-ev-nowcast").textContent).toContain("THĂM DÒ");
    expect(screen.getByTestId("kq-ev-detail").textContent).toContain("dải P10–P90 chỉ chứa");
    expect(screen.getByTestId("kq-ev-sue").textContent).toContain("KHÔNG ĐẠT");
    fireEvent.click(screen.getByTestId("kq-tab-space"));
    expect(screen.getByTestId("kq-3d-canvas-surface")).toBeTruthy();
    fireEvent.click(screen.getByTestId("kq-3d-cum-on"));
    fireEvent.click(screen.getByTestId("kq-space-trajectory"));
    expect(screen.getByTestId("kq-3d-canvas-trajectory")).toBeTruthy();
    fireEvent.click(screen.getByTestId("kq-tab-peers"));
    expect(screen.getByTestId("kq-peers").textContent).toContain("cùng mẫu BCTC");
    fireEvent.click(screen.getByText("Hồ sơ cổ phiếu ↗"));
    expect(opened).toEqual(["AAA"]);
    fireEvent.click(screen.getByTestId("kq-drawer-close"));
    expect(screen.queryByTestId("kq-drawer")).toBeNull();
  });

  it("bản đồ 3D toàn thị trường đóng mặc định, mở khi bấm", () => {
    render(<KqkdCenter />);
    expect(screen.queryByTestId("kq-3d-market")).toBeNull();
    fireEvent.click(screen.getByTestId("kq-market3d-toggle"));
    expect(screen.getByTestId("kq-3d-canvas-market")).toBeTruthy();
  });
});

// T-272 (FEATURE_KQ_SEASON_TURN): đầu mùa báo cáo.
describe("T-272 đầu mùa: bảng chuyển quý khi đủ 50% mã", () => {
  const at = "2027-01-12", q4 = (r: ReturnType<typeof corp>) => { const all = corp(r.ticker).quarters, src = all[all.length - 1]; return { ...r, quarters: [...r.quarters, { ...src, fiscal: "2026-12-31", created: "2027-01-09" }] }; };
  const rowOf = (r: ReturnType<typeof corp>) => ({ ...buildSummaryRow(r, { today: at }), fyActual: actualFullYear(r, { today: at }) });
  const make = (early: string[]) => { const list = recs.map((r) => (early.includes(r.ticker) ? q4(r) : r)); return { ...buildSummary(list.map(rowOf), { today: at, rowAt: (t: string) => rowOf(recs.find((r) => r.ticker === t)!) }), evidence } as KqkdSummary; };
  const tickers = () => screen.getAllByTestId("kq-row").map((r) => r.querySelector("button")!.textContent);
  it("một mã nộp sớm: bảng vẫn đủ mã ở Q3, có dòng báo; bấm vào thì xem riêng số Q4 rồi quay lại", () => {
    H.data = make(["AAA"]); render(<KqkdCenter />);
    expect(screen.getByTestId("kq-center").textContent).toContain("KQKD theo quý — Q3/2026"); expect(screen.getByTestId("kq-tiles").textContent).toContain("3/3");
    expect(screen.getByTestId("kq-turn").textContent).toContain("Q4/2026: 1 trên 3 mã đã nộp"); expect(screen.getByTestId("kq-turn").textContent).toContain("50%");
    expect([...tickers()].sort()).toEqual(["AAA", "BBB", "CCC"]); expect(screen.getByTestId("kq-table").textContent).not.toContain("Năm ");
    fireEvent.click(screen.getByTestId("kq-filter-early")); expect(tickers()).toEqual(["AAA"]); expect(screen.getByTestId("kq-table").textContent).toContain("Năm "); expect(screen.getByTestId("kq-table").textContent).toContain("cả năm −3%");
    expect(screen.getByTestId("kq-table").querySelector("i[title^='Q4/2026']")).not.toBeNull();
    fireEvent.click(screen.getByTestId("kq-filter-early")); expect(tickers()).toHaveLength(3);
  });
  it("đủ ngưỡng: bảng sang Q4, không còn dòng báo; bộ lọc cả năm dùng tăng trưởng thật", () => {
    H.data = make(["AAA", "BBB"]); render(<KqkdCenter />);
    expect(screen.getByTestId("kq-center").textContent).toContain("KQKD theo quý — Q4/2026"); expect(screen.queryByTestId("kq-turn")).toBeNull(); expect(tickers()).toHaveLength(2);
    expect(screen.getByTestId("kq-filter-nowcastUp").textContent).toContain("Cả năm tăng"); fireEvent.click(screen.getByTestId("kq-filter-nowcastUp")); expect(tickers().length).toBeGreaterThan(0);
  });
  it("Gateway chưa bật cờ: không có dòng báo, nhãn bộ lọc như cũ", () => {
    render(<KqkdCenter />); expect(screen.queryByTestId("kq-turn")).toBeNull(); expect(screen.getByTestId("kq-filter-nowcastUp").textContent).toContain("Ước cả năm tăng");
  });
});

describe("T-274 nhãn, cờ kiểm số, CSV", () => {
  const withRow = (patch: object) => ({ ...summary, rows: summary.rows.map((r) => (r.t === "BBB" ? { ...r, ...patch } : r)) }) as KqkdSummary;
  it("cờ ⚠ chỉ hiện khi có điểm cần soát gần đây, bấm mở ngăn; ghi rõ LNST mẹ; kế hoạch tờ trình không ghi KH", () => {
    H.data = withRow({ checks: [{ code: "DUP", period: "Q3/2024", recent: true, text: "LNST Q3/2024 trùng từng đồng với CCC." }], plan: { approved: false, draft: true, metric: "npat", done: 0.5, pace: null, typical: null, nowcastVsPlan: null, verified: true } });
    render(<KqkdCenter />); expect(screen.getByTestId("kq-check-BBB").getAttribute("title")).toContain("CCC"); expect(screen.queryByTestId("kq-check-AAA")).toBeNull();
    expect(screen.getByTestId("kq-table").textContent).toContain("LNST mẹ quý"); expect(screen.getByTestId("kq-table").textContent).toContain("Tờ trình 50%"); expect(screen.getByTestId("kq-table").textContent).toContain("KH 78%");
    fireEvent.click(screen.getByTestId("kq-check-BBB")); expect(screen.getByTestId("kq-drawer")).toBeTruthy(); cleanup();
    H.data = withRow({ checks: [{ code: "DUP", period: "Q1/2021", recent: false, text: "cũ" }] }); render(<KqkdCenter />); expect(screen.queryByTestId("kq-check-BBB")).toBeNull();
  });
  it("CSV xuất số thô khi bảng cắt ở +300%", () => {
    const csv = summaryCsv([{ ...summary.rows[0], npatYoY: { value: 3, status: "NORMAL", raw: 33.92 } }]); expect(csv).toContain(";3392;"); expect(csv).not.toContain(";300;");
  });
});
