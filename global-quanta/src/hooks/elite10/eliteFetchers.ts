// J0 (13/12/2026): hàm tải của các khoá SWR mà Trung tâm quyết định (useEliteCenter) và Command Deck (useDeckData) dùng chung.
// SWR giữ MỘT bộ đệm cho mỗi khoá, nên mọi hook của cùng khoá phải dùng CÙNG hàm tải, và hàm đó ném lỗi khi Gateway lỗi.
// Trước đây hook của Deck nuốt lỗi thành null: Deck tải trước thì bộ đệm "elite-risk" là null không kèm lỗi, tab Rủi ro danh mục
// treo mãi ở "Đang tính…". Tệp riêng để các test giả lập useEliteCenter không làm mất hàm tải của useDeckData.
import { fetchMarketJson } from "../../services/marketDataClient";
import type { EliteRisk } from "../../lib/elite10/decisionTypes";

export type ElitePanelDoc = { date: string; rows: { ticker: string; icb?: { l1?: string; l2?: string; l3?: string } | null; sector?: string | null; values: Record<string, number | null> }[] };
export const ELITE_PANEL_KEY = "elite-panel";
export const ELITE_RISK_KEY = "elite-risk";
export const fetchElitePanel = () => fetchMarketJson<ElitePanelDoc>("/api/elite/panel");
export const fetchEliteRisk = () => fetchMarketJson<EliteRisk>("/api/elite/risk");
