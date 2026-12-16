// IH5 (16/12/2026): bộ lọc Vai đầu vai ngược — đọc KV strategies:ihs qua Gateway. Chỉ tải khi Gateway bật FEATURE_IHS.
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";
import type { IhsDoc } from "../lib/ta-command-center/ihs/ihsTypes";

const fetcher = async (url: string): Promise<IhsDoc> => {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error ?? `Market API lỗi ${response.status}`);
  return body as IhsDoc;
};

export function useIhsFilter(enabled = true) {
  const { data, error, isLoading, mutate } = useSWR<IhsDoc>(
    enabled ? marketUrl("/api/market/strategies/ihs") : null,
    fetcher,
    { refreshInterval: 5 * 60_000, revalidateOnFocus: false, dedupingInterval: 60_000 },
  );
  return { data, error: error as Error | undefined, isLoading, refresh: mutate };
}
