// 18/12: menu ★ bị ô mã dính (sticky, z-index 2) của các dòng sau che một nửa. Ô đang mở menu phải nổi lên trên.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { SieuQuetStockItem } from "../../../hooks/useSieuQuetScanner";
import PricingBoard from "./PricingBoard";
import ScannerTable from "./ScannerTable";

const item = (ticker: string): SieuQuetStockItem => ({
  ticker, companyName: null, sector: "Ngân hàng", price: 10_000, changePct: 0, faScore: 50, taScore: 50, eventImpactScore: 0, smartScore: 60,
  rsRating: 50, riskAdjustedMomentum: 0, riskRewardRatio: 1, trendTag: "Up-Trend", qualityTag: null, confluenceStatusCode: null,
  confluenceStatusLabel: null, confluenceBoost: 0, confluenceReasonCodes: [], breakoutBoostBadge: false, piotroskiFScore: 6, fScoreMax: 9,
  foreignNetBuyFlag: false, computedAt: "2026-12-17", industry: "Ngân hàng", sectorGroup: "Tài chính",
});
const tickerCells = (html: string) => [...html.matchAll(/<td class="(scan-ticker[^"]*)"[^>]*>(?:(?!<\/td>).)*?data-testid="star-(\w+)"/g)].map((m) => [m[2], m[1]]);
const menu = (t: string) => <span role="menu" data-testid={`menu-${t}`} />;

describe("Ô mã đang mở menu ★ nổi trên các dòng khác", () => {
  for (const narrow of [false, true]) it(`Bảng giá${narrow ? " (hẹp)" : ""}: chỉ ô của FPT có has-menu`, () => {
    const html = renderToStaticMarkup(
      <PricingBoard sections={[["", [item("HPG"), item("FPT"), item("VCB")]]]} grouped={false} quotes={{}} flash={{}} now={0} expandedTicker={null}
        starred={new Set(["FPT"])} onToggle={() => {}} onStar={() => {}} observe={() => {}} renderDetail={() => null} emptyText=""
        starMenuTicker="FPT" renderStarMenu={menu} narrow={narrow} />);
    expect(tickerCells(html)).toEqual([["HPG", "scan-ticker board-ticker"], ["FPT", "scan-ticker board-ticker has-menu"], ["VCB", "scan-ticker board-ticker"]]);
  });
  for (const narrow of [false, true]) it(`Bảng Siêu Quét${narrow ? " (hẹp)" : ""}: chỉ ô của FPT có has-menu`, () => {
    const html = renderToStaticMarkup(
      <ScannerTable sections={[["", [item("HPG"), item("FPT"), item("VCB")]]]} grouped={false} liveQuotes={{}} expandedTicker={null} starred={new Set(["FPT"])}
        selectedTicker={null} onToggle={() => {}} onStar={() => {}} onSelect={() => {}} observe={() => {}} sort={null} onSort={() => {}}
        narrow={narrow} emptyText="" renderDetail={() => null} starMenuTicker="FPT" renderStarMenu={menu} />);
    expect(tickerCells(html)).toEqual([["HPG", "scan-ticker"], ["FPT", "scan-ticker has-menu"], ["VCB", "scan-ticker"]]);
  });
  it("CSS: has-menu có z-index cao hơn ô mã dính (2) và thead (12)", () => {
    const css = readFileSync(join(process.cwd(), "src/components/MainTabs/SieuQuetAI/ScannerTables.css"), "utf8");
    const z = (re: RegExp) => Number(re.exec(css)?.[1]);
    const zMenu = z(/\.scan-ticker\.has-menu\s*\{\s*z-index:\s*(\d+)/), zCell = z(/\.scan-ticker\s*\{[^}]*z-index:\s*(\d+)/), zHead = z(/\.scan-table thead\s*\{[^}]*z-index:\s*(\d+)/);
    expect(zCell).toBe(2); expect(zHead).toBe(12);
    expect(zMenu).toBeGreaterThan(zHead);
  });
});
