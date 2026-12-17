// Radar dẫn dắt ngành A-r1 (docs/radar-a): đọc KV radar:latest qua Gateway. Chỉ tải khi Gateway bật FEATURE_SECTOR_RADAR.
import useSWR from "swr";
import { marketUrl } from "../services/marketDataClient";
import type { SectorRadarDoc } from "../lib/sectorRadar/types";

const fetcher = async (url: string): Promise<SectorRadarDoc> => {
  const response = await fetch(url, { cache: "no-store" });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error ?? `Market API lỗi ${response.status}`);
  return body as SectorRadarDoc;
};

export function useSectorRadar(enabled = true) {
  const { data, error, isLoading, mutate, isValidating } = useSWR<SectorRadarDoc>(
    enabled ? marketUrl("/api/market/sector-radar") : null,
    fetcher,
    { refreshInterval: 10 * 60_000, revalidateOnFocus: false, dedupingInterval: 60_000 },
  );
  return { data, error: error as Error | undefined, isLoading, isValidating, refresh: mutate };
}
