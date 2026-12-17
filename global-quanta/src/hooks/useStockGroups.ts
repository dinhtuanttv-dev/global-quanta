// Nhóm cổ phiếu NG-v1 (17/12/2026, docs/nhom-co-phieu): đọc KV groups:latest qua Gateway. Chỉ tải khi Gateway bật FEATURE_STOCK_GROUPS.
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";
import type { StockGroupsDoc } from "../lib/stockGroups/types";

const fetcher = async (url: string): Promise<StockGroupsDoc> => {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error ?? `Market API lỗi ${response.status}`);
  return body as StockGroupsDoc;
};

export function useStockGroups(enabled = true) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<StockGroupsDoc>(
    enabled ? marketUrl("/api/market/groups") : null,
    fetcher,
    { refreshInterval: 10 * 60_000, revalidateOnFocus: false, dedupingInterval: 60_000 },
  );
  return { data, error: error as Error | undefined, isLoading, isValidating, refresh: mutate };
}
