// C7 (FEATURE_WATCHLIST_PULSE): ngôi sao phát sáng theo hướng / lực / độ bền (C5). Cờ tắt → nút sao y hệt main.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PulseState } from "../../../lib/watchlistPulse";
import { pulseView } from "../../../lib/watchlistPulseView";
import PricingBoard from "./PricingBoard";
import ScannerTable from "./ScannerTable";
import WatchlistStarButton from "./WatchlistStarButton";
import type { SieuQuetStockItem } from "../../../hooks/useSieuQuetScanner";

const st = (o: Partial<PulseState> = {}): PulseState => ({
  minute: 600, direction: "up", force: 2, belowCount: 0, durability: 2, durabilityFrameEnd: 600, durabilityDirection: "up", frames: null,
  holdMinutes: 25, rvol: 2.4, ofi15: 0.3, distAtr: 0.6, limit: null, source: "LEE_READY", coverage: 0.8, ...o,
});
const svgless = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>");
const btn = (p: Partial<Parameters<typeof WatchlistStarButton>[0]> = {}) =>
  svgless(renderToStaticMarkup(<WatchlistStarButton ticker="FPT" starred open={false} onStar={() => {}} menu={null} {...p} />));

describe("Khoá mặc định (cờ tắt = như main 2ec5a8ad)", () => {
  // HTML chụp từ WatchlistStarButton của main 2ec5a8ad (bỏ phần path của icon).
  it("không có pulse: HTML y hệt main (đã ở danh mục / chưa / đang mở menu)", () => {
    expect(btn()).toBe('<span class="scan-star-wrap"><button type="button" aria-haspopup="menu" aria-expanded="false" aria-label="FPT đang trong danh mục, mở tuỳ chọn" title="Đang trong danh mục · bấm để ghim, ghi chú hoặc bỏ mã" class="scan-star is-starred" data-testid="star-FPT"><svg/></button></span>');
    expect(btn({ starred: false })).toBe('<span class="scan-star-wrap"><button type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Mở tuỳ chọn danh mục cho FPT" title="Bấm để thêm vào danh mục" class="scan-star" data-testid="star-FPT"><svg/></button></span>');
    expect(btn({ open: true, menu: <i>m</i> })).toBe('<span class="scan-star-wrap"><button type="button" aria-haspopup="menu" aria-expanded="true" aria-label="FPT đang trong danh mục, mở tuỳ chọn" title="Đang trong danh mục · bấm để ghim, ghi chú hoặc bỏ mã" class="scan-star is-starred is-open" data-testid="star-FPT"><svg/></button><i>m</i></span>');
    expect(btn({ pulse: null })).toBe(btn());
  });
});

describe("pulseView", () => {
  it("lên, lực 2, bền 2 → màu lên, quầng 2, đứng yên", () => {
    const v = pulseView(st())!;
    expect(v.className.split(" ").sort()).toEqual(["is-pulse", "pulse-d2", "pulse-f2", "pulse-up"]);
    expect(v.aria).toBe("kéo lên, lực 2/3, độ bền 2/2 (giữ bền)");
    expect(v.title).toContain("không phải khuyến nghị");
    expect(v.title).not.toContain("BVC");
  });
  it("xuống, bền 0, nguồn BVC → nhịp nhanh, ghi ước lượng", () => {
    const v = pulseView(st({ direction: "down", force: 3, durability: 0, source: "BVC" }))!;
    expect(v.className).toContain("pulse-down");
    expect(v.className).toContain("pulse-d0");
    expect(v.title).toContain("mua/bán ước lượng (BVC)");
  });
  it("chạm trần thắng màu hướng; chạm sàn", () => {
    expect(pulseView(st({ limit: "ceiling", force: 1 }))!.className).toContain("pulse-ceiling");
    expect(pulseView(st({ limit: "ceiling", force: 1 }))!.className).not.toContain("pulse-up");
    expect(pulseView(st({ limit: "floor", force: 0, direction: "down" }))!.aria.startsWith("chạm sàn")).toBe(true);
  });
  it("lực 0, không trần/sàn → không sáng (không lớp), vẫn có câu mô tả", () => {
    const v = pulseView(st({ force: 0, durability: 0 }))!;
    expect(v.className).toBe("");
    expect(v.aria).toBe("giao dịch hôm nay chưa lệch thói quen");
  });
  it("không trạng thái → null", () => { expect(pulseView(undefined)).toBeNull(); expect(pulseView(null)).toBeNull(); });
});

describe("Nút sao có pulse", () => {
  it("thêm lớp + nhãn đọc màn hình + tooltip, giữ lớp cũ", () => {
    const h = btn({ pulse: st({ force: 3, durability: 1 }) });
    expect(h).toContain('class="scan-star is-starred is-pulse pulse-up pulse-f3 pulse-d1"');
    expect(h).toContain('aria-label="FPT đang trong danh mục, mở tuỳ chọn; kéo lên, lực 3/3, độ bền 1/2 (giữ một phần)"');
  });
});

const item = (ticker: string): SieuQuetStockItem => ({
  ticker, companyName: null, sector: "Ngân hàng", price: 10_000, changePct: 0, faScore: 50, taScore: 50, eventImpactScore: 0, smartScore: 60,
  rsRating: 50, riskAdjustedMomentum: 0, riskRewardRatio: 1, trendTag: "Up-Trend", qualityTag: null, confluenceStatusCode: null,
  confluenceStatusLabel: null, confluenceBoost: 0, confluenceReasonCodes: [], breakoutBoostBadge: false, piotroskiFScore: 6, fScoreMax: 9,
  foreignNetBuyFlag: false, computedAt: "2026-12-17", industry: "Ngân hàng", sectorGroup: "Tài chính",
});
const starClass = (html: string, t: string) => new RegExp(`class="([^"]*)" data-testid="star-${t}"`).exec(html)?.[1];

describe("Bảng truyền pulse đúng dòng", () => {
  const pulse = { FPT: st({ direction: "down", force: 1, durability: 2 }) };
  it("Bảng giá: FPT sáng, HPG không; không truyền pulse = như cũ", () => {
    const render = (p?: Record<string, PulseState>) => renderToStaticMarkup(
      <PricingBoard sections={[["", [item("FPT"), item("HPG")]]]} grouped={false} quotes={{}} flash={{}} now={0} expandedTicker={null}
        starred={new Set(["FPT", "HPG"])} pulse={p} onToggle={() => {}} onStar={() => {}} observe={() => {}} renderDetail={() => null} emptyText="" />);
    const on = render(pulse);
    expect(starClass(on, "FPT")).toBe("scan-star is-starred is-pulse pulse-down pulse-f1 pulse-d2");
    expect(starClass(on, "HPG")).toBe("scan-star is-starred");
    expect(render(undefined)).toBe(render({}));
  });
  it("Bảng Siêu Quét: FPT sáng, HPG không", () => {
    const html = renderToStaticMarkup(
      <ScannerTable sections={[["", [item("FPT"), item("HPG")]]]} grouped={false} liveQuotes={{}} expandedTicker={null} starred={new Set(["FPT"])}
        pulse={pulse} selectedTicker={null} onToggle={() => {}} onStar={() => {}} onSelect={() => {}} observe={() => {}} sort={null} onSort={() => {}}
        narrow={false} emptyText="" renderDetail={() => null} />);
    expect(starClass(html, "FPT")).toContain("pulse-down");
    expect(starClass(html, "HPG")).toBe("scan-star");
  });
});
