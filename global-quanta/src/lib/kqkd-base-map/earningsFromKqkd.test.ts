// KqkdDetail -> bảng kết quả: dựng payload bằng chính bộ tính của Gateway (KQ-v1) để kiểu và số không lệch API.
import { describe, expect, it } from "vitest";
// @ts-expect-error — module JS của backend, không có khai báo kiểu
import { buildTickerDetail } from "../../../backend/src/market/fundamentals/kqkdEngine.js";
import type { KqkdDetail } from "../kqkd/types";
import { earningsFromKqkd, earningsView } from "./earningsFromKqkd";

const B = 1e9, END = ["03-31", "06-30", "09-30", "12-31"];
const npat = (y: number, q: number) => (100 + (y - 2020) * 10 + q) * B;
function detail(over: (y: number, q: number) => { [k: string]: number | null | undefined } = () => ({}), tpl = "corp"): KqkdDetail {
  const quarters = [];
  for (let y = 2020; y <= 2026; y++) for (let q = 1; q <= (y === 2026 ? 3 : 4); q++) {
    const fiscal = `${y}-${END[q - 1]}`, created = new Date(Date.parse(`${fiscal}T00:00:00Z`) + 30 * 864e5).toISOString().slice(0, 10);
    quarters.push({ fiscal, created, v: { revenue: npat(y, q) * 10, toi: npat(y, q) * 4, npat: npat(y, q), npatParent: npat(y, q), eps: npat(y, q) / 1e8, ...over(y, q) } });
  }
  return buildTickerDetail({ ticker: "AAA", tpl, quarters, annual: [] }, { today: "2026-12-01" }) as KqkdDetail;
}

describe("earningsFromKqkd", () => {
  it("ba năm đủ bốn quý, bốn quý gần nhất, so cùng kỳ; không có hàng dự báo", () => {
    const e = earningsFromKqkd(detail())!;
    expect(e.measure).toBe("eps");
    expect(e.latest).toBe("Q3/2026");
    expect(e.rows.filter((r) => r.kind === "year").map((r) => r.period)).toEqual(["2023", "2024", "2025"]);
    expect(e.rows.filter((r) => r.kind === "quarter").map((r) => r.period)).toEqual(["Q4/2025", "Q1/2026", "Q2/2026", "Q3/2026"]);
    const q3 = e.rows[e.rows.length - 1];
    expect(q3.eps).toBe(npat(2026, 3) / 1e8);
    expect(q3.epsPrev).toBe(npat(2025, 3) / 1e8);
    expect(q3.salesPrev).toBe(npat(2025, 3) * 10);
    expect(e.hasEstimate).toBe(false);
    expect(e.rows.some((r) => r.estimate)).toBe(false);
    expect(e.notes).toEqual([]);
  });
  it("không có EPS: dùng LNST, đổi tên cột và ghi chú", () => {
    const e = earningsFromKqkd(detail(() => ({ eps: null })))!;
    expect(e.measure).toBe("npat");
    expect(e.epsLabel).toBe("LNST (tỷ)");
    expect(e.notes[0]).toContain("Không có EPS");
    expect(earningsView(e.rows, null, e).years[2].eps).toBe("610");
  });
  it("số cổ phiếu đổi sau một năm: cảnh báo EPS chưa điều chỉnh", () => {
    const e = earningsFromKqkd(detail((y, q) => (y === 2026 ? { eps: npat(y, q) / 1.2e8 } : {})))!;
    expect(e.notes[0]).toContain("khoảng 20%");
  });
  it("phát lại: chỉ dùng quý đã công bố tới ngày đó", () => {
    const e = earningsFromKqkd(detail(), { asOf: "2026-07-29" })!;
    expect(e.latest).toBe("Q1/2026");
    expect(earningsFromKqkd(detail(), { asOf: "2026-07-30" })!.latest).toBe("Q2/2026");
    expect(earningsFromKqkd(detail(), { asOf: "2026-01-15" })!.rows.filter((r) => r.kind === "year").map((r) => r.period)).toEqual(["2022", "2023", "2024"]);
  });
  it("phát lại, không rõ ngày công bố: chỉ hiện sau cuối quý 180 ngày; xem hiện tại thì hiện ngay", () => {
    const d = detail(), row = d.matrix.npatParent.find((r) => r.year === 2026)!;
    for (const k of ["npatParent", "top", "eps"]) d.matrix[k].find((r) => r.year === 2026)!.created[1] = null;
    expect(row.created[1]).toBeNull();
    expect(earningsFromKqkd(d, { asOf: "2026-10-01" })!.latest).toBe("Q1/2026");
    expect(earningsFromKqkd(d)!.latest).toBe("Q3/2026");
  });
  it("quý mới nhất có doanh thu nhưng chưa có EPS: vẫn dùng EPS, không đổi sang LNST; có từ hai quý trước thì đổi", () => {
    const e = earningsFromKqkd(detail((y, q) => (y === 2026 && q === 3 ? { eps: null } : {})))!;
    expect([e.measure, e.latest, e.notes.length]).toEqual(["eps", "Q3/2026", 0]);
    expect(earningsFromKqkd(detail((y, q) => (y === 2026 && q >= 2 ? { eps: null } : {})))!.measure).toBe("npat");
    expect(earningsFromKqkd(detail((y) => (y === 2025 ? { eps: null } : {})))!.measure).toBe("npat");
  });
  it("thiếu một quý ở giữa: giữ chỗ trống, không nhảy qua", () => {
    const e = earningsFromKqkd(detail((y, q) => (y === 2026 && q === 2 ? { npat: null, npatParent: null, eps: null, revenue: null } : {})))!, v = earningsView(e.rows, null, e);
    expect(v.epsTrend.text).toBe("7 → — → 7%");
    expect(v.epsTrend.state).toBeNull();
  });
  it("ngân hàng: cột doanh thu đổi tên theo mẫu báo cáo", () => {
    expect(earningsFromKqkd(detail(() => ({}), "bank"))!.salesLabel).toBe("Thu nhập HĐ (tỷ)");
  });
  it("không có dữ liệu: null", () => {
    expect(earningsFromKqkd(null)).toBeNull();
    expect(earningsFromKqkd({ available: false } as KqkdDetail)).toBeNull();
  });
});

describe("earningsView", () => {
  it("số, dấu và chuỗi quý như ảnh mẫu", () => {
    const q = (period: string, eps: number, sales: number) => ({ period, kind: "quarter" as const, eps, epsPrev: -1, sales, salesPrev: 1 });
    const v = earningsView([{ period: "2025", kind: "year", eps: -7.27, epsPrev: -9.28, sales: 1.9e9, salesPrev: 3.2e9 }, { period: "2026", kind: "year", estimate: true, eps: -7.06, epsPrev: -7.27, sales: 2.4e9, salesPrev: 1.9e9 }, q("Q1", -1.35, 3.6), q("Q2", -0.92, 1.02), q("Q3", 0.75, 1.29)],
      { metrics: { close: 240, atrPct: 8.34, midPct: 5, atrMultiple: 0.6 } }, { epsLabel: "EPS", salesLabel: "DT", salesDivisor: 1e9 });
    expect(v.years[0]).toEqual({ period: "2025", estimate: false, eps: "−7,27", epsGrowth: "+22%", sales: "1,9", salesGrowth: "−41%" });
    expect(v.years[1].period).toBe("2026 (DB)");
    expect(v.epsTrend.text).toBe("−35 → 8 → 175%");
    expect(v.epsTrend.state).toBe("up");
    expect(v.salesTrend.text).toBe("260 → 2 → 29%");
    expect(v.salesTrend.state).toBe("mixed");
    expect([v.atrPct, v.midPct, v.atrMultiple]).toEqual(["8,3%", "+5%", "+0,6×"]);
  });
  it("từ lỗ rất nhỏ sang lãi: chặn phần trăm vô nghĩa", () => {
    expect(earningsView([{ period: "2025", kind: "year", eps: 50, epsPrev: -0.1, sales: null, salesPrev: null }], null, { epsLabel: "", salesLabel: "" }).years[0].epsGrowth).toBe("> +999%");
  });
});
