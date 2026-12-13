// Command Deck: dữ liệu phụ cho Bảng quyết định Elite HL — rủi ro danh mục (/api/elite/risk), bảng tín hiệu E1 (/api/elite/panel)
// cho Không gian quy tắc, sổ bằng chứng (/api/elite/evidence-registry). Cùng khoá SWR với các hook hiện có -> dùng chung bộ đệm.
// Nguồn nào lỗi / chưa có thì khối tương ứng tự ẩn hoặc hiện "—", không làm vỡ bảng.
// J0 (13/12/2026): cùng khoá thì cùng hàm tải (ném lỗi) với useEliteCenter; lỗi chỉ đổi thành data = null ở đầu ra của hook này,
// không ghi null vào bộ đệm chung (trước đây làm tab Rủi ro danh mục treo ở "Đang tính…").
import useSWR from "swr";
import { fetchMarketJson } from "../../services/marketDataClient";
import { ELITE_PANEL_KEY, ELITE_RISK_KEY, fetchElitePanel, fetchEliteRisk } from "./eliteFetchers";
import type { EliteRisk } from "../../lib/elite10/decisionTypes";
import type { HlRowIn } from "../../lib/elite10/confluence";

const OPTS = { revalidateOnFocus: false, refreshInterval: 30 * 60_000, dedupingInterval: 5 * 60_000, errorRetryCount: 1 };
export interface EvidenceEntry { id: string; layer: string; test: string; verdict: string; detail: string; src: string; ranAt: string }
export interface EvidenceRegistry { version: string; entries: EvidenceEntry[] }
const quiet = async <T,>(p: string): Promise<T | null> => { try { return await fetchMarketJson<T>(p); } catch { return null; } };

export function useDeckRisk() {
  const { data, error, isLoading } = useSWR<EliteRisk>(ELITE_RISK_KEY, fetchEliteRisk, OPTS);
  return { data: error ? null : data ?? null, error, isLoading };
}
export function useDeckPanel() {
  const { data, error, isLoading } = useSWR(ELITE_PANEL_KEY, fetchElitePanel, OPTS);
  return { data: error ? null : ((data ?? null) as { date: string; rows: HlRowIn[] } | null), error, isLoading };
}
export function useEvidenceRegistry() { return useSWR<EvidenceRegistry | null>("elite-evidence-registry", () => quiet<EvidenceRegistry>("/api/elite/evidence-registry"), { ...OPTS, refreshInterval: 24 * 3600_000 }); }
