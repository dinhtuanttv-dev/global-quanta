// T-262: đường giá ngành tô vùng: câu chữ luôn kèm mức bình thường và nguồn; ngành không đủ dữ liệu thì không in tỷ lệ; không có chữ khuyến nghị.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "../../../../test/rtl-lite";
import { evidenceLines, stateLine, type SectorZonesDoc } from "../../../../lib/locnganh/zones";

const day = (i: number) => new Date(Date.UTC(2023, 0, 2) + i * 86_400_000).toISOString().slice(0, 10);
const N = 800;
const doc = (o: Partial<SectorZonesDoc> = {}): SectorZonesDoc => ({
  engine: "sector-zones/SZ-v1", dataAsOf: day(N - 1), code: "8300", name: "Ngân hàng", evidence: "pooled", state: "buy", since: day(N - 5), sessions: 5, z: 1.2, breadth: 0.7,
  zones: [{ kind: "avoid", from: day(100), to: day(130), sessions: 30, ret: 0.012 }, { kind: "buy", from: day(600), to: day(640), sessions: 40, ret: 0.034 }, { kind: "buy", from: day(N - 5), to: null, sessions: 5, ret: -0.01 }],
  series: Array.from({ length: N }, (_, i) => [day(i), 100 + 10 * Math.sin(i / 40), 50]),
  research: { source: "CafeF", from: "2009-01", to: "2026-08-14", horizon: 20, buy: { up: 0.58, base: 0.52, range: [0.54, 0.63], n: 639 }, hold: { zonePct: 5.9, zoneDrawdown: 18, indexPct: 9.1, indexDrawdown: 40 } },
  own: { from: "2022-01-04", to: "2026-12-25", horizon: 20, n: 120, up: 0.6, base: 0.53 }, ...o,
});
const S: { data?: SectorZonesDoc; error?: Error } = {};
vi.mock("../../../../hooks/useSectorZones", () => ({ useSectorZones: () => ({ data: S.data, error: S.error }) }));
const { default: SectorZonePanel } = await import("./SectorZonePanel");
afterEach(() => { cleanup(); S.data = undefined; S.error = undefined; });

describe("đường giá ngành tô vùng", () => {
  it("tô đúng số vùng trong khoảng đang xem; đổi khoảng thì thêm vùng cũ; bảng có mọi vùng", () => {
    S.data = doc();
    render(<SectorZonePanel code="8300" />);
    expect(screen.getAllByTestId("chart-band")).toHaveLength(2);
    expect(screen.getByTestId("sector-zones-legend").textContent).toBe("Vùng muaVùng tránh");
    fireEvent.click(screen.getByText("Tất cả"));
    expect(screen.getAllByTestId("chart-band")).toHaveLength(3);
    const rows = screen.getByTestId("sector-zones-table").querySelectorAll("tbody tr");
    expect(rows).toHaveLength(3); expect(rows[0].textContent).toContain("đang mở"); expect(rows[0].textContent).toContain("-1,0%");
    expect(screen.getByTestId("sector-zones-state").textContent).toContain("đang trong vùng mua");
    expect(screen.getByTestId("sector-zones").textContent).toContain("chưa kiểm định");
  });

  it("tỷ lệ luôn đi cùng mức bình thường, nguồn, cỡ mẫu, ngày cuối và câu không phải rổ của dự án", () => {
    const t = evidenceLines(doc()).join(" ");
    for (const x of ["58%", "52%", "CafeF", "14/08/2026", "639 lần mở", "không phải rổ của dự án", "Chỉ áp cho ngày vùng vừa mở", "chưa hơn được giữ VN-Index", "không phải tín hiệu bán", "60% trong 120 lần mở, bình thường 53%"]) expect(t).toContain(x);
    expect(t).not.toMatch(/nên mua|nên bán|chắc chắn/i);
  });

  it("rổ dự án dưới 30 lần mở -> không in tỷ lệ của rổ dự án; ngành quá ít mã -> không in con số nào", () => {
    expect(evidenceLines(doc({ own: { ...doc().own, n: 29 } })).join(" ")).not.toContain("rổ mã của dự án");
    expect(evidenceLines(doc({ evidence: "none" })).join(" ")).not.toMatch(/\d+%/);
    expect(evidenceLines(doc({ evidence: "low" })).join(" ")).toContain("ít dữ liệu");
  });

  it("vùng tránh nói rõ không phải lời nhắc bán; thiếu dữ liệu và ngoài vùng có câu riêng", () => {
    expect(stateLine(doc({ state: "avoid" }))).toContain("không phải lời nhắc bán");
    expect(stateLine(doc({ state: "none" }))).toContain("ngoài cả hai vùng"); expect(stateLine(doc({ state: "missing" }))).toContain("thiếu dữ liệu");
  });

  it("Gateway báo ngành không có vùng -> một dòng lý do, không vỡ bảng", () => {
    S.error = new Error("Ngành 8350 chưa có vùng giá");
    render(<SectorZonePanel code="8350" />);
    expect(screen.getByTestId("sector-zones-empty").textContent).toContain("chưa có vùng giá");
  });
});
