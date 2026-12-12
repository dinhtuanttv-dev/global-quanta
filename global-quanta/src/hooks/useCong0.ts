// Cổng 0 v0.4 · phần 1 của Bộ Lọc: bản tóm tắt pha / vùng điều chỉnh / đa khung toàn universe (/api/market/cong0-summary, chạy sau job cấu trúc 15:47).
// Chỉ MÔ TẢ cho tới khi qua Cổng 1: không ẩn, không chặn, không hạ bậc mã nào ở phần 2 (AC-29).
import { useSyncExternalStore } from "react";
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";
import { useMarketFeatures } from "./useMarketFeatures";
import type { Cong0Record, Cong0SummaryRow } from "../lib/quant-core/cong0/output";
import { part1FromSummary, type Part1Row } from "../lib/quant-core/cong0/join";

export interface Cong0SummaryDoc {
  engine: string; ruleVersion: string; cfgHash: string; generatedAt: string; asOf: string;
  evidence: "MO_TA" | "DA_KIEM_DINH"; rows: Cong0SummaryRow[]; skipped: string[]; tuyenBo: string;
  /** Bản quét bộ lọc phần 2 đã ghép vào cột "Kết nối phần 2" (complete = đủ 5 nguồn cùng ngày). */
  part2?: { used: string[]; stale: string[]; complete: boolean };
}

/** Dòng tóm tắt -> dữ liệu tối thiểu để tính nhãn kết nối (join.ts). */
export const toPart1Row = (r: Cong0SummaryRow | undefined): Part1Row | null => part1FromSummary(r);

const fetcher = async <T,>(url: string): Promise<T> => {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error || `Gateway trả HTTP ${response.status}`);
  }
  return response.json();
};

/** `enabled` của kết quả = Gateway đang bật Cổng 0 (mặc định bật; FEATURE_CONG0=0 là tắt khẩn). Khi tắt: không gọi mạng, ẩn Phần 1 và cột "Pha v0.4". */
export function useCong0Summary(want = true) {
  const features = useMarketFeatures(); // gọi hook vô điều kiện (quy tắc hook)
  const enabled = want && features.cong0;
  const { data, error, isLoading } = useSWR<Cong0SummaryDoc>(enabled ? marketUrl("/api/market/cong0-summary") : null, fetcher,
    { refreshInterval: 10 * 60_000, revalidateOnFocus: false, dedupingInterval: 5 * 60_000 });
  const byTicker = new Map((data?.rows ?? []).map((r) => [r.ma, r]));
  return { enabled, data, byTicker, error: error as Error | undefined, isLoading };
}

/** Bản ghi đầy đủ một mã (mục 13) cho thẻ chi tiết "Đa khung" — /api/market/cong0/:symbol, chỉ tải khi mở thẻ. */
export interface Cong0DetailDoc { record: Cong0Record; summary: Cong0SummaryRow | null; evidence: "MO_TA" | "DA_KIEM_DINH"; ruleVersion: string }
export function useCong0Detail(symbol: string | null) {
  const { data, error, isLoading } = useSWR<Cong0DetailDoc>(symbol ? marketUrl(`/api/market/cong0/${encodeURIComponent(symbol)}`) : null, fetcher,
    { revalidateOnFocus: false, dedupingInterval: 5 * 60_000 });
  return { data, error: error as Error | undefined, isLoading };
}

// Liên kết hai chiều phần 1 ↔ phần 2 (mục 3.3): chọn pha ở phần 1 thì phần 2 làm nổi mã ở pha đó; chọn mã ở phần 2 thì phần 1 cuộn tới dòng mã.
export interface Cong0Focus { phase: Cong0SummaryRow["pha"] | null; ticker: string | null }
let focus: Cong0Focus = { phase: null, ticker: null };
const subs = new Set<() => void>();
export function setCong0Focus(next: Partial<Cong0Focus>) { focus = { ...focus, ...next }; subs.forEach((f) => f()); }
export function useCong0Focus(): Cong0Focus {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb); }; }, () => focus, () => focus);
}
