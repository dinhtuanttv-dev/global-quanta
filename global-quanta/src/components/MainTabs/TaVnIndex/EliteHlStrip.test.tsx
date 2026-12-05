import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EliteHlStripView, eliteStripGroups } from "./EliteHlStrip";
import type { EliteDecision } from "../../../lib/elite10/decisionTypes";

const pick = (ticker: string, rank: number, weight: number, pz: string | null, extra = {}) =>
  ({ ticker, weight, hl: { rank, status: "HOLD", sinceRet: 0.05, warnings: [], pz: pz ? { state: pz, lane: "CORE" } : undefined, ...extra } });
const d = {
  date: "2026-12-04",
  portfolio: [pick("FPT", 2, 0.1, "IN_BASE"), pick("VPI", 1, 0.116, "BUY_ZONE"), pick("VCP", 40, 0.05, "COOLING")],
  hl: {
    invested: 0.95, cash: 0.05, dataGuard: { frozen: false, reasonsVi: [] },
    queue: [{ ticker: "PET", hlRank: 11, reasonVi: "Chờ phiên cân bằng kế tiếp", pz: { state: "NO_SETUP" } }],
    watch: [
      { ticker: "VCP", hlRank: 40, held: true, pz: { state: "COOLING" } },
      { ticker: "DGC", hlRank: 18, held: false, pz: { state: "REBASING" } },
    ],
  },
} as unknown as EliteDecision;

describe("eliteStripGroups", () => {
  it("danh mục theo hạng HL; hàng chờ; chờ nền chỉ mã CHƯA giữ (mã đang giữ không lặp)", () => {
    const g = eliteStripGroups(d);
    expect(g.portfolio.map((x) => x.ticker)).toEqual(["VPI", "FPT", "VCP"]);
    expect(g.portfolio[0]).toMatchObject({ rank: 1, weight: 0.116, pz: "BUY_ZONE" });
    expect(g.queue.map((x) => x.ticker)).toEqual(["PET"]);
    expect(g.queue[0].title).toContain("Chờ phiên cân bằng kế tiếp");
    expect(g.watch.map((x) => x.ticker)).toEqual(["DGC"]);
    expect(eliteStripGroups(null)).toEqual({ portfolio: [], queue: [], watch: [] });
  });
});

describe("EliteHlStripView", () => {
  it("một dòng: ngày, 3 nhóm có số đếm, chip mã (mã đang xem được đánh dấu)", () => {
    const html = renderToStaticMarkup(<EliteHlStripView d={d} loading={false} error={null} current="FPT" onPick={() => {}} />);
    expect(html).toContain("Elite HL");
    expect(html).toContain("04/12");
    expect(html).toMatch(/Danh mục <span[^>]*>3<\/span>/);
    expect(html).toMatch(/Hàng chờ <span[^>]*>1<\/span>/);
    expect(html).toMatch(/Chờ nền <span[^>]*>1<\/span>/);
    expect(html).toMatch(/data-testid="elite-strip-FPT"[^>]*|aria-current="true"[^>]*data-testid="elite-strip-FPT"/);
    expect(html).toContain('aria-current="true"');
    expect(html).toContain("11,6%");
    expect(html).not.toContain("ĐÓNG BĂNG");
  });
  it("đang tải / lỗi / chưa có danh mục / đóng băng", () => {
    expect(renderToStaticMarkup(<EliteHlStripView d={undefined} loading error={null} current={null} onPick={() => {}} />)).toContain("Đang tải…");
    expect(renderToStaticMarkup(<EliteHlStripView d={undefined} loading={false} error="x" current={null} onPick={() => {}} />)).toContain("Không tải được danh mục");
    expect(renderToStaticMarkup(<EliteHlStripView d={{ date: "2026-12-04", portfolio: [] } as unknown as EliteDecision} loading={false} error={null} current={null} onPick={() => {}} />)).toContain("Chưa có danh mục Elite HL");
    const frozen = { ...d, hl: { ...d.hl, dataGuard: { frozen: true, reasonsVi: ["thiếu nguồn"] } } } as unknown as EliteDecision;
    expect(renderToStaticMarkup(<EliteHlStripView d={frozen} loading={false} error={null} current={null} onPick={() => {}} />)).toContain("ĐÓNG BĂNG");
  });
});
